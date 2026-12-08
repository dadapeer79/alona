// ============================================
// PATCH / DELETE /api/admin/promotions/[id]
// ============================================
import { supabaseAdmin, requireAdmin, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Promotion ID is required.' });

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('featured_promotions')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) {
    return res.status(404).json({ error: 'Promotion not found.' });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const updateFields = { updated_at: new Date().toISOString() };

    if (body.priority !== undefined) updateFields.priority = Math.max(parseInt(body.priority, 10) || 100, 1);
    if (body.fee_amount !== undefined) updateFields.fee_amount = Math.max(Number(body.fee_amount) || 0, 0);
    if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);
    if (body.starts_at !== undefined) updateFields.starts_at = new Date(body.starts_at).toISOString();
    if (body.ends_at !== undefined) updateFields.ends_at = new Date(body.ends_at).toISOString();

    const finalStarts = new Date(updateFields.starts_at || existing.starts_at);
    const finalEnds = new Date(updateFields.ends_at || existing.ends_at);
    if (Number.isNaN(finalStarts.getTime()) || Number.isNaN(finalEnds.getTime()) || finalEnds <= finalStarts) {
      return res.status(400).json({ error: 'ends_at must be strictly after starts_at.' });
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('featured_promotions')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (updErr) return res.status(400).json({ error: updErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'promotion_updated',
      entityType: 'featured_promotion',
      entityId: id,
      details: { updated_fields: Object.keys(updateFields) },
    });

    return res.status(200).json({ success: true, promotion: updated });
  }

  if (req.method === 'DELETE') {
    const { error: delErr } = await supabaseAdmin.from('featured_promotions').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'promotion_deleted',
      entityType: 'featured_promotion',
      entityId: id,
      details: {},
    });

    return res.status(200).json({ success: true, message: 'Promotion deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
