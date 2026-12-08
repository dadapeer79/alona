// ============================================
// SERVER-SIDE CUSTOMER-INITIATED WHATSAPP PREPARATION SERVICE
// Resolves central ALONA LABEL WhatsApp number from `public.settings` (`id = 'global'`),
// enriches multi-store orders & enquiries with authoritative DB store/seller/product image data,
// logs prepared interaction state in `whatsapp_conversations` / `whatsapp_messages` (`queued` = link prepared),
// and returns normalized `https://wa.me/<CENTRAL_NUMBER>?text=...` links so CUSTOMERS initiate & press SEND.
//
// ZERO automatic outbound Meta Graph API dispatches are sent from this module.
// ============================================
import { supabaseAdmin } from './supabaseAdmin.js';
import {
  SETTINGS_ROW_ID,
  validateAndNormalizeWhatsAppNumber,
  buildWhatsAppUrl,
  resolvePublicProductImageUrl,
  buildProductPageUrl,
  prepareWhatsAppLink,
  buildOrderWhatsAppText,
  buildEnquiryWhatsAppText,
  buildPaymentReferenceWhatsAppText,
  buildSellerApplicationWhatsAppText,
  buildQuotationWhatsAppText,
} from './whatsappMessages.js';

export function resolveSiteBaseUrl(req) {
  const configuredCanonical = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    ''
  ).trim();
  if (configuredCanonical) {
    return configuredCanonical.replace(/\/+$/, '');
  }

  const vercelProdUrl = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (vercelProdUrl) {
    const withScheme = /^https?:\/\//i.test(vercelProdUrl) ? vercelProdUrl : `https://${vercelProdUrl}`;
    return withScheme.replace(/\/+$/, '');
  }

  const vercelUrl = (process.env.VERCEL_URL || '').trim();
  if (vercelUrl && process.env.VERCEL_ENV === 'production') {
    const withScheme = /^https?:\/\//i.test(vercelUrl) ? vercelUrl : `https://${vercelUrl}`;
    return withScheme.replace(/\/+$/, '');
  }

  if (req?.headers?.host) {
    const host = String(req.headers.host).trim();
    const isLocalHost = /^localhost(?::\d+)?$/i.test(host) || /^127\.0\.0\.1(?::\d+)?$/i.test(host);
    if (!isLocalHost || process.env.NODE_ENV !== 'production') {
      const proto = req.headers['x-forwarded-proto'] || (isLocalHost ? 'http' : 'https');
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
  }

  return '';
}

export async function resolveAlonaRecipientNumber() {
  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('whatsapp_number, central_whatsapp_channel_enabled')
    .eq('id', SETTINGS_ROW_ID)
    .single();

  if (!error && data) {
    if (data.central_whatsapp_channel_enabled === false) {
      return { recipient: null, source: 'disabled', disabled: true };
    }
    if (data.whatsapp_number) {
      const validated = validateAndNormalizeWhatsAppNumber(data.whatsapp_number);
      if (validated.valid) {
        return { recipient: validated.number, source: 'settings', disabled: false };
      }
    }
  }

  const envRecipient = process.env.ALONA_WHATSAPP_RECIPIENT_NUMBER || process.env.WHATSAPP_RECIPIENT_NUMBER;
  if (envRecipient) {
    const validated = validateAndNormalizeWhatsAppNumber(envRecipient);
    if (validated.valid) {
      return { recipient: validated.number, source: 'env', disabled: false };
    }
  }

  return { recipient: null, source: null, disabled: false };
}

/**
 * Fetches store + seller metadata from Supabase for the given store IDs.
 */
export async function fetchStoreSellerMap(storeIds = []) {
  const uniqueIds = [...new Set((storeIds || []).filter(Boolean))];
  const map = new Map();
  if (uniqueIds.length === 0) return map;

  const { data: stores, error: storeErr } = await supabaseAdmin
    .from('stores')
    .select('id, store_code, slug, name, seller_id, is_alona_official, is_verified, status')
    .in('id', uniqueIds);

  if (storeErr || !stores) return map;

  const sellerIds = [...new Set(stores.map((s) => s.seller_id).filter(Boolean))];
  const sellerMap = new Map();

  if (sellerIds.length > 0) {
    const { data: sellers } = await supabaseAdmin
      .from('sellers')
      .select('id, seller_code, owner_name, business_name, status')
      .in('id', sellerIds);

    for (const s of sellers || []) {
      sellerMap.set(s.id, s);
    }
  }

  for (const store of stores) {
    const seller = store.seller_id ? sellerMap.get(store.seller_id) || null : null;
    map.set(store.id, {
      id: store.id,
      store_code: store.store_code,
      slug: store.slug,
      name: store.name,
      is_alona_official: Boolean(store.is_alona_official),
      is_verified: Boolean(store.is_verified),
      status: store.status,
      seller: seller
        ? {
            id: seller.id,
            seller_code: seller.seller_code,
            owner_name: seller.owner_name,
            business_name: seller.business_name,
            display_name: seller.business_name || seller.owner_name || store.name,
          }
        : null,
    });
  }

  return map;
}

/**
 * Groups normalized order items by store and computes store-wise subtotals.
 */
export function buildOrderStoreBreakdown(items = [], storeSellerMap = new Map()) {
  const groupsMap = new Map();

  for (const item of items || []) {
    const storeId = item.store_id || 'unassigned';
    const storeMeta = storeSellerMap.get(item.store_id);
    const storeName = item.store_name || storeMeta?.name || 'Store';
    const storeCode = item.store_code || storeMeta?.store_code || '';
    const storeSlug = item.store_slug || storeMeta?.slug || '';
    const sellerName =
      item.seller_name ||
      storeMeta?.seller?.display_name ||
      storeMeta?.seller?.owner_name ||
      '';
    const sellerCode = item.seller_code || storeMeta?.seller?.seller_code || '';
    const isOfficial = Boolean(
      item.is_alona_official !== undefined ? item.is_alona_official : storeMeta?.is_alona_official
    );

    if (!groupsMap.has(storeId)) {
      groupsMap.set(storeId, {
        store_id: item.store_id || null,
        store_name: storeName,
        store_code: storeCode,
        store_slug: storeSlug,
        is_alona_official: isOfficial,
        seller_id: item.seller_id || storeMeta?.seller?.id || null,
        seller_code: sellerCode,
        seller_name: sellerName,
        subtotal: 0,
        item_count: 0,
        items: [],
      });
    }

    const group = groupsMap.get(storeId);
    const qty = Math.max(1, Number(item.quantity || 1));
    const unitPrice = Number(item.price || 0);
    const lineSubtotal = Number(item.subtotal ?? unitPrice * qty);

    group.subtotal = Math.round((group.subtotal + lineSubtotal) * 100) / 100;
    group.item_count += qty;
    group.items.push({
      ...item,
      quantity: qty,
      price: unitPrice,
      subtotal: lineSubtotal,
      store_name: storeName,
      store_code: storeCode,
      seller_name: sellerName,
      seller_code: sellerCode,
    });
  }

  return Array.from(groupsMap.values());
}

/**
 * Enriches ordered items with missing product slugs, SKUs, and public HTTPS image URLs from DB.
 */
export async function enrichOrderItemsWithProductDetails(items = []) {
  const itemList = Array.isArray(items) ? items : [];
  const needProdIds = [
    ...new Set(
      itemList
        .filter((i) => i?.product_id && (!i.slug || !resolvePublicProductImageUrl(i.image)))
        .map((i) => i.product_id)
    ),
  ];

  const prodMap = new Map();
  if (needProdIds.length > 0) {
    const { data: prods } = await supabaseAdmin
      .from('products')
      .select('id, slug, sku, images')
      .in('id', needProdIds);

    for (const p of prods || []) {
      const imgs = Array.isArray(p.images) ? p.images : [];
      const firstImg = imgs.find((i) => i?.isPrimary) || imgs[0] || null;
      prodMap.set(p.id, {
        slug: p.slug || '',
        sku: p.sku || null,
        image: resolvePublicProductImageUrl(firstImg),
      });
    }
  }

  return itemList.map((item) => {
    const dbProd = item?.product_id ? prodMap.get(item.product_id) : null;
    const resolvedImage = resolvePublicProductImageUrl(item?.image) || dbProd?.image || '';
    return {
      ...item,
      slug: item?.slug || dbProd?.slug || '',
      sku: item?.sku || dbProd?.sku || null,
      image: resolvedImage || item?.image || '',
    };
  });
}

async function upsertConversation({ customerPhone, customerName, userId, storeId, enquiryId, orderId }) {
  const nowIso = new Date().toISOString();

  if (orderId) {
    const { data: existingOrderConv } = await supabaseAdmin
      .from('whatsapp_conversations')
      .select('id')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingOrderConv?.id) {
      await supabaseAdmin
        .from('whatsapp_conversations')
        .update({ last_message_at: nowIso, updated_at: nowIso })
        .eq('id', existingOrderConv.id);
      return existingOrderConv.id;
    }
  }

  if (enquiryId) {
    const { data: existingEnqConv } = await supabaseAdmin
      .from('whatsapp_conversations')
      .select('id')
      .eq('enquiry_id', enquiryId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingEnqConv?.id) {
      await supabaseAdmin
        .from('whatsapp_conversations')
        .update({ last_message_at: nowIso, updated_at: nowIso })
        .eq('id', existingEnqConv.id);
      return existingEnqConv.id;
    }
  }

  const { data: inserted, error } = await supabaseAdmin
    .from('whatsapp_conversations')
    .insert({
      customer_phone: customerPhone || 'not_provided',
      customer_name: customerName || null,
      user_id: userId || null,
      store_id: storeId || null,
      enquiry_id: enquiryId || null,
      order_id: orderId || null,
      status: 'open',
      last_message_at: nowIso,
    })
    .select('id')
    .single();

  if (error) {
    console.error('whatsapp_conversations insert error:', error.message);
    return null;
  }
  return inserted?.id || null;
}

async function recordPreparedMessageLog({
  conversationId,
  messageType,
  bodyText,
  mediaUrl = null,
}) {
  if (!conversationId) return null;
  // Dedupe: reuse existing queued prepared link row for identical message_type + body_text
  const { data: existing } = await supabaseAdmin
    .from('whatsapp_messages')
    .select('id')
    .eq('conversation_id', conversationId)
    .eq('direction', 'outbound')
    .eq('message_type', messageType)
    .eq('delivery_status', 'queued')
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    await supabaseAdmin
      .from('whatsapp_messages')
      .update({ body_text: bodyText, media_url: mediaUrl || null })
      .eq('id', existing.id);
    return existing.id;
  }

  const { data: inserted } = await supabaseAdmin
    .from('whatsapp_messages')
    .insert({
      conversation_id: conversationId,
      direction: 'outbound',
      message_type: messageType,
      body_text: bodyText,
      media_url: mediaUrl || null,
      // 'queued' represents prepared customer-initiated link; NEVER mark 'sent' or 'delivered' here
      delivery_status: 'queued',
    })
    .select('id')
    .single();

  return inserted?.id || null;
}

/**
 * Prepares a customer-initiated WhatsApp order confirmation link for a persisted order.
 * Does NOT send any automatic outbound Meta Cloud API message.
 */
export async function prepareOrderWhatsAppLink(order, { req = null, recordLog = false } = {}) {
  if (!order?.id) {
    return { state: 'error', mode: 'customer_initiated', whatsappUrl: null, messageText: '', error: 'Order is required.' };
  }

  const rawItems = Array.isArray(order.items) ? order.items : [];
  const enrichedItems = await enrichOrderItemsWithProductDetails(rawItems);
  const storeIds = [...new Set([order.store_id, ...enrichedItems.map((i) => i.store_id)].filter(Boolean))];
  const storeSellerMap = await fetchStoreSellerMap(storeIds);
  const storeBreakdown = buildOrderStoreBreakdown(enrichedItems, storeSellerMap);
  const siteBaseUrl = resolveSiteBaseUrl(req);
  const messageText = buildOrderWhatsAppText({ ...order, items: enrichedItems }, storeBreakdown, { siteBaseUrl });

  const { recipient, disabled } = await resolveAlonaRecipientNumber();
  const prepared = prepareWhatsAppLink(recipient, messageText);

  let conversationId = null;
  let messageId = null;

  if (recordLog) {
    const addr = order.shipping_address || {};
    conversationId = await upsertConversation({
      customerPhone: addr.phone || order.user_phone || order.phone || 'not_provided',
      customerName: addr.fullName || order.user_name || order.customer_name || null,
      userId: order.user_id || null,
      storeId: storeIds.length === 1 ? storeIds[0] : null,
      orderId: order.id,
    });

    const firstImg = enrichedItems.map((i) => resolvePublicProductImageUrl(i.image)).find(Boolean) || null;
    messageId = await recordPreparedMessageLog({
      conversationId,
      messageType: 'customer_order_wa_link',
      bodyText: messageText,
      mediaUrl: firstImg,
    });
  }

  return {
    state: disabled ? 'channel_disabled' : (prepared.whatsappUrl ? 'link_prepared' : 'recipient_unavailable'),
    mode: 'customer_initiated',
    requiresManualSend: true,
    recipient: prepared.recipient,
    whatsappUrl: prepared.whatsappUrl,
    messageText: prepared.messageText,
    encodedText: prepared.encodedText,
    conversationId,
    messageId,
    storeBreakdown,
  };
}

/**
 * Prepares a customer-initiated WhatsApp enquiry link for a persisted customer_enquiries or contact_messages row.
 */
export async function prepareEnquiryWhatsAppLink(
  enquiry,
  { req = null, itemTitle = '', itemUrl = '', itemImageUrl = '', conversationEnquiryId = null, recordLog = false } = {}
) {
  const storeIds = enquiry?.store_id ? [enquiry.store_id] : [];
  const storeSellerMap = await fetchStoreSellerMap(storeIds);
  const storeMeta = enquiry?.store_id ? storeSellerMap.get(enquiry.store_id) || null : null;
  const siteBaseUrl = resolveSiteBaseUrl(req);

  const resolvedImageUrl = resolvePublicProductImageUrl(
    itemImageUrl || enquiry?.specifications?.reference_image_url || ''
  );

  const messageText = buildEnquiryWhatsAppText(enquiry, {
    storeMeta,
    itemTitle,
    itemUrl: itemUrl ? (itemUrl.startsWith('http') ? itemUrl : `${siteBaseUrl}${itemUrl}`) : '',
    itemImageUrl: resolvedImageUrl,
    siteBaseUrl,
  });

  const { recipient, disabled } = await resolveAlonaRecipientNumber();
  const prepared = prepareWhatsAppLink(recipient, messageText);

  let conversationId = null;
  let messageId = null;

  if (recordLog) {
    conversationId = await upsertConversation({
      customerPhone: enquiry?.customer_phone || 'not_provided',
      customerName: enquiry?.customer_name || null,
      userId: enquiry?.user_id || null,
      storeId: enquiry?.store_id || null,
      enquiryId: conversationEnquiryId || null,
    });

    messageId = await recordPreparedMessageLog({
      conversationId,
      messageType: `customer_${enquiry?.enquiry_type || 'general'}_wa_link`,
      bodyText: messageText,
      mediaUrl: resolvedImageUrl || null,
    });
  }

  return {
    state: disabled ? 'channel_disabled' : (prepared.whatsappUrl ? 'link_prepared' : 'recipient_unavailable'),
    mode: 'customer_initiated',
    requiresManualSend: true,
    recipient: prepared.recipient,
    whatsappUrl: prepared.whatsappUrl,
    messageText: prepared.messageText,
    encodedText: prepared.encodedText,
    conversationId,
    messageId,
  };
}

/**
 * Prepares a customer-initiated WhatsApp payment reference confirmation link.
 */
export async function preparePaymentReferenceWhatsAppLink(order, { req = null } = {}) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const storeIds = [...new Set([order?.store_id, ...items.map((i) => i.store_id)].filter(Boolean))];
  const storeSellerMap = await fetchStoreSellerMap(storeIds);
  const storeBreakdown = buildOrderStoreBreakdown(items, storeSellerMap);
  const siteBaseUrl = resolveSiteBaseUrl(req);

  const messageText = buildPaymentReferenceWhatsAppText(order, storeBreakdown, { siteBaseUrl });
  const { recipient, disabled } = await resolveAlonaRecipientNumber();
  const prepared = prepareWhatsAppLink(recipient, messageText);

  const addr = order?.shipping_address || {};
  const conversationId = await upsertConversation({
    customerPhone: addr.phone || order?.user_phone || 'not_provided',
    customerName: addr.fullName || order?.user_name || null,
    userId: order?.user_id || null,
    storeId: storeIds.length === 1 ? storeIds[0] : null,
    orderId: order?.id || null,
  });

  const messageId = await recordPreparedMessageLog({
    conversationId,
    messageType: 'customer_payment_ref_wa_link',
    bodyText: messageText,
  });

  return {
    state: disabled ? 'channel_disabled' : (prepared.whatsappUrl ? 'link_prepared' : 'recipient_unavailable'),
    mode: 'customer_initiated',
    requiresManualSend: true,
    recipient: prepared.recipient,
    whatsappUrl: prepared.whatsappUrl,
    messageText: prepared.messageText,
    encodedText: prepared.encodedText,
    conversationId,
    messageId,
  };
}

/**
 * Prepares an optional customer-initiated WhatsApp link for Seller Application introduction.
 */
export async function prepareSellerApplicationWhatsAppLink(application, { recordLog = false } = {}) {
  const messageText = buildSellerApplicationWhatsAppText(application);
  const { recipient, disabled } = await resolveAlonaRecipientNumber();
  const prepared = prepareWhatsAppLink(recipient, messageText);

  let conversationId = null;
  let messageId = null;
  if (recordLog) {
    conversationId = await upsertConversation({
      customerPhone: application?.mobile || 'not_provided',
      customerName: application?.owner_name || null,
    });
    messageId = await recordPreparedMessageLog({
      conversationId,
      messageType: 'customer_seller_app_wa_link',
      bodyText: messageText,
    });
  }

  return {
    state: disabled ? 'channel_disabled' : (prepared.whatsappUrl ? 'link_prepared' : 'recipient_unavailable'),
    mode: 'customer_initiated',
    requiresManualSend: true,
    recipient: prepared.recipient,
    whatsappUrl: prepared.whatsappUrl,
    messageText: prepared.messageText,
    encodedText: prepared.encodedText,
    conversationId,
    messageId,
  };
}

/**
 * Prepares a customer-initiated / shareable WhatsApp link for a Quotation without auto-sending.
 */
export async function prepareQuotationWhatsAppLink(quotation, { enquiry = null, req = null } = {}) {
  const storeIds = quotation?.store_id ? [quotation.store_id] : [];
  const storeSellerMap = await fetchStoreSellerMap(storeIds);
  const storeMeta = quotation?.store_id ? storeSellerMap.get(quotation.store_id) || null : null;
  const messageText = buildQuotationWhatsAppText(quotation, { storeMeta, enquiry });

  const { recipient, disabled } = await resolveAlonaRecipientNumber();
  const prepared = prepareWhatsAppLink(recipient, messageText);

  return {
    state: disabled ? 'channel_disabled' : (prepared.whatsappUrl ? 'link_prepared' : 'recipient_unavailable'),
    mode: 'customer_initiated',
    recipient: prepared.recipient,
    whatsappUrl: prepared.whatsappUrl,
    messageText: prepared.messageText,
    encodedText: prepared.encodedText,
    siteBaseUrl: resolveSiteBaseUrl(req),
  };
}

/**
 * Computes accurate WhatsApp confirmation & customer contact state for admin order views.
 * Never claims 'sent' or 'delivered' merely from link generation or click.
 */
export async function getOrderWhatsAppStatusMap(orderIds = [], ordersList = []) {
  const uniqueOrderIds = [...new Set((orderIds || []).filter(Boolean))];
  const orderById = new Map((ordersList || []).map((o) => [o.id, o]));
  const result = new Map();
  if (uniqueOrderIds.length === 0) return result;

  const { data: convs } = await supabaseAdmin
    .from('whatsapp_conversations')
    .select('id, order_id, customer_phone')
    .in('order_id', uniqueOrderIds);

  const convToOrder = new Map((convs || []).map((c) => [c.id, c.order_id]));
  const convIds = (convs || []).map((c) => c.id);

  let msgs = [];
  if (convIds.length > 0) {
    const { data: fetchedMsgs } = await supabaseAdmin
      .from('whatsapp_messages')
      .select('id, conversation_id, message_type, body_text, delivery_status, created_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false });
    msgs = fetchedMsgs || [];
  }

  const latestByOrder = new Map();
  const countByOrder = new Map();
  for (const m of msgs) {
    const oid = convToOrder.get(m.conversation_id);
    if (!oid) continue;
    countByOrder.set(oid, (countByOrder.get(oid) || 0) + 1);
    if (!latestByOrder.has(oid)) latestByOrder.set(oid, m);
  }

  for (const oid of uniqueOrderIds) {
    const order = orderById.get(oid) || {};
    const history = Array.isArray(order.status_history) ? order.status_history : [];
    const customerConfirmedEntry = history.find((h) => h?.whatsapp_confirmed_by_customer === true);
    const checkingInventoryEntry = [...history].reverse().find((h) => h?.stage === 'checking_inventory');
    const latestMsg = latestByOrder.get(oid) || null;

    let interactionState = latestMsg ? 'link_prepared' : 'pending_whatsapp_confirmation';
    if (order.order_status === 'cancelled') {
      interactionState = 'cancelled';
    } else if (order.whatsapp_notified_at) {
      interactionState = 'confirmed';
    } else if (checkingInventoryEntry && order.order_status === 'pending') {
      interactionState = 'checking_inventory';
    } else if (customerConfirmedEntry) {
      interactionState = 'customer_confirmed_sent';
    }

    const custPhoneRaw = order.shipping_address?.phone || order.user_phone || order.phone || '';
    const custValidation = validateAndNormalizeWhatsAppNumber(
      custPhoneRaw && /^\d{10}$/.test(custPhoneRaw.replace(/\D/g, ''))
        ? `91${custPhoneRaw.replace(/\D/g, '')}`
        : custPhoneRaw
    );
    const adminFollowUpText = encodeURIComponent(
      `Hi ${order.shipping_address?.fullName || order.user_name || order.customer_name || 'Customer'}, regarding your ALONA LABEL Order ${order.order_id || oid} (₹${Math.round(Number(order.total_amount || 0))}).`
    );
    const adminFollowUpUrl = custValidation.valid
      ? buildWhatsAppUrl(custValidation.number, adminFollowUpText)
      : null;

    result.set(oid, {
      latest: latestMsg,
      attempts: countByOrder.get(oid) || 0,
      interactionState,
      customerConfirmedAt: customerConfirmedEntry?.timestamp || null,
      checkingInventoryAt: checkingInventoryEntry?.timestamp || null,
      adminVerifiedAt: order.whatsapp_notified_at || null,
      customerPhone: custPhoneRaw || null,
      adminFollowUpUrl,
    });
  }

  return result;
}
