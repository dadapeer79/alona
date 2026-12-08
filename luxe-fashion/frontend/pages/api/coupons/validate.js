import { supabaseAdmin, getActiveStores } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = req.headers.authorization || '';
  const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  let user = null;
  if (token) {
    const { data } = await supabaseAdmin.auth.getUser(token);
    user = data?.user || null;
  }

  const { code, orderAmount, store_id, storeId, storeIds, storeSubtotals } = req.body || {};
  const numericAmount = Number(orderAmount);
  if (!code || typeof code !== 'string' || !code.trim() || !Number.isFinite(numericAmount) || numericAmount < 0) {
    return res.status(400).json({ error: 'Valid code and non-negative orderAmount are required' });
  }
  const requestedStoreId = typeof (store_id ?? storeId) === 'string' ? (store_id ?? storeId).trim() : '';
  const requestedStoreIds = Array.isArray(storeIds)
    ? storeIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
    : [];

  // Enforce public visibility parity: fail closed on active stores lookup
  const { storeMap, error: storeErr } = await getActiveStores();
  if (storeErr || storeMap.size === 0) {
    return res.status(404).json({ error: 'Coupon not found' });
  }

  // Find coupon (case-insensitive)
  const { data: coupon, error } = await supabaseAdmin
    .from('coupons')
    .select('id, code, description, discount_type, discount_value, min_order_amount, max_discount, usage_limit, used_count, per_user_limit, valid_from, valid_until, is_active, used_by, store_id')
    .eq('code', code.toUpperCase().trim())
    .single();

  // Hide unassigned coupons and coupons tied to inactive/suspended stores
  if (error || !coupon || !coupon.store_id || !storeMap.has(coupon.store_id)) {
    return res.status(404).json({ error: 'Coupon not found' });
  }

  if (requestedStoreId && coupon.store_id !== requestedStoreId) {
    return res.status(400).json({ error: 'Coupon is not valid for the selected store.' });
  }
  if (!requestedStoreId && requestedStoreIds.length > 0 && !requestedStoreIds.includes(coupon.store_id)) {
    return res.status(400).json({ error: 'Coupon is not valid for any store in your bag.' });
  }

  // Scope minimum order & discount to the coupon's store subtotal when storeSubtotals map is supplied
  const storeSpecificRaw =
    storeSubtotals && typeof storeSubtotals === 'object' ? Number(storeSubtotals[coupon.store_id]) : NaN;
  const eligibleAmount =
    Number.isFinite(storeSpecificRaw) && storeSpecificRaw >= 0 ? storeSpecificRaw : numericAmount;

  const now = new Date();

  if (!coupon.is_active) {
    return res.status(400).json({ error: 'Coupon is not active' });
  }

  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return res.status(400).json({ error: 'Coupon is not yet valid' });
  }

  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return res.status(400).json({ error: 'Coupon has expired' });
  }

  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return res.status(400).json({ error: 'Coupon usage limit reached' });
  }

  if (eligibleAmount < (coupon.min_order_amount || 0)) {
    return res.status(400).json({
      error: `Minimum order amount of ₹${coupon.min_order_amount} required for that store`,
    });
  }

  // Per-user limit check (if authenticated)
  if (coupon.per_user_limit !== null && user) {
    const usedBy = Array.isArray(coupon.used_by) ? coupon.used_by : [];
    const userUseCount = usedBy.filter(id => id === user.id).length;
    if (userUseCount >= coupon.per_user_limit) {
      return res.status(400).json({ error: 'You have already used this coupon the maximum number of times' });
    }
  }

  // Calculate discount
  let discount = 0;
  if (coupon.discount_type === 'percentage') {
    discount = (eligibleAmount * coupon.discount_value) / 100;
    if (coupon.max_discount !== null) {
      discount = Math.min(discount, coupon.max_discount);
    }
  } else if (coupon.discount_type === 'fixed') {
    discount = coupon.discount_value;
  }

  discount = Math.min(discount, eligibleAmount);
  discount = Math.round(discount * 100) / 100;

  return res.status(200).json({
    success: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      description: coupon.description,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      max_discount: coupon.max_discount,
      store_id: coupon.store_id,
    },
    discount,
  });
}
