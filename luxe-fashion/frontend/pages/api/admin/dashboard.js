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
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const user = await getUser(req);
  if (!(await isAdmin(user))) return res.status(403).json({ error: 'Admin access required' });

  try {
    // Run all count queries in parallel
    const [
      { count: totalOrders },
      { count: pendingOrders },
      { data: revenueData },
      { count: activeProducts },
      { count: totalCustomers },
      { count: newsletterSubscribers },
      { data: recentOrders },
      { data: recentNewsletterSubs },
    ] = await Promise.all([
      supabaseAdmin.from('orders').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('orders').select('*', { count: 'exact', head: true }).eq('order_status', 'pending'),
      supabaseAdmin.from('orders').select('total_amount').eq('payment_status', 'paid'),
      supabaseAdmin.from('products').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabaseAdmin.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'customer'),
      supabaseAdmin.from('newsletter_subscribers').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabaseAdmin
        .from('orders')
        .select('id, order_id, user_name, user_email, total_amount, order_status, payment_status, created_at')
        .order('created_at', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('newsletter_subscribers')
        .select('id, email, subscribed_at')
        .eq('is_active', true)
        .order('subscribed_at', { ascending: false })
        .limit(8),
    ]);

    // Total revenue
    const totalRevenue = (revenueData || []).reduce((sum, o) => sum + (o.total_amount || 0), 0);

    // Monthly revenue (last 6 months) — computed from paid orders
    const { data: monthlyOrdersRaw } = await supabaseAdmin
      .from('orders')
      .select('total_amount, created_at')
      .eq('payment_status', 'paid')
      .gte('created_at', new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000).toISOString());

    const monthlyMap = {};
    (monthlyOrdersRaw || []).forEach(order => {
      const d = new Date(order.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap[key] = (monthlyMap[key] || 0) + (order.total_amount || 0);
    });

    const monthlyRevenue = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, revenue]) => ({ month, revenue: Math.round(revenue * 100) / 100 }));

    return res.status(200).json({
      success: true,
      stats: {
        totalOrders: totalOrders || 0,
        pendingOrders: pendingOrders || 0,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        activeProducts: activeProducts || 0,
        totalCustomers: totalCustomers || 0,
        newsletterSubscribers: newsletterSubscribers || 0,
      },
      recentOrders: recentOrders || [],
      recentNewsletterSubs: recentNewsletterSubs || [],
      monthlyRevenue,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
