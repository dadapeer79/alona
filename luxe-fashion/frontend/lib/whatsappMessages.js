// ============================================
// UNIFIED ALONA LABEL WHATSAPP MESSAGE BUILDER & URL SYSTEM
// Shared isomorphic pure module (safe for BOTH Next.js server routes and browser React components).
// Customer-initiated architecture: builds rich, pre-filled https://wa.me/<CENTRAL_NUMBER>?text=...
// links so customers manually review and press SEND from their own WhatsApp number.
// ============================================
import { SETTINGS_ROW_ID, buildWhatsAppUrl, validateAndNormalizeWhatsAppNumber } from './whatsappValidation.js';

const MAX_WHATSAPP_URL_TEXT_CHARS = 3800;

export { SETTINGS_ROW_ID, buildWhatsAppUrl, validateAndNormalizeWhatsAppNumber };

export function formatInrAmount(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

export function formatIstTimestamp(ts) {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  try {
    return (
      d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return d.toISOString();
  }
}

/**
 * Resolves an image field (string or { url }) to a valid public HTTPS URL.
 * Converts bare relative storage keys using supabaseBaseUrl when supplied.
 * Rejects insecure http:// or fake/invalid URLs cleanly.
 */
export function resolvePublicProductImageUrl(rawImage, supabaseBaseUrl = '') {
  const candidate =
    typeof rawImage === 'string'
      ? rawImage.trim()
      : (rawImage?.url || '').trim();
  if (!candidate) return '';

  if (/^https:\/\//i.test(candidate)) {
    return candidate;
  }

  const base = (
    supabaseBaseUrl ||
    (typeof process !== 'undefined' ? process.env?.NEXT_PUBLIC_SUPABASE_URL || '' : '')
  )
    .trim()
    .replace(/\/+$/, '');

  if (base && !/^https?:\/\//i.test(candidate) && !candidate.startsWith('/')) {
    return `${base}/storage/v1/object/public/media/${candidate.replace(/^\/+/, '')}`;
  }

  return '';
}

export function buildProductPageUrl(item = {}, siteBaseUrl = '') {
  const slugOrId = item.slug || item.product_slug || '';
  if (!slugOrId) return '';
  const path = `/product/${encodeURIComponent(slugOrId)}`;
  return siteBaseUrl ? `${siteBaseUrl.replace(/\/+$/, '')}${path}` : path;
}

/**
 * Prepares customer-initiated WhatsApp payload { whatsappUrl, encodedText, messageText, recipient }.
 */
export function prepareWhatsAppLink(centralNumber, messageText) {
  const validation = validateAndNormalizeWhatsAppNumber(centralNumber);
  const text = String(messageText || '').trim();
  const encodedText = encodeURIComponent(text);
  const whatsappUrl = validation.valid ? buildWhatsAppUrl(validation.number, encodedText) : null;

  return {
    recipient: validation.valid ? validation.number : null,
    validRecipient: validation.valid,
    messageText: text,
    encodedText,
    whatsappUrl,
  };
}

/**
 * Builds the complete customer-initiated WhatsApp order message (supports single-product,
 * multi-product, and multi-store orders with full store, seller, image & variant details).
 */
export function buildOrderWhatsAppText(order = {}, storeBreakdown = [], { siteBaseUrl = '', supabaseBaseUrl = '' } = {}) {
  const orderRef = order.order_id || order.orderId || order.id || 'PENDING_REF';
  const addr = order.shipping_address || order.shippingAddress || {};
  const isMultiStore = Array.isArray(storeBreakdown) && storeBreakdown.length > 1;
  const base = siteBaseUrl ? siteBaseUrl.replace(/\/+$/, '') : '';

  const customerName = addr.fullName || order.customer_name || order.user_name || 'Customer';
  const customerPhone = addr.phone || order.phone || order.user_phone || 'Not provided';
  const customerEmail = addr.email || order.user_email || '';

  const lines = [
    `*ALONA LABEL — ${isMultiStore ? 'MULTI-STORE ' : ''}ORDER REQUEST*`,
    ``,
    `Hi ALONA LABEL Team, I would like to place the following order:`,
    ``,
    `*Order Reference:* ${orderRef}`,
    `*Date / Time:* ${formatIstTimestamp(order.created_at || order.createdAt)}`,
    `*Payment Method:* ${String(order.payment_method || order.paymentMethod || 'upi').toUpperCase()}`,
    ``,
    `*CUSTOMER DETAILS*`,
    `Name: ${customerName}`,
    `WhatsApp / Mobile: ${customerPhone}`,
  ];

  if (customerEmail) lines.push(`Email: ${customerEmail}`);

  lines.push(``);
  lines.push(`*DELIVERY ADDRESS*`);
  if (addr.area) lines.push(`Area / Locality: ${addr.area}`);
  if (addr.line1) lines.push(`Address: ${addr.line1}`);
  if (addr.line2) lines.push(`Landmark / Line 2: ${addr.line2}`);
  const cityStatePin = [addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
  if (cityStatePin) lines.push(`City / State / PIN: ${cityStatePin}`);
  if (addr.country) lines.push(`Country: ${addr.country}`);
  if (Number.isFinite(Number(addr.latitude)) && Number.isFinite(Number(addr.longitude))) {
    lines.push(`Map Pin: https://maps.google.com/?q=${addr.latitude},${addr.longitude}`);
  }

  const groups = Array.isArray(storeBreakdown) ? storeBreakdown : [];
  lines.push(``);
  lines.push(`*ORDER ITEMS (${groups.length} ${groups.length === 1 ? 'Store' : 'Stores'})*`);

  for (const grp of groups) {
    const storeTag = grp.is_alona_official ? ' [ALONA Official]' : '';
    const storeCode = grp.store_code ? ` (${grp.store_code})` : '';
    const sellerLabel = grp.seller_name
      ? `Seller: ${grp.seller_name}${grp.seller_code ? ` (${grp.seller_code})` : ''}`
      : '';
    lines.push(`— *${grp.store_name || 'Marketplace Store'}${storeCode}${storeTag}*`);
    if (sellerLabel) lines.push(`  ${sellerLabel}`);

    for (const item of grp.items || []) {
      const qty = Math.max(1, Number(item.quantity || item.qty || 1));
      const unitPrice = Number(item.price || 0);
      const lineSub = Number(item.subtotal ?? unitPrice * qty);
      const skuTxt = item.sku ? ` [SKU: ${item.sku}]` : '';
      const variants = [
        item.size && `Size: ${item.size}`,
        (item.color || item.selectedColor) && `Color: ${item.color || item.selectedColor}`,
      ]
        .filter(Boolean)
        .join(' | ');

      lines.push(`  • *${item.name}*${skuTxt}`);
      if (variants) lines.push(`    Variant: ${variants}`);
      lines.push(`    Qty: ${qty} × ${formatInrAmount(unitPrice)} = ${formatInrAmount(lineSub)}`);

      const productUrl = buildProductPageUrl(item, base);
      if (productUrl) lines.push(`    Product Link: ${productUrl}`);

      const imgSource =
        item.image ||
        (Array.isArray(item.images) ? (item.images.find((i) => i?.isPrimary) || item.images[0]) : null);
      const imgUrl = resolvePublicProductImageUrl(imgSource, supabaseBaseUrl);
      if (imgUrl) lines.push(`    Product Image: ${imgUrl}`);
    }
    lines.push(`  *Store Subtotal:* ${formatInrAmount(grp.subtotal)}`);
  }

  const subtotalVal = Number(order.subtotal ?? 0);
  const discountVal = Number(order.discount ?? order.discount_amount ?? 0);
  const shippingVal = Number(order.shipping_charge ?? order.shippingCharge ?? 0);
  const totalVal = Number(order.total_amount ?? order.totalAmount ?? Math.max(subtotalVal - discountVal + shippingVal, 0));
  const noteText = order.customer_note || order.notes || '';

  lines.push(``);
  lines.push(`*FINANCIAL SUMMARY*`);
  lines.push(`Items Subtotal: ${formatInrAmount(subtotalVal)}`);
  if (discountVal > 0) {
    lines.push(`Discount${order.coupon_code ? ` (${order.coupon_code})` : ''}: -${formatInrAmount(discountVal)}`);
  }
  lines.push(`Delivery Charge: ${shippingVal === 0 ? 'FREE' : formatInrAmount(shippingVal)}`);
  lines.push(`*Final Total: ${formatInrAmount(totalVal)}*`);

  if (noteText) {
    lines.push(``);
    lines.push(`*Customer Note:* ${noteText}`);
  }

  const fullText = lines.join('\n');
  if (fullText.length <= MAX_WHATSAPP_URL_TEXT_CHARS) return fullText;
  return `${fullText.slice(0, MAX_WHATSAPP_URL_TEXT_CHARS - 60)}\n... [Order Ref: ${orderRef}]`;
}

/**
 * Builds customer-initiated WhatsApp messages for Contact, Product, Buy Now,
 * Wholesale, Customization (with reference image + manual attachment notice),
 * Store, Support, and Order Cancellation enquiries.
 */
export function buildEnquiryWhatsAppText(enquiry = {}, { storeMeta = null, itemTitle = '', itemUrl = '', itemImageUrl = '', siteBaseUrl = '' } = {}) {
  const typeRaw = String(enquiry.enquiry_type || 'general').toLowerCase();
  const typeLabel =
    typeRaw === 'contact'
      ? 'CONTACT / SUPPORT'
      : typeRaw === 'customization'
        ? 'CUSTOMIZATION ENQUIRY'
        : typeRaw === 'wholesale'
          ? 'WHOLESALE ENQUIRY'
          : typeRaw === 'retail'
            ? 'PRODUCT ENQUIRY'
            : `${typeRaw.toUpperCase()} ENQUIRY`;

  const ref = enquiry.enquiry_ref || enquiry.id || 'AL-ENQ';
  const ts = formatIstTimestamp(enquiry.created_at);
  const specs = enquiry.specifications && typeof enquiry.specifications === 'object' ? enquiry.specifications : {};
  const referenceImageUrl = specs.reference_image_url || enquiry.reference_image_url || '';

  const lines = [
    `*ALONA LABEL — ${typeLabel}*`,
    ``,
    `Hi ALONA LABEL Team, I have submitted a request on the website:`,
    ``,
    `*Reference ID:* ${ref}`,
    `*Date / Time:* ${ts}`,
    `*Type:* ${typeLabel}`,
    ``,
    `*CUSTOMER DETAILS*`,
    `Name: ${enquiry.customer_name || 'Customer'}`,
  ];

  if (enquiry.customer_phone) lines.push(`WhatsApp / Mobile: ${enquiry.customer_phone}`);
  if (enquiry.customer_email) lines.push(`Email: ${enquiry.customer_email}`);
  if (enquiry.company_name || specs.company || specs.company_name) {
    lines.push(`Company / Brand: ${enquiry.company_name || specs.company || specs.company_name}`);
  }

  if (storeMeta || enquiry.store_name) {
    lines.push(``);
    lines.push(`*STORE & SELLER*`);
    lines.push(`Store: ${storeMeta?.name || enquiry.store_name}${storeMeta?.store_code ? ` (${storeMeta.store_code})` : ''}`);
    if (storeMeta?.seller) {
      lines.push(`Seller: ${storeMeta.seller.display_name}${storeMeta.seller.seller_code ? ` (${storeMeta.seller.seller_code})` : ''}`);
    }
    if (siteBaseUrl && storeMeta?.slug) {
      lines.push(`Store Link: ${siteBaseUrl.replace(/\/+$/, '')}/stores/${storeMeta.slug}`);
    }
  }

  const effectiveItem = itemTitle || specs.item_title || specs.product_name || '';
  if (effectiveItem || enquiry.quantity || enquiry.subject || specs.order_id) {
    lines.push(``);
    lines.push(`*REQUEST DETAILS*`);
    if (specs.order_id) lines.push(`Order Reference: ${specs.order_id}`);
    if (enquiry.subject || specs.subject) lines.push(`Subject: ${enquiry.subject || specs.subject}`);
    if (effectiveItem) lines.push(`Item / Design: ${effectiveItem}`);
    if (enquiry.quantity) lines.push(`Quantity: ${enquiry.quantity}`);
    if (specs.size) lines.push(`Size: ${specs.size}`);
    if (specs.size_breakdown) lines.push(`Size Breakdown: ${specs.size_breakdown}`);
    if (specs.color) lines.push(`Color: ${specs.color}`);
    if (specs.print_type) lines.push(`Print / Customization: ${specs.print_type}`);
    if (specs.unit_price) lines.push(`Unit Price: ${formatInrAmount(specs.unit_price)}`);
    if (specs.estimated_unit_price) lines.push(`Est. Unit Price: ${formatInrAmount(specs.estimated_unit_price)}`);
    if (specs.estimated_total) lines.push(`Est. Total: ${formatInrAmount(specs.estimated_total)}`);
    if (specs.coupon_code) lines.push(`Promo / Coupon: ${specs.coupon_code}`);
    if (itemUrl) lines.push(`Product Link: ${itemUrl}`);
    if (itemImageUrl) lines.push(`Product Image: ${itemImageUrl}`);
  }

  if (referenceImageUrl) {
    lines.push(``);
    lines.push(`*UPLOADED REFERENCE IMAGE*`);
    lines.push(`Reference Image URL: ${referenceImageUrl}`);
    lines.push(`_(Note: Please also attach your original high-res artwork/image directly in WhatsApp before pressing Send if needed.)_`);
  }

  if (enquiry.message) {
    lines.push(``);
    lines.push(`*MY MESSAGE:*`);
    lines.push(String(enquiry.message));
  }

  const fullText = lines.join('\n');
  if (fullText.length <= MAX_WHATSAPP_URL_TEXT_CHARS) return fullText;
  return `${fullText.slice(0, MAX_WHATSAPP_URL_TEXT_CHARS - 30)}\n... [Ref: ${ref}]`;
}

/**
 * Builds customer-initiated WhatsApp message for confirming a submitted UPI / payment reference.
 */
export function buildPaymentReferenceWhatsAppText(order = {}, storeBreakdown = []) {
  const orderRef = order.order_id || order.orderId || order.id;
  const addr = order.shipping_address || order.shippingAddress || {};

  const lines = [
    `*ALONA LABEL — PAYMENT REFERENCE UPDATE*`,
    ``,
    `Hi ALONA LABEL Team, I have submitted my payment details:`,
    ``,
    `*Order Reference:* ${orderRef}`,
    `*Date / Time:* ${formatIstTimestamp(order.paid_at || new Date().toISOString())}`,
    `*Payment Method:* ${String(order.payment_method || 'upi').toUpperCase()}`,
    `*Payment Status:* ${String(order.payment_status || 'pending').toUpperCase()}`,
    ...(order.upi_transaction_id ? [`*UPI / Transaction Reference:* ${order.upi_transaction_id}`] : []),
    `*Amount Paid:* ${formatInrAmount(order.advance_paid_amount || order.total_amount)}`,
    ...(Number(order.cod_due_amount || 0) > 0 ? [`*Balance COD Due:* ${formatInrAmount(order.cod_due_amount)}`] : []),
    `*Order Total:* ${formatInrAmount(order.total_amount)}`,
    `*Customer:* ${addr.fullName || order.user_name || 'Customer'} (${addr.phone || order.user_phone || 'N/A'})`,
  ];

  if (Array.isArray(storeBreakdown) && storeBreakdown.length > 0) {
    lines.push(``);
    lines.push(`*Stores:* ${storeBreakdown.map((g) => `${g.store_name}${g.store_code ? ` (${g.store_code})` : ''}`).join(', ')}`);
  }

  return lines.join('\n').slice(0, MAX_WHATSAPP_URL_TEXT_CHARS);
}

/**
 * Builds customer-initiated WhatsApp message for Seller Introduction follow-up
 * after application persistence (excludes internal UUIDs, GSTIN, home/full address, or secrets).
 */
export function buildSellerApplicationWhatsAppText(app = {}) {
  const categories = Array.isArray(app.categories)
    ? app.categories.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  const introParts = [app.description, app.products_services]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  const links = Array.isArray(app.catalogue_urls)
    ? app.catalogue_urls.map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u))
    : [];

  const lines = [
    `*ALONA LABEL — SELLER INTRODUCTION*`,
    ``,
    `Hi ALONA LABEL Verification Team, I have submitted my seller application on the website:`,
    ``,
    `*Application Reference:* ${app.application_ref || 'AL-APP'}`,
    `*Date / Time:* ${formatIstTimestamp(app.created_at)}`,
    `*Store Name:* ${app.store_name || ''}`,
    `*Applicant:* ${app.owner_name || ''}`,
    `*Mobile / WhatsApp:* ${app.mobile || ''}`,
    `*Email:* ${app.email || ''}`,
    `*Location:* ${[app.city, app.state].filter(Boolean).join(', ')}`,
    `*Business Category:* ${categories.length > 0 ? categories.join(', ') : 'General Apparel'}`,
    ...(introParts.length > 0 ? [`*Business Introduction:* ${introParts.join(' — ').slice(0, 600)}`] : []),
    ...(links.length > 0 ? [`*Website / Instagram / Catalogue:* ${links.slice(0, 3).join(' | ')}`] : []),
  ];
  return lines.join('\n').slice(0, MAX_WHATSAPP_URL_TEXT_CHARS);
}

/**
 * Builds a shareable WhatsApp message for an issued or updated Quotation.
 */
export function buildQuotationWhatsAppText(quote = {}, { storeMeta = null, enquiry = null } = {}) {
  const lines = [
    `*ALONA LABEL — QUOTATION ${quote.quote_ref || ''}*`,
    ``,
    `*Quotation Ref:* ${quote.quote_ref || quote.id || 'QT'}`,
    `*Date / Time:* ${formatIstTimestamp(quote.updated_at || quote.created_at)}`,
    `*Status:* ${String(quote.status || 'sent').toUpperCase()}`,
    ...(enquiry?.enquiry_ref ? [`*Enquiry Ref:* ${enquiry.enquiry_ref}`] : []),
    ...(storeMeta ? [`*Store:* ${storeMeta.name}${storeMeta.store_code ? ` (${storeMeta.store_code})` : ''}`] : []),
    ...(storeMeta?.seller ? [`*Seller:* ${storeMeta.seller.display_name}${storeMeta.seller.seller_code ? ` (${storeMeta.seller.seller_code})` : ''}`] : []),
    ``,
    `*QUOTED ITEMS*`,
    ...((Array.isArray(quote.line_items) ? quote.line_items : []).map(
      (li) => `• ${li.name} — Qty ${li.quantity} × ${formatInrAmount(li.unit_price)} = ${formatInrAmount(li.line_total ?? li.quantity * li.unit_price)}`
    )),
    ``,
    `Subtotal: ${formatInrAmount(quote.subtotal)}`,
    ...(Number(quote.discount || 0) > 0 ? [`Discount: -${formatInrAmount(quote.discount)}`] : []),
    `Shipping: ${Number(quote.shipping_charge || 0) === 0 ? 'FREE' : formatInrAmount(quote.shipping_charge)}`,
    `*Total Amount: ${formatInrAmount(quote.total_amount)}*`,
    ...(quote.notes ? [``, `*Notes:* ${quote.notes}`] : []),
  ];
  return lines.join('\n').slice(0, MAX_WHATSAPP_URL_TEXT_CHARS);
}
