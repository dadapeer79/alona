// ============================================
// GET / PATCH / DELETE /api/admin/stores/[id]
// Manage store profile, activation, suspension, verification, ranking, & seller assignment
// ============================================
import { supabaseAdmin, requireAdmin, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';
import { normalizeWebsiteUrl } from '../../../../lib/marketplaceRanking';

const VALID_STORE_STATUSES = new Set(['pending', 'active', 'suspended', 'rejected']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Store ID is required.' });
  }

  const { data: existingStore, error: fetchErr } = await supabaseAdmin
    .from('stores')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !existingStore) {
    return res.status(404).json({ error: 'Store not found.' });
  }

  if (req.method === 'GET') {
    const [sellerRes, promotionsRes, productsCountRes, ordersCountRes] = await Promise.all([
      existingStore.seller_id
        ? supabaseAdmin.from('sellers').select('*').eq('id', existingStore.seller_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin.from('featured_promotions').select('*').eq('store_id', existingStore.id).order('created_at', { ascending: false }),
      supabaseAdmin.from('products').select('id', { count: 'exact', head: true }).eq('store_id', existingStore.id),
      supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('store_id', existingStore.id),
    ]);

    return res.status(200).json({
      success: true,
      store: {
        ...existingStore,
        seller: sellerRes.data || null,
        promotions: promotionsRes.data || [],
        counts: {
          products: productsCountRes.count || 0,
          orders: ordersCountRes.count || 0,
        },
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const now = new Date().toISOString();
    const updateFields = { updated_at: now };

    if (body.name !== undefined) {
      const cleanName = String(body.name).trim();
      if (!cleanName) return res.status(400).json({ error: 'Store name cannot be empty.' });
      updateFields.name = cleanName;
    }

    if (body.slug !== undefined) {
      const cleanSlug = String(body.slug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!cleanSlug) return res.status(400).json({ error: 'Invalid slug.' });
      if (cleanSlug !== existingStore.slug) {
        const { data: clash } = await supabaseAdmin.from('stores').select('id').eq('slug', cleanSlug).neq('id', id).maybeSingle();
        if (clash) return res.status(400).json({ error: 'Slug already belongs to another store.' });
      }
      updateFields.slug = cleanSlug;
    }

    if (body.status !== undefined) {
      if (!VALID_STORE_STATUSES.has(body.status)) {
        return res.status(400).json({ error: `Invalid status. Expected: ${[...VALID_STORE_STATUSES].join(', ')}` });
      }
      if (existingStore.is_alona_official && body.status !== 'active' && !body.confirm_official_status_change) {
        return res.status(400).json({
          error: 'Official ALONA store cannot be deactivated without explicit confirmation.',
        });
      }
      updateFields.status = body.status;
    }

    if (body.seller_id !== undefined) {
      if (body.seller_id === null) {
        if (!existingStore.is_alona_official) {
          return res.status(400).json({ error: 'Non-official stores must remain linked to a seller record.' });
        }
        updateFields.seller_id = null;
      } else {
        const { data: targetSeller, error: sellerErr } = await supabaseAdmin
          .from('sellers')
          .select('id, status')
          .eq('id', body.seller_id)
          .single();
        if (sellerErr || !targetSeller) {
          return res.status(404).json({ error: 'Assigned seller_id not found.' });
        }
        updateFields.seller_id = targetSeller.id;
      }
    }

    if (body.location_id !== undefined) updateFields.location_id = body.location_id || null;
    if (body.logo_url !== undefined) updateFields.logo_url = body.logo_url || null;
    if (body.banner_url !== undefined) updateFields.banner_url = body.banner_url || null;
    if (body.website_url !== undefined) {
      const { value: normalizedUrl, error: urlErr } = normalizeWebsiteUrl(body.website_url);
      if (urlErr) return res.status(400).json({ error: urlErr });
      if (normalizedUrl !== undefined) updateFields.website_url = normalizedUrl;
    }
    if (body.description !== undefined) updateFields.description = body.description || null;
    if (body.city !== undefined) updateFields.city = body.city ? String(body.city).trim() : null;
    if (body.state !== undefined) updateFields.state = body.state ? String(body.state).trim() : null;
    if (body.categories !== undefined) {
      updateFields.categories = Array.isArray(body.categories)
        ? body.categories.map((c) => String(c).trim()).filter(Boolean)
        : [];
    }

    if (body.is_verified !== undefined) updateFields.is_verified = Boolean(body.is_verified);
    if (body.is_featured !== undefined) updateFields.is_featured = Boolean(body.is_featured);
    if (body.is_sponsored !== undefined) updateFields.is_sponsored = Boolean(body.is_sponsored);
    if (body.manual_rank !== undefined) {
      const rankNum = Number(body.manual_rank);
      if (!Number.isFinite(rankNum) || rankNum < 1) {
        return res.status(400).json({ error: 'manual_rank must be 1 or greater.' });
      }
      const normalizedRank = Math.floor(rankNum);
      if (existingStore.is_alona_official) {
        if (normalizedRank !== 1) {
          return res.status(400).json({ error: 'ALONA LABEL must always remain Priority 1.' });
        }
        updateFields.manual_rank = 1;
      } else {
        if (normalizedRank < 2) {
          return res.status(400).json({ error: 'Priority 1 is reserved exclusively for ALONA LABEL. Choose Priority 2 or higher.' });
        }
        updateFields.manual_rank = normalizedRank;
      }
    }
    if (body.rank_score !== undefined) {
      const scoreNum = Number(body.rank_score);
      if (!Number.isFinite(scoreNum)) return res.status(400).json({ error: 'Invalid rank_score.' });
      updateFields.rank_score = scoreNum;
    }

    const { data: updatedStore, error: updateErr } = await supabaseAdmin
      .from('stores')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    // Optional seller status sync when activating/suspending a partner store
    if (body.sync_seller_status && updatedStore.seller_id && body.status) {
      const sellerStatus =
        body.status === 'active' ? 'approved' :
        body.status === 'suspended' ? 'suspended' :
        body.status === 'rejected' ? 'rejected' : 'pending';
      await supabaseAdmin
        .from('sellers')
        .update({ status: sellerStatus, updated_at: now })
        .eq('id', updatedStore.seller_id);
    }

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'store_updated',
      entityType: 'store',
      entityId: updatedStore.id,
      details: { store_code: updatedStore.store_code, updated_fields: Object.keys(updateFields) },
    });

    return res.status(200).json({ success: true, store: updatedStore });
  }

  if (req.method === 'DELETE') {
    if (existingStore.is_alona_official) {
      return res.status(400).json({ error: 'The official ALONA LABEL store cannot be deleted.' });
    }

    // Check linked records; if orders or products exist, suspend cleanly instead of failing FK
    const [{ count: prodCount }, { count: orderCount }] = await Promise.all([
      supabaseAdmin.from('products').select('id', { count: 'exact', head: true }).eq('store_id', id),
      supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('store_id', id),
    ]);

    if ((prodCount || 0) > 0 || (orderCount || 0) > 0) {
      const { data: suspendedStore, error: suspendErr } = await supabaseAdmin
        .from('stores')
        .update({ status: 'suspended', is_featured: false, is_sponsored: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();
      if (suspendErr) return res.status(500).json({ error: suspendErr.message });

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'store_suspended_instead_of_delete',
        entityType: 'store',
        entityId: id,
        details: { store_code: existingStore.store_code, products: prodCount, orders: orderCount },
      });

      return res.status(200).json({
        success: true,
        suspendedOnly: true,
        message: 'Store has linked products or orders, so it was suspended instead of deleted.',
        store: suspendedStore,
      });
    }

    const { error: delErr } = await supabaseAdmin.from('stores').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'store_deleted',
      entityType: 'store',
      entityId: id,
      details: { store_code: existingStore.store_code },
    });

    return res.status(200).json({ success: true, message: 'Store deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
