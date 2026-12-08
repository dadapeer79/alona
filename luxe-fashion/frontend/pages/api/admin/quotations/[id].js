// ============================================
// GET / PATCH / DELETE /api/admin/quotations/[id]
// Includes atomic quotation-to-order conversion
// ============================================
import { supabaseAdmin, requireAdmin, getVerifiedActiveStoresForOrder, recordAdminAuditLog, generateReferenceCode } from '../../../../lib/supabaseAdmin';
import { fetchStoreSellerMap, prepareOrderWhatsAppLink, prepareQuotationWhatsAppLink } from '../../../../lib/whatsappCloud';

const VALID_STATUSES = new Set(['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Quotation ID is required.' });

  const { data: quote, error: fetchErr } = await supabaseAdmin
    .from('quotations')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !quote) {
    return res.status(404).json({ error: 'Quotation not found.' });
  }

  if (req.method === 'GET') {
    const [storeRes, enquiryRes] = await Promise.all([
      quote.store_id
        ? supabaseAdmin.from('stores').select('id, store_code, slug, name, status').eq('id', quote.store_id).maybeSingle()
        : Promise.resolve({ data: null }),
      quote.enquiry_id
        ? supabaseAdmin.from('customer_enquiries').select('*').eq('id', quote.enquiry_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    return res.status(200).json({
      success: true,
      quotation: {
        ...quote,
        store: storeRes.data || null,
        enquiry: enquiryRes.data || null,
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const now = new Date().toISOString();

    // --- Convert Quotation into a Verified Store Order ---
    if (body.action === 'convert_to_order') {
      if (quote.status === 'converted') {
        return res.status(400).json({ error: 'This quotation has already been converted into an order.' });
      }
      if (['rejected', 'expired'].includes(quote.status)) {
        return res.status(400).json({ error: `Cannot convert a ${quote.status} quotation.` });
      }
      if (!quote.store_id) {
        return res.status(400).json({ error: 'Quotation has no assigned store_id.' });
      }

      const { storeMap, error: storeErr } = await getVerifiedActiveStoresForOrder();
      if (storeErr || !storeMap.has(quote.store_id)) {
        return res.status(400).json({ error: 'Assigned store must be active and seller-approved before converting to an order.' });
      }

      let linkedEnquiry = null;
      if (quote.enquiry_id) {
        const { data: enq } = await supabaseAdmin
          .from('customer_enquiries')
          .select('*')
          .eq('id', quote.enquiry_id)
          .maybeSingle();
        linkedEnquiry = enq || null;
      }

      const userName = body.user_name?.trim() || linkedEnquiry?.customer_name || body.shipping_address?.fullName || '';
      const userPhone = body.user_phone?.trim() || linkedEnquiry?.customer_phone || body.shipping_address?.phone || '';
      const userEmail = body.user_email?.trim() || linkedEnquiry?.customer_email || '';
      const shippingAddress = body.shipping_address || {
        fullName: userName || 'Customer',
        phone: userPhone,
        line1: body.address || 'Confirmed via Quotation',
        city: body.city || '',
        state: body.state || '',
        pincode: body.pincode || '',
      };

      if (!userName || !userPhone) {
        return res.status(400).json({ error: 'Customer name and phone are required to convert quotation into an order.' });
      }

      const storeSellerMap = await fetchStoreSellerMap([quote.store_id]);
      const storeMeta = storeSellerMap.get(quote.store_id) || storeMap.get(quote.store_id);

      const orderItems = (Array.isArray(quote.line_items) ? quote.line_items : []).map((li) => {
        const unitPrice = Number(li.unit_price || 0);
        const qty = Math.max(1, Number(li.quantity || 1));
        return {
          product_id: li.product_id || null,
          store_id: quote.store_id,
          store_name: storeMeta?.name || '',
          store_code: storeMeta?.store_code || '',
          store_slug: storeMeta?.slug || '',
          is_alona_official: Boolean(storeMeta?.is_alona_official),
          seller_id: storeMeta?.seller?.id || null,
          seller_code: storeMeta?.seller?.seller_code || '',
          seller_name: storeMeta?.seller?.display_name || storeMeta?.name || '',
          name: li.name,
          price: unitPrice,
          quantity: qty,
          size: li.size || null,
          color: li.color || null,
          image: null,
          subtotal: Math.round(unitPrice * qty * 100) / 100,
        };
      });

      const orderId = generateReferenceCode('ALN').replace(/-/g, '');
      const paymentMethod = body.payment_method || 'upi';

      const { data: order, error: orderErr } = await supabaseAdmin
        .from('orders')
        .insert({
          order_id: orderId,
          user_id: quote.user_id || linkedEnquiry?.user_id || null,
          store_id: quote.store_id,
          enquiry_id: quote.enquiry_id || null,
          quotation_id: quote.id,
          source: 'quotation',
          customer_name: userName,
          phone: userPhone,
          user_name: userName,
          user_email: userEmail,
          user_phone: userPhone,
          items: orderItems,
          shipping_address: shippingAddress,
          payment_method: paymentMethod,
          subtotal: Number(quote.subtotal),
          discount: Number(quote.discount),
          shipping_charge: Number(quote.shipping_charge),
          total_amount: Number(quote.total_amount),
          advance_paid_amount: Number(body.advance_paid_amount) || 0,
          cod_due_amount: paymentMethod === 'cod'
            ? Math.max(Number(quote.total_amount) - (Number(body.advance_paid_amount) || 0), 0)
            : 0,
          customer_note: quote.notes || body.customer_note || null,
          order_status: 'pending',
          payment_status: body.payment_status || 'pending',
          status_history: [{
            status: 'pending',
            timestamp: now,
            note: `Order created from quotation ${quote.quote_ref}`,
            updated_by: auth.user.id,
          }],
        })
        .select('*')
        .single();

      if (orderErr || !order) {
        return res.status(500).json({ error: orderErr?.message || 'Failed to create order from quotation.' });
      }

      await supabaseAdmin
        .from('quotations')
        .update({ status: 'converted', updated_at: now })
        .eq('id', quote.id);

      if (quote.enquiry_id) {
        await supabaseAdmin
          .from('customer_enquiries')
          .update({ status: 'converted', updated_at: now })
          .eq('id', quote.enquiry_id);
      }

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'quotation_converted_to_order',
        entityType: 'quotation',
        entityId: quote.id,
        details: { quote_ref: quote.quote_ref, order_id: order.order_id, store_id: quote.store_id },
      });

      let whatsappPrepared = null;
      try {
        whatsappPrepared = await prepareOrderWhatsAppLink(order, { req, recordLog: false });
      } catch (waErr) {
        console.error('Quotation order WhatsApp prep error:', waErr);
        whatsappPrepared = { state: 'error', mode: 'customer_initiated', whatsappUrl: null, messageText: '' };
      }

      return res.status(200).json({
        success: true,
        message: `Quotation converted to Order ${order.order_id}.`,
        order,
        whatsapp: whatsappPrepared,
      });
    }

    // --- Standard Quotation Edit ---
    const updateFields = { updated_at: now };

    if (body.status !== undefined) {
      if (!VALID_STATUSES.has(body.status)) {
        return res.status(400).json({ error: `Invalid status. Allowed: ${[...VALID_STATUSES].join(', ')}` });
      }
      updateFields.status = body.status;
    }

    let nextSubtotal = Number(quote.subtotal);
    if (Array.isArray(body.line_items) && body.line_items.length > 0) {
      let sum = 0;
      const normalized = [];
      for (const item of body.line_items) {
        const qty = Number(item?.quantity);
        const unit = Number(item?.unit_price);
        if (!item?.name || !Number.isInteger(qty) || qty < 1 || !Number.isFinite(unit) || unit < 0) {
          return res.status(400).json({ error: 'Invalid line item data.' });
        }
        const lineTotal = Math.round(qty * unit * 100) / 100;
        sum += lineTotal;
        normalized.push({ ...item, quantity: qty, unit_price: unit, line_total: lineTotal });
      }
      updateFields.line_items = normalized;
      updateFields.subtotal = Math.round(sum * 100) / 100;
      nextSubtotal = updateFields.subtotal;
    }

    const nextDiscount = body.discount !== undefined ? Math.max(Number(body.discount) || 0, 0) : Number(quote.discount);
    const nextShipping = body.shipping_charge !== undefined ? Math.max(Number(body.shipping_charge) || 0, 0) : Number(quote.shipping_charge);
    updateFields.discount = nextDiscount;
    updateFields.shipping_charge = nextShipping;
    updateFields.total_amount = Math.round(Math.max(nextSubtotal - nextDiscount + nextShipping, 0) * 100) / 100;

    if (body.valid_until !== undefined) updateFields.valid_until = body.valid_until || null;
    if (body.notes !== undefined) updateFields.notes = body.notes || null;

    const { data: updatedQuote, error: updErr } = await supabaseAdmin
      .from('quotations')
      .update(updateFields)
      .eq('id', id)
      .select('*')
      .single();

    if (updErr) return res.status(500).json({ error: updErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'quotation_updated',
      entityType: 'quotation',
      entityId: id,
      details: { quote_ref: quote.quote_ref, status: updatedQuote.status },
    });

    let whatsappPrepared = null;
    try {
      let linkedEnq = null;
      if (updatedQuote.enquiry_id) {
        const { data: eRow } = await supabaseAdmin
          .from('customer_enquiries')
          .select('enquiry_ref, customer_name, customer_phone, customer_email')
          .eq('id', updatedQuote.enquiry_id)
          .maybeSingle();
        linkedEnq = eRow || null;
      }
      whatsappPrepared = await prepareQuotationWhatsAppLink(updatedQuote, { enquiry: linkedEnq, req });
    } catch (waErr) {
      console.error('Quotation status WhatsApp prep error:', waErr);
      whatsappPrepared = { state: 'error', whatsappUrl: null, messageText: '' };
    }

    return res.status(200).json({ success: true, quotation: updatedQuote, whatsapp: whatsappPrepared });
  }

  if (req.method === 'DELETE') {
    if (quote.status === 'converted') {
      return res.status(400).json({ error: 'Converted quotations cannot be deleted.' });
    }
    const { error: delErr } = await supabaseAdmin.from('quotations').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'quotation_deleted',
      entityType: 'quotation',
      entityId: id,
      details: { quote_ref: quote.quote_ref },
    });

    return res.status(200).json({ success: true, message: 'Quotation deleted.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
