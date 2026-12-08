// ============================================
// GET / POST /api/admin/promotions
// Manage featured store & product placements, priority ranking, & expiry enforcement
// ============================================
import { supabaseAdmin, requireAdmin, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';

const VALID_SLOTS = new Set([
  'homepage_store',
  'homepage_product',
  'category_top',
  'wholesale_featured',
  'search_boost',
]);

function computeState(promo, nowMs) {
  if (!promo.is_active) return 'paused';
  const start = new Date(promo.starts_at).getTime();
  const end = new Date(promo.ends_at).getTime();
  if (end <= nowMs) return 'expired';
  if (start > nowMs) return 'scheduled';
  return 'active';
}

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { state = 'all', placement_slot = 'all', store_id = 'all' } = req.query;

    let query = supabaseAdmin
      .from('featured_promotions')
      .select('*')
      .order('priority', { ascending: true })
      .order('ends_at', { ascending: true });

    if (placement_slot && placement_slot !== 'all') query = query.eq('placement_slot', placement_slot);
    if (store_id && store_id !== 'all') query = query.eq('store_id', store_id);

    const [{ data: promos, error }, { data: stores }, { data: products }] = await Promise.all([
      query,
      supabaseAdmin.from('stores').select('id, store_code, slug, name, status, is_featured, is_sponsored, manual_rank'),
      supabaseAdmin.from('products').select('id, name, slug, store_id, is_featured, is_sponsored'),
    ]);

    if (error) return res.status(500).json({ error: error.message });

    const nowMs = Date.now();
    const storeMap = new Map((stores || []).map((s) => [s.id, s]));
    const prodMap = new Map((products || []).map((p) => [p.id, p]));

    let enriched = (promos || []).map((p) => ({
      ...p,
      computed_state: computeState(p, nowMs),
      store: p.store_id ? storeMap.get(p.store_id) || null : null,
      product: p.product_id ? prodMap.get(p.product_id) || null : null,
    }));

    if (state && state !== 'all') {
      enriched = enriched.filter((p) => p.computed_state === state);
    }

    return res.status(200).json({
      success: true,
      promotions: enriched,
      stores: stores || [],
    });
  }

  if (req.method === 'POST') {
    const body = req.body || {};

    // Action: Deactivate expired promotions & reset expired store featured flags cleanly
    if (body.action === 'expire_stale') {
      const nowIso = new Date().toISOString();
      const { data: expiredRows, error: expErr } = await supabaseAdmin
        .from('featured_promotions')
        .update({ is_active: false, updated_at: nowIso })
        .eq('is_active', true)
        .lte('ends_at', nowIso)
        .select('id, store_id, product_id');

      if (expErr) return res.status(500).json({ error: expErr.message });

      const affectedStoreIds = [...new Set((expiredRows || []).map((r) => r.store_id).filter(Boolean))];
      for (const sid of affectedStoreIds) {
        const { count: remainingActive } = await supabaseAdmin
          .from('featured_promotions')
          .select('id', { count: 'exact', head: true })
          .eq('store_id', sid)
          .eq('is_active', true)
          .gt('ends_at', nowIso);

        if ((remainingActive || 0) === 0) {
          await supabaseAdmin
            .from('stores')
            .update({ is_sponsored: false, updated_at: nowIso })
            .eq('id', sid);
        }
      }

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'promotions_expired_cleanup',
        entityType: 'featured_promotion',
        details: { expired_count: (expiredRows || []).length, affected_stores: affectedStoreIds.length },
      });

      return res.status(200).json({
        success: true,
        expiredCount: (expiredRows || []).length,
        message: `Deactivated ${(expiredRows || []).length} expired promotion(s).`,
      });
    }

    // Create a new time-boxed featured placement
    const placement_slot = body.placement_slot || 'homepage_store';
    if (!VALID_SLOTS.has(placement_slot)) {
      return res.status(400).json({ error: `Invalid placement_slot. Allowed: ${[...VALID_SLOTS].join(', ')}` });
    }

    if (!body.store_id && !body.product_id) {
      return res.status(400).json({ error: 'Either store_id or product_id is required.' });
    }

    const startsAt = body.starts_at ? new Date(body.starts_at) : new Date();
    const endsAt = body.ends_at
      ? new Date(body.ends_at)
      : new Date(startsAt.getTime() + (Number(body.duration_days) || 7) * 86400000);

    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return res.status(400).json({ error: 'ends_at must be a valid future timestamp after starts_at.' });
    }

    if (body.store_id) {
      const { data: storeRow } = await supabaseAdmin
        .from('stores')
        .select('id, status')
        .eq('id', body.store_id)
        .maybeSingle();
      if (!storeRow) return res.status(404).json({ error: 'Target store_id not found.' });
      if (storeRow.status !== 'active') {
        return res.status(400).json({ error: 'Only active stores can receive featured placements.' });
      }
    }

    if (body.product_id) {
      const { data: prodRow } = await supabaseAdmin
        .from('products')
        .select('id, is_active')
        .eq('id', body.product_id)
        .maybeSingle();
      if (!prodRow || !prodRow.is_active) {
        return res.status(400).json({ error: 'Target product must exist and be active.' });
      }
    }

    const priority = Number.isFinite(Number(body.priority)) ? Math.max(parseInt(body.priority, 10), 1) : 100;
    const feeAmount = Math.max(Number(body.fee_amount) || 0, 0);
    const isActive = body.is_active !== undefined ? Boolean(body.is_active) : true;

    const { data: promo, error: insErr } = await supabaseAdmin
      .from('featured_promotions')
      .insert({
        store_id: body.store_id || null,
        product_id: body.product_id || null,
        placement_slot,
        priority,
        fee_amount: feeAmount,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        is_active: isActive,
        created_by: auth.user.id,
      })
      .select('*')
      .single();

    if (insErr) return res.status(400).json({ error: insErr.message });

    // Sync store/product promotion flags when placement is currently active
    if (isActive && startsAt.getTime() <= Date.now()) {
      if (body.store_id && placement_slot === 'homepage_store') {
        await supabaseAdmin
          .from('stores')
          .update({
            is_featured: true,
            is_sponsored: feeAmount > 0 || Boolean(body.mark_sponsored),
            ...(body.sync_manual_rank ? { manual_rank: priority } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', body.store_id);
      }
      if (body.product_id) {
        await supabaseAdmin
          .from('products')
          .update({
            is_featured: true,
            is_sponsored: feeAmount > 0 || Boolean(body.mark_sponsored),
            updated_at: new Date().toISOString(),
          })
          .eq('id', body.product_id);
      }
    }

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'promotion_created',
      entityType: 'featured_promotion',
      entityId: promo.id,
      details: { placement_slot, store_id: promo.store_id, product_id: promo.product_id, ends_at: promo.ends_at },
    });

    return res.status(201).json({ success: true, promotion: promo });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
