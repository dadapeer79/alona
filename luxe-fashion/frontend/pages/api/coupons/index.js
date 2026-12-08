import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const [{ data: coupons, error }, { data: stores }] = await Promise.all([
      supabaseAdmin.from('coupons').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('stores').select('id, store_code, slug, name, is_alona_official'),
    ]);

    if (error) return res.status(500).json({ error: error.message });
    const storeMap = new Map((stores || []).map((s) => [s.id, s]));
    return res.status(200).json({
      success: true,
      coupons: (coupons || []).map((c) => ({ ...c, store: c.store_id ? storeMap.get(c.store_id) || null : null })),
    });
  }

  if (req.method === 'POST') {
    const {
      code, description, discount_type, discount_value, min_order_amount,
      max_discount, usage_limit, per_user_limit, valid_from, valid_until, is_active,
      store_id, storeId,
    } = req.body;

    if (!code || !discount_type || discount_value === undefined) {
      return res.status(400).json({ error: 'code, discount_type, and discount_value are required' });
    }

    const { storeId: resolvedStoreId, error: storeErr } = await resolveAdminWriteStoreId({
      storeId: store_id ?? storeId,
      allowOfficialDefault: false,
    });
    if (storeErr || !resolvedStoreId) {
      return res.status(400).json({ error: storeErr || 'Valid store_id is required.' });
    }

    const { data: coupon, error } = await supabaseAdmin
      .from('coupons')
      .insert({
        store_id: resolvedStoreId,
        code: code.toUpperCase().trim(),
        description: description || '',
        discount_type,
        discount_value,
        min_order_amount: min_order_amount || 0,
        max_discount: max_discount || null,
        usage_limit: usage_limit || null,
        per_user_limit: per_user_limit || null,
        valid_from: valid_from || new Date().toISOString(),
        valid_until: valid_until || null,
        is_active: is_active !== undefined ? is_active : true,
        used_count: 0,
        used_by: [],
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return res.status(400).json({ error: 'Coupon code already exists' });
      return res.status(500).json({ error: error.message });
    }
    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'coupon_created',
      entityType: 'coupon',
      entityId: coupon.id,
      details: { code: coupon.code, store_id: coupon.store_id },
    });
    return res.status(201).json({ success: true, coupon });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
