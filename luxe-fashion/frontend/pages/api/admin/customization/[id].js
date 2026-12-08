// ============================================
// PUT / PATCH / DELETE /api/admin/customization/[id]?entity=product|pricing|post
// ============================================
import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages } from '../../../../lib/supabaseAdmin';

const VALID_PUB_STATUS = new Set(['draft', 'pending_review', 'published', 'archived']);
const ENTITY_TABLE = {
  product: 'customization_products',
  pricing: 'customization_pricing',
  post: 'customization_posts',
};

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  const entity = req.query.entity || req.body?.entity || 'product';
  const table = ENTITY_TABLE[entity];

  if (!id || !table) {
    return res.status(400).json({ error: 'Valid id and entity (product|pricing|post) are required.' });
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const body = req.body || {};
    const updateFields = {};

    if (body.store_id !== undefined || body.storeId !== undefined) {
      const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
        storeId: body.store_id ?? body.storeId,
        allowOfficialDefault: false,
      });
      if (storeErr || !storeId) return res.status(400).json({ error: storeErr || 'Invalid store_id.' });
      updateFields.store_id = storeId;
    }

    if (entity === 'product') {
      if (body.name !== undefined) updateFields.name = String(body.name).trim();
      if (body.description !== undefined) updateFields.description = body.description;
      if (body.base_price !== undefined) updateFields.base_price = body.base_price === '' || body.base_price === null ? null : Number(body.base_price);
      if (body.images !== undefined) updateFields.images = sanitizeProductImages(body.images);
      if (body.available_sizes !== undefined) updateFields.available_sizes = body.available_sizes;
      if (body.available_colors !== undefined) updateFields.available_colors = body.available_colors;
      if (body.fabric !== undefined) updateFields.fabric = body.fabric || null;
      if (body.gsm !== undefined) updateFields.gsm = body.gsm ? parseInt(body.gsm, 10) : null;
      if (body.print_type !== undefined) updateFields.print_type = body.print_type || null;
      if (body.moq !== undefined) updateFields.moq = Math.max(parseInt(body.moq, 10) || 1, 1);
      if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);
      if (body.publication_status !== undefined) {
        if (!VALID_PUB_STATUS.has(body.publication_status)) return res.status(400).json({ error: 'Invalid publication_status.' });
        updateFields.publication_status = body.publication_status;
      }
    } else if (entity === 'pricing') {
      if (body.min_quantity !== undefined) updateFields.min_quantity = parseInt(body.min_quantity, 10);
      if (body.max_quantity !== undefined) {
        updateFields.max_quantity = body.max_quantity === '' || body.max_quantity === null ? null : parseInt(body.max_quantity, 10);
      }
      if (body.price_per_unit !== undefined) updateFields.price_per_unit = parseFloat(body.price_per_unit);
      if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);
    } else if (entity === 'post') {
      if (body.title !== undefined) updateFields.title = String(body.title).trim();
      if (body.description !== undefined) updateFields.description = body.description;
      if (body.price !== undefined) updateFields.price = body.price ? parseFloat(body.price) : null;
      if (body.category !== undefined) updateFields.category = body.category || null;
      if (body.print_type !== undefined) updateFields.print_type = body.print_type || null;
      if (body.image_url !== undefined) updateFields.image_url = body.image_url || null;
      if (body.is_published !== undefined) updateFields.is_published = Boolean(body.is_published);
      if (body.publication_status !== undefined) {
        if (!VALID_PUB_STATUS.has(body.publication_status)) return res.status(400).json({ error: 'Invalid publication_status.' });
        updateFields.publication_status = body.publication_status;
      }
    }

    const { data, error } = await supabaseAdmin.from(table).update(updateFields).eq('id', id).select('*').single();
    if (error) return res.status(400).json({ error: error.message });
    if (!data) return res.status(404).json({ error: 'Item not found.' });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: `customization_${entity}_updated`,
      entityType: `customization_${entity}`,
      entityId: id,
      details: { updated_fields: Object.keys(updateFields) },
    });

    return res.status(200).json({ success: true, item: data, entity });
  }

  if (req.method === 'DELETE') {
    const { error } = await supabaseAdmin.from(table).delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: `customization_${entity}_deleted`,
      entityType: `customization_${entity}`,
      entityId: id,
      details: {},
    });

    return res.status(200).json({ success: true, message: 'Customization item deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
