// ============================================
// POST /api/checkout/prepare-whatsapp
// Stateless WhatsApp-First Guest & Member Checkout Preparation
// Validates items, active verified stores, server prices, optional read-only coupon,
// shipping settings, and resolves public product images & canonical product links.
// Generates an independent collision-resistant order reference (ALN...) and prepares
// the https://wa.me/<CENTRAL_NUMBER>?text=... URL for manual customer submission.
//
// ZERO writes to `public.orders`, `whatsapp_messages`, `whatsapp_conversations`,
// `customer_enquiries`, or `coupons`.
// ============================================
import crypto from 'crypto';
import {
  supabaseAdmin,
  getVerifiedActiveStoresForOrder,
  PUBLIC_PRODUCT_COLUMNS,
} from '../../../lib/supabaseAdmin';
import {
  resolveAlonaRecipientNumber,
  resolveSiteBaseUrl,
  fetchStoreSellerMap,
  buildOrderStoreBreakdown,
} from '../../../lib/whatsappCloud';
import {
  SETTINGS_ROW_ID,
  resolvePublicProductImageUrl,
  prepareWhatsAppLink,
  buildOrderWhatsAppText,
} from '../../../lib/whatsappMessages';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateIndependentOrderRef() {
  const tsPart = Date.now().toString(36).toUpperCase().slice(-5);
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ALN${tsPart}${randPart}`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      items,
      shipping_address,
      payment_method,
      coupon_code,
      customer_note,
      user_name,
      user_email,
      user_phone,
    } = req.body || {};

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your bag must contain at least one item.' });
    }
    if (items.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 line items allowed per checkout request.' });
    }

    if (!shipping_address || typeof shipping_address !== 'object') {
      return res.status(400).json({ error: 'Delivery address is required.' });
    }

    const fullName = String(shipping_address.fullName || user_name || '').trim();
    const rawPhone = String(shipping_address.phone || user_phone || '').trim();
    const phoneDigits = rawPhone.replace(/\D/g, '');
    const emailRaw = String(shipping_address.email || user_email || '').trim().toLowerCase();
    const area = typeof shipping_address.area === 'string' ? shipping_address.area.trim() : '';
    const line1 = typeof shipping_address.line1 === 'string' ? shipping_address.line1.trim() : '';
    const line2 = typeof shipping_address.line2 === 'string' ? shipping_address.line2.trim() : '';
    const city = typeof shipping_address.city === 'string' ? shipping_address.city.trim() : '';
    const state = typeof shipping_address.state === 'string' ? shipping_address.state.trim() : '';
    const pincode = typeof shipping_address.pincode === 'string' ? shipping_address.pincode.trim() : '';
    const country = typeof shipping_address.country === 'string' ? shipping_address.country.trim() : '';

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp or mobile number.' });
    }
    if (emailRaw && !EMAIL_REGEX.test(emailRaw)) {
      return res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
    }
    if (line1.length < 3 || !city || !state || pincode.replace(/\s+/g, '').length < 4) {
      return res.status(400).json({ error: 'Please complete your street address, city, state, and PIN code.' });
    }

    const normalizedPaymentMethod = String(payment_method || '').trim().toLowerCase();
    if (!['upi', 'cod'].includes(normalizedPaymentMethod)) {
      return res.status(400).json({ error: 'Please select a valid payment method (UPI or COD).' });
    }

    const normalizedRequests = [];
    const requestedQtyByProduct = new Map();

    for (const item of items) {
      const pid = typeof (item?.productId ?? item?.product_id ?? item?.id) === 'string'
        ? (item.productId ?? item.product_id ?? item.id).trim()
        : '';

      if (!UUID_REGEX.test(pid)) {
        return res.status(400).json({ error: `Invalid or missing product ID: ${pid || 'empty'}` });
      }

      const rawQty = item?.quantity === undefined ? 1 : Number(item.quantity);
      if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 1000) {
        return res.status(400).json({ error: `Invalid quantity for product: ${pid}` });
      }

      normalizedRequests.push({
        product_id: pid,
        quantity: rawQty,
        size: typeof item?.size === 'string' && item.size.trim() ? item.size.trim().slice(0, 40) : null,
        color: typeof item?.color === 'string' && item.color.trim() ? item.color.trim().slice(0, 60) : null,
      });
      requestedQtyByProduct.set(pid, (requestedQtyByProduct.get(pid) || 0) + rawQty);
    }

    const { storeMap, error: storeErr } = await getVerifiedActiveStoresForOrder();
    if (storeErr) {
      return res.status(503).json({ error: 'Store verification is currently unavailable.' });
    }

    const productIds = [...requestedQtyByProduct.keys()];
    const { data: products, error: prodError } = await supabaseAdmin
      .from('products')
      .select(PUBLIC_PRODUCT_COLUMNS)
      .in('id', productIds);

    if (prodError) {
      return res.status(500).json({ error: 'Failed to verify products.' });
    }

    const productMap = new Map((products || []).map((p) => [p.id, p]));

    for (const reqItem of normalizedRequests) {
      const product = productMap.get(reqItem.product_id);
      if (!product) {
        return res.status(400).json({ error: `Product not found: ${reqItem.product_id}` });
      }
      if (!product.is_active) {
        return res.status(400).json({ error: `Product is no longer available: ${product.name}` });
      }
      if ((product.publication_status ?? 'published') !== 'published') {
        return res.status(400).json({ error: `Product is not published for purchase: ${product.name}` });
      }
      if (!product.store_id || !storeMap.has(product.store_id)) {
        return res.status(400).json({ error: `Product belongs to an unavailable or unverified store: ${product.name}` });
      }
      if (product.stock_status === 'out_of_stock') {
        return res.status(400).json({ error: `Product is currently out of stock: ${product.name}` });
      }

      const totalQtyForProd = requestedQtyByProduct.get(reqItem.product_id);
      const minQty = Number(product.moq || 1);
      if (minQty > 1 && totalQtyForProd < minQty) {
        return res.status(400).json({ error: `Minimum order quantity is ${minQty} for ${product.name}` });
      }

      const availableStock = Number(product.total_stock) > 0
        ? Number(product.total_stock)
        : Number(product.stock || 0);
      if (availableStock > 0 && totalQtyForProd > availableStock) {
        return res.status(400).json({ error: `Insufficient stock for ${product.name} (${availableStock} available)` });
      }
    }

    const candidateStoreIds = [
      ...new Set(
        normalizedRequests
          .map((r) => productMap.get(r.product_id)?.store_id)
          .filter(Boolean)
      ),
    ];
    const storeSellerMap = await fetchStoreSellerMap(candidateStoreIds);

    const enrichedItems = normalizedRequests.map((reqItem) => {
      const product = productMap.get(reqItem.product_id);
      const store = storeMap.get(product.store_id);
      const sellerMeta = storeSellerMap.get(store.id)?.seller || null;
      const basePrice = Number(product.price);
      const salePrice = Number(product.sale_price);
      const unitPrice = (Number.isFinite(salePrice) && salePrice > 0 && salePrice < basePrice)
        ? salePrice
        : basePrice;

      const imgs = Array.isArray(product.images) ? product.images : [];
      const primaryImg = imgs.find((i) => i?.isPrimary) || imgs[0] || null;
      const imageUrl = resolvePublicProductImageUrl(primaryImg);

      return {
        product_id: product.id,
        slug: product.slug || '',
        sku: product.sku || null,
        store_id: store.id,
        store_name: store.name,
        store_code: store.store_code || '',
        store_slug: store.slug || '',
        is_alona_official: Boolean(store.is_alona_official),
        seller_id: sellerMeta?.id || null,
        seller_code: sellerMeta?.seller_code || '',
        seller_name: sellerMeta?.display_name || store.name,
        name: product.name,
        image: imageUrl,
        price: unitPrice,
        quantity: reqItem.quantity,
        size: reqItem.size,
        color: reqItem.color,
        subtotal: Math.round(unitPrice * reqItem.quantity * 100) / 100,
      };
    });

    const subtotal = Math.round(enrichedItems.reduce((sum, i) => sum + i.subtotal, 0) * 100) / 100;
    const distinctStoreIds = [...new Set(enrichedItems.map((i) => i.store_id))];
    const storeBreakdown = buildOrderStoreBreakdown(enrichedItems, storeSellerMap);

    // Optional coupon validation — READ-ONLY (never increments used_count or used_by)
    let discount = 0;
    let validatedCouponCode = null;
    const normalizedCouponCode = typeof coupon_code === 'string' ? coupon_code.trim().toUpperCase() : '';

    if (normalizedCouponCode) {
      const { data: coupon, error: couponErr } = await supabaseAdmin
        .from('coupons')
        .select('id, code, discount_type, discount_value, min_order_amount, max_discount, usage_limit, used_count, valid_from, valid_until, is_active, store_id')
        .eq('code', normalizedCouponCode)
        .maybeSingle();

      if (couponErr || !coupon || !coupon.store_id || !storeMap.has(coupon.store_id)) {
        return res.status(400).json({ error: 'Invalid or unavailable coupon code.' });
      }
      if (!coupon.is_active) {
        return res.status(400).json({ error: 'Coupon is not active.' });
      }
      const now = new Date();
      if (coupon.valid_from && new Date(coupon.valid_from) > now) {
        return res.status(400).json({ error: 'Coupon is not yet valid.' });
      }
      if (coupon.valid_until && new Date(coupon.valid_until) < now) {
        return res.status(400).json({ error: 'Coupon has expired.' });
      }
      if (coupon.usage_limit !== null && Number(coupon.used_count || 0) >= Number(coupon.usage_limit)) {
        return res.status(400).json({ error: 'Coupon usage limit reached.' });
      }
      if (!distinctStoreIds.includes(coupon.store_id)) {
        return res.status(400).json({ error: 'Coupon is not valid for the selected store items.' });
      }

      const eligibleStoreSubtotal = Math.round(
        enrichedItems
          .filter((item) => item.store_id === coupon.store_id)
          .reduce((sum, item) => sum + item.subtotal, 0) * 100
      ) / 100;

      if (eligibleStoreSubtotal < Number(coupon.min_order_amount || 0)) {
        return res.status(400).json({
          error: `Minimum order amount of ₹${coupon.min_order_amount} required for coupon ${coupon.code}.`,
        });
      }

      if (coupon.discount_type === 'percentage') {
        discount = (eligibleStoreSubtotal * Number(coupon.discount_value)) / 100;
        if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
          discount = Math.min(discount, Number(coupon.max_discount));
        }
      } else if (coupon.discount_type === 'fixed') {
        discount = Number(coupon.discount_value);
      }

      discount = Math.round(Math.min(Math.max(discount, 0), eligibleStoreSubtotal) * 100) / 100;
      validatedCouponCode = coupon.code;
    }

    // Resolve shipping rules from `public.settings`
    let shipping_charge = 0;
    try {
      const { data: settingsRow } = await supabaseAdmin
        .from('settings')
        .select('shipping_flat_rate, free_shipping_threshold')
        .eq('id', SETTINGS_ROW_ID)
        .single();

      if (settingsRow) {
        const flatRate = Math.max(Number(settingsRow.shipping_flat_rate || 0), 0);
        const freeThreshold = Number(settingsRow.free_shipping_threshold || 0);
        const discountedSubtotal = Math.max(subtotal - discount, 0);
        shipping_charge = (freeThreshold > 0 && discountedSubtotal >= freeThreshold) ? 0 : flatRate;
      }
    } catch {
      shipping_charge = 0;
    }

    const total_amount = Math.round(Math.max(subtotal - discount + shipping_charge, 0) * 100) / 100;
    const orderRef = generateIndependentOrderRef();
    const safeLat = shipping_address.latitude !== undefined && shipping_address.latitude !== null && Number.isFinite(Number(shipping_address.latitude))
      ? Number(shipping_address.latitude)
      : undefined;
    const safeLon = shipping_address.longitude !== undefined && shipping_address.longitude !== null && Number.isFinite(Number(shipping_address.longitude))
      ? Number(shipping_address.longitude)
      : undefined;

    const normalizedShippingAddress = {
      fullName,
      phone: rawPhone,
      ...(emailRaw ? { email: emailRaw } : {}),
      ...(area ? { area } : {}),
      line1,
      ...(line2 ? { line2 } : {}),
      city,
      state,
      pincode,
      ...(country ? { country } : {}),
      ...(safeLat !== undefined && safeLon !== undefined ? { latitude: safeLat, longitude: safeLon } : {}),
    };

    const noteText = typeof customer_note === 'string' ? customer_note.trim().slice(0, 500) : '';
    const siteBaseUrl = resolveSiteBaseUrl(req);
    const createdAtIso = new Date().toISOString();

    const orderSummaryPayload = {
      order_id: orderRef,
      created_at: createdAtIso,
      payment_method: normalizedPaymentMethod,
      coupon_code: validatedCouponCode,
      customer_note: noteText || null,
      shipping_address: normalizedShippingAddress,
      items: enrichedItems,
      subtotal,
      discount,
      shipping_charge,
      total_amount,
    };

    const messageText = buildOrderWhatsAppText(orderSummaryPayload, storeBreakdown, { siteBaseUrl });
    const { recipient, disabled } = await resolveAlonaRecipientNumber();
    const prepared = prepareWhatsAppLink(recipient, messageText);

    if (disabled) {
      return res.status(503).json({
        error: 'WhatsApp ordering is temporarily disabled in marketplace settings.',
      });
    }
    if (!prepared.whatsappUrl) {
      return res.status(503).json({
        error: 'Central ALONA WhatsApp recipient number is unavailable right now. Please try again shortly.',
      });
    }

    return res.status(200).json({
      success: true,
      mode: 'stateless_whatsapp_checkout',
      orderRef,
      createdAt: createdAtIso,
      paymentMethod: normalizedPaymentMethod,
      subtotal,
      discount,
      shippingCharge: shipping_charge,
      totalAmount: total_amount,
      couponCode: validatedCouponCode,
      items: enrichedItems,
      storeBreakdown,
      whatsapp: {
        state: 'link_prepared',
        mode: 'customer_initiated',
        requiresManualSend: true,
        recipient: prepared.recipient,
        whatsappUrl: prepared.whatsappUrl,
        messageText: prepared.messageText,
      },
    });
  } catch (err) {
    console.error('WhatsApp checkout preparation error:', err);
    return res.status(500).json({ error: err?.message || 'Unable to prepare WhatsApp checkout.' });
  }
}
