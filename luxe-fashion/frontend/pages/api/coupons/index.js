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

async function isAdmin(user) {
  if (!user) return false;
  const { data } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
  return data?.role === 'admin';
}

export default async function handler(req, res) {
  const user = await getUser(req);
  if (!(await isAdmin(user))) return res.status(403).json({ error: 'Admin access required' });

  if (req.method === 'GET') {
    const { data: coupons, error } = await supabaseAdmin
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, coupons: coupons || [] });
  }

  if (req.method === 'POST') {
    const {
      code, description, discount_type, discount_value, min_order_amount,
      max_discount, usage_limit, per_user_limit, valid_from, valid_until, is_active,
    } = req.body;

    if (!code || !discount_type || discount_value === undefined) {
      return res.status(400).json({ error: 'code, discount_type, and discount_value are required' });
    }

    const { data: coupon, error } = await supabaseAdmin
      .from('coupons')
      .insert({
        code: code.toUpperCase().trim(),
        description: description || '',
        discount_type,
        discount_value,
        min_order_amount: min_order_amount || 0,
        max_discount: max_discount || null,
        usage_limit: usage_limit || null,
        per_user_limit: per_user_limit || null,
        valid_from: valid_from || new Date().toISOString(),
        valid_until: valid_until || null,
        is_active: is_active !== undefined ? is_active : true,
        used_count: 0,
        used_by: [],
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return res.status(400).json({ error: 'Coupon code already exists' });
      return res.status(500).json({ error: error.message });
    }
    return res.status(201).json({ success: true, coupon });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
