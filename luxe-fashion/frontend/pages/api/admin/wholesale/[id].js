// ============================================
// PUT / PATCH / DELETE /api/admin/wholesale/[id]
// ============================================
import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages } from '../../../../lib/supabaseAdmin';

const VALID_PUB_STATUS = new Set(['draft', 'pending_review', 'published', 'archived']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Wholesale product ID is required.' });

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const body = req.body || {};
    const updateFields = { updated_at: new Date().toISOString() };

    if (body.store_id !== undefined || body.storeId !== undefined) {
      const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
        storeId: body.store_id ?? body.storeId,
        allowOfficialDefault: false,
      });
      if (storeErr || !storeId) return res.status(400).json({ error: storeErr || 'Invalid store_id.' });
      updateFields.store_id = storeId;
    }

    if (body.brand !== undefined) updateFields.brand = String(body.brand).trim();
    if (body.name !== undefined) updateFields.name = String(body.name).trim();
    if (body.description !== undefined) updateFields.description = body.description;
    if (body.wholesale_price !== undefined) updateFields.wholesale_price = parseFloat(body.wholesale_price) || 0;
    if (body.moq !== undefined) updateFields.moq = Math.max(parseInt(body.moq, 10) || 1, 1);
    if (body.stock !== undefined) updateFields.stock = parseInt(body.stock, 10) || 0;
    if (body.sizes !== undefined) updateFields.sizes = body.sizes;
    if (body.colors !== undefined) updateFields.colors = body.colors;
    if (body.images !== undefined) updateFields.images = sanitizeProductImages(body.images);
    if (body.fabric !== undefined) updateFields.fabric = body.fabric || null;
    if (body.gsm !== undefined) updateFields.gsm = body.gsm ? parseInt(body.gsm, 10) : null;
    if (body.price_tiers !== undefined) updateFields.price_tiers = body.price_tiers;
    if (body.sample_work_urls !== undefined) updateFields.sample_work_urls = body.sample_work_urls;
    if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);
    if (body.publication_status !== undefined) {
      if (!VALID_PUB_STATUS.has(body.publication_status)) {
        return res.status(400).json({ error: 'Invalid publication_status.' });
      }
      updateFields.publication_status = body.publication_status;
    }

    const { data, error } = await supabaseAdmin
      .from('wholesale_products')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    if (!data) return res.status(404).json({ error: 'Wholesale product not found.' });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'wholesale_product_updated',
      entityType: 'wholesale_product',
      entityId: id,
      details: { updated_fields: Object.keys(updateFields) },
    });

    return res.status(200).json({ success: true, product: data });
  }

  if (req.method === 'DELETE') {
    const { error } = await supabaseAdmin.from('wholesale_products').delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'wholesale_product_deleted',
      entityType: 'wholesale_product',
      entityId: id,
      details: {},
    });

    return res.status(200).json({ success: true, message: 'Wholesale product deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
