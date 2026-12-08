// ============================================
// GET / POST /api/admin/quotations
// Server-calculated wholesale & custom quotes linked to stores & enquiries
// ============================================
import { supabaseAdmin, requireAdmin, generateReferenceCode, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';
import { prepareQuotationWhatsAppLink } from '../../../../lib/whatsappCloud';

const VALID_STATUSES = new Set(['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted']);

function normalizeAndPriceLineItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'At least one quotation line item is required.' };
  }

  const normalized = [];
  let subtotal = 0;

  for (const item of rawItems) {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const quantity = Number(item?.quantity);
    const unitPrice = Number(item?.unit_price);

    if (!name) return { error: 'Each quotation line item requires a name.' };
    if (!Number.isInteger(quantity) || quantity < 1) return { error: `Invalid quantity for "${name}".` };
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return { error: `Invalid unit price for "${name}".` };

    const lineTotal = Math.round(quantity * unitPrice * 100) / 100;
    subtotal += lineTotal;

    normalized.push({
      product_id: item?.product_id || null,
      name,
      quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      size: item?.size ? String(item.size).trim() : null,
      color: item?.color ? String(item.color).trim() : null,
      notes: item?.notes ? String(item.notes).trim() : null,
    });
  }

  return {
    lineItems: normalized,
    subtotal: Math.round(subtotal * 100) / 100,
    error: null,
  };
}

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { status = 'all', store_id = 'all', enquiry_id = '', search = '' } = req.query;

    let query = supabaseAdmin
      .from('quotations')
      .select('*')
      .order('created_at', { ascending: false });

    if (status && status !== 'all') query = query.eq('status', status);
    if (store_id && store_id !== 'all') query = query.eq('store_id', store_id);
    if (enquiry_id) query = query.eq('enquiry_id', enquiry_id);
    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) query = query.or(`quote_ref.ilike.%${safe}%,notes.ilike.%${safe}%`);
    }

    const [{ data: quotations, error }, { data: stores }, { data: enquiries }] = await Promise.all([
      query,
      supabaseAdmin.from('stores').select('id, store_code, slug, name, status'),
      supabaseAdmin.from('customer_enquiries').select('id, enquiry_ref, customer_name, customer_phone, enquiry_type, status'),
    ]);

    if (error) return res.status(500).json({ error: error.message });
    const storeMap = new Map((stores || []).map((s) => [s.id, s]));
    const enquiryMap = new Map((enquiries || []).map((e) => [e.id, e]));

    return res.status(200).json({
      success: true,
      quotations: (quotations || []).map((q) => ({
        ...q,
        store: q.store_id ? storeMap.get(q.store_id) || null : null,
        enquiry: q.enquiry_id ? enquiryMap.get(q.enquiry_id) || null : null,
      })),
      stores: stores || [],
    });
  }

  if (req.method === 'POST') {
    const body = req.body || {};

    let resolvedStoreId = body.store_id || null;
    let resolvedUserId = body.user_id || null;
    let linkedEnquiry = null;

    if (body.enquiry_id) {
      const { data: enq, error: enqErr } = await supabaseAdmin
        .from('customer_enquiries')
        .select('*')
        .eq('id', body.enquiry_id)
        .single();
      if (enqErr || !enq) return res.status(404).json({ error: 'Linked enquiry_id not found.' });
      linkedEnquiry = enq;
      resolvedStoreId = resolvedStoreId || enq.store_id;
      resolvedUserId = resolvedUserId || enq.user_id;
    }

    if (!resolvedStoreId) {
      return res.status(400).json({ error: 'store_id is required to create a quotation.' });
    }

    const { data: storeRow, error: storeErr } = await supabaseAdmin
      .from('stores')
      .select('id, status')
      .eq('id', resolvedStoreId)
      .single();
    if (storeErr || !storeRow) {
      return res.status(404).json({ error: 'Selected store not found.' });
    }

    const { lineItems, subtotal, error: itemsErr } = normalizeAndPriceLineItems(body.line_items);
    if (itemsErr) return res.status(400).json({ error: itemsErr });

    const discount = Math.max(Number(body.discount) || 0, 0);
    const shippingCharge = Math.max(Number(body.shipping_charge) || 0, 0);
    const totalAmount = Math.round(Math.max(subtotal - discount + shippingCharge, 0) * 100) / 100;
    const quoteStatus = VALID_STATUSES.has(body.status) && body.status !== 'converted' ? body.status : 'sent';
    const quoteRef = generateReferenceCode('QT');

    const { data: quotation, error: insertErr } = await supabaseAdmin
      .from('quotations')
      .insert({
        quote_ref: quoteRef,
        enquiry_id: linkedEnquiry?.id || null,
        store_id: storeRow.id,
        user_id: resolvedUserId || null,
        line_items: lineItems,
        subtotal,
        discount,
        shipping_charge: shippingCharge,
        total_amount: totalAmount,
        valid_until: body.valid_until || null,
        status: quoteStatus,
        created_by: auth.user.id,
        notes: body.notes || null,
      })
      .select('*')
      .single();

    if (insertErr) return res.status(400).json({ error: insertErr.message });

    // Advance linked enquiry to 'quoted' when issuing a quote
    if (linkedEnquiry && ['new', 'in_review'].includes(linkedEnquiry.status)) {
      await supabaseAdmin
        .from('customer_enquiries')
        .update({ status: 'quoted', store_id: storeRow.id, updated_at: new Date().toISOString() })
        .eq('id', linkedEnquiry.id);
    }

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'quotation_created',
      entityType: 'quotation',
      entityId: quotation.id,
      details: { quote_ref: quotation.quote_ref, store_id: storeRow.id, total_amount: totalAmount },
    });

    let whatsappPrepared = null;
    try {
      whatsappPrepared = await prepareQuotationWhatsAppLink(quotation, { enquiry: linkedEnquiry, req });
    } catch (waErr) {
      console.error('Quotation WhatsApp link prep error:', waErr);
      whatsappPrepared = { state: 'error', whatsappUrl: null, messageText: '' };
    }

    return res.status(201).json({ success: true, quotation, whatsapp: whatsappPrepared });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
