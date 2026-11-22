import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  return user;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const user = await getUser(req);

  const { code, orderAmount } = req.body;
  if (!code || orderAmount === undefined) {
    return res.status(400).json({ error: 'code and orderAmount are required' });
  }

  // Find coupon (case-insensitive)
  const { data: coupon, error } = await supabaseAdmin
    .from('coupons')
    .select('*')
    .eq('code', code.toUpperCase().trim())
    .single();

  if (error || !coupon) {
    return res.status(404).json({ error: 'Coupon not found' });
  }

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

  if (orderAmount < (coupon.min_order_amount || 0)) {
    return res.status(400).json({
      error: `Minimum order amount of ₹${coupon.min_order_amount} required`,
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
    discount = (orderAmount * coupon.discount_value) / 100;
    if (coupon.max_discount !== null) {
      discount = Math.min(discount, coupon.max_discount);
    }
  } else if (coupon.discount_type === 'fixed') {
    discount = coupon.discount_value;
  }

  discount = Math.min(discount, orderAmount);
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
    },
    discount,
  });
}
