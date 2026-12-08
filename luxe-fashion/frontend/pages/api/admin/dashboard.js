import { supabaseAdmin, requireAdmin } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const auth = await requireAdmin(req, res);
  if (!auth) return;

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

    const nowIso = new Date().toISOString();
    const [
      pendingAppsRes,
      activeStoresRes,
      totalStoresRes,
      openEnquiriesRes,
      openQuotesRes,
      activePromosRes,
    ] = await Promise.all([
      supabaseAdmin.from('seller_applications').select('*', { count: 'exact', head: true }).in('status', ['pending_verification', 'info_required']),
      supabaseAdmin.from('stores').select('*', { count: 'exact', head: true }).eq('status', 'active'),
      supabaseAdmin.from('stores').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('customer_enquiries').select('*', { count: 'exact', head: true }).in('status', ['new', 'in_review']),
      supabaseAdmin.from('quotations').select('*', { count: 'exact', head: true }).in('status', ['draft', 'sent', 'accepted']),
      supabaseAdmin.from('featured_promotions').select('*', { count: 'exact', head: true }).eq('is_active', true).gt('ends_at', nowIso),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalOrders: totalOrders || 0,
        pendingOrders: pendingOrders || 0,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        activeProducts: activeProducts || 0,
        totalCustomers: totalCustomers || 0,
        newsletterSubscribers: newsletterSubscribers || 0,
        pendingApplications: pendingAppsRes.count || 0,
        activeStores: activeStoresRes.count || 0,
        totalStores: totalStoresRes.count || 0,
        openEnquiries: openEnquiriesRes.count || 0,
        openQuotations: openQuotesRes.count || 0,
        activePromotions: activePromosRes.count || 0,
      },
      recentOrders: recentOrders || [],
      recentNewsletterSubs: recentNewsletterSubs || [],
      monthlyRevenue,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
