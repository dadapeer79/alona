import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Coupon id is required' });
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const body = req.body || {};
    const updateFields = {
      updated_at: new Date().toISOString(),
    };

    if (body.store_id !== undefined || body.storeId !== undefined) {
      const { storeId: resolvedStoreId, error: storeErr } = await resolveAdminWriteStoreId({
        storeId: body.store_id ?? body.storeId,
        allowOfficialDefault: false,
      });
      if (storeErr || !resolvedStoreId) {
        return res.status(400).json({ error: storeErr || 'Valid store_id is required.' });
      }
      updateFields.store_id = resolvedStoreId;
    }

    if (body.code !== undefined) updateFields.code = String(body.code).toUpperCase().trim();
    if (body.description !== undefined) updateFields.description = String(body.description || '');
    if (body.discount_type !== undefined) updateFields.discount_type = body.discount_type;
    if (body.discount_value !== undefined) updateFields.discount_value = Number(body.discount_value) || 0;
    if (body.min_order_amount !== undefined) updateFields.min_order_amount = Number(body.min_order_amount) || 0;
    if (body.max_discount !== undefined) updateFields.max_discount = body.max_discount ? Number(body.max_discount) : null;
    if (body.usage_limit !== undefined) updateFields.usage_limit = body.usage_limit ? parseInt(body.usage_limit, 10) : null;
    if (body.per_user_limit !== undefined) updateFields.per_user_limit = body.per_user_limit ? parseInt(body.per_user_limit, 10) : null;
    if (body.valid_from !== undefined) updateFields.valid_from = body.valid_from || null;
    if (body.valid_until !== undefined) updateFields.valid_until = body.valid_until || null;
    if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);

    const { data: coupon, error } = await supabaseAdmin
      .from('coupons')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') return res.status(400).json({ error: 'Coupon code already exists' });
      return res.status(400).json({ error: error.message });
    }
    if (!coupon) return res.status(404).json({ error: 'Coupon not found' });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'coupon_updated',
      entityType: 'coupon',
      entityId: coupon.id,
      details: { code: coupon.code, updated_fields: Object.keys(updateFields) },
    });

    return res.status(200).json({ success: true, coupon });
  }

  if (req.method === 'DELETE') {
    const { error } = await supabaseAdmin
      .from('coupons')
      .delete()
      .eq('id', id);

    if (error) return res.status(500).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'coupon_deleted',
      entityType: 'coupon',
      entityId: id,
      details: {},
    });

    return res.status(200).json({ success: true, message: 'Coupon deleted' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
