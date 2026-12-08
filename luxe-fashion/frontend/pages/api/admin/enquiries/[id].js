// ============================================
// GET / PATCH / DELETE /api/admin/enquiries/[id]
// ============================================
import { supabaseAdmin, requireAdmin, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';

const VALID_STATUSES = new Set(['new', 'in_review', 'quoted', 'converted', 'closed']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Enquiry ID is required.' });

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('customer_enquiries')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) {
    return res.status(404).json({ error: 'Enquiry not found.' });
  }

  if (req.method === 'GET') {
    const [storeRes, quotesRes] = await Promise.all([
      existing.store_id
        ? supabaseAdmin.from('stores').select('id, store_code, slug, name, status').eq('id', existing.store_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin.from('quotations').select('*').eq('enquiry_id', existing.id).order('created_at', { ascending: false }),
    ]);

    return res.status(200).json({
      success: true,
      enquiry: {
        ...existing,
        store: storeRes.data || null,
        quotations: quotesRes.data || [],
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const updateFields = { updated_at: new Date().toISOString() };

    if (body.status !== undefined) {
      if (!VALID_STATUSES.has(body.status)) {
        return res.status(400).json({ error: `Invalid status. Allowed: ${[...VALID_STATUSES].join(', ')}` });
      }
      updateFields.status = body.status;
    }

    if (body.admin_notes !== undefined) updateFields.admin_notes = body.admin_notes;
    if (body.assigned_admin_id !== undefined) updateFields.assigned_admin_id = body.assigned_admin_id || null;

    if (body.store_id !== undefined) {
      if (body.store_id === null) {
        updateFields.store_id = null;
      } else {
        const { data: targetStore } = await supabaseAdmin.from('stores').select('id').eq('id', body.store_id).maybeSingle();
        if (!targetStore) return res.status(404).json({ error: 'Target store_id not found.' });
        updateFields.store_id = targetStore.id;
      }
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('customer_enquiries')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) return res.status(500).json({ error: updateErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'enquiry_updated',
      entityType: 'customer_enquiry',
      entityId: id,
      details: { enquiry_ref: existing.enquiry_ref, updated_fields: Object.keys(updateFields), status: updated.status },
    });

    return res.status(200).json({ success: true, enquiry: updated });
  }

  if (req.method === 'DELETE') {
    const { error: delErr } = await supabaseAdmin.from('customer_enquiries').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'enquiry_deleted',
      entityType: 'customer_enquiry',
      entityId: id,
      details: { enquiry_ref: existing.enquiry_ref },
    });

    return res.status(200).json({ success: true, message: 'Enquiry deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
