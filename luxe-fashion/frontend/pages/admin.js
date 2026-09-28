import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../lib/store';

function StatCard({ icon, label, value, color = 'white' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6 border border-white/5 hover:border-white/10 transition-all"
    >
      <div className="text-3xl mb-3">{icon}</div>
      <p className="text-3xl font-bold mb-1">{value ?? '—'}</p>
      <p className="text-white/40 text-sm">{label}</p>
    </motion.div>
  );
}

function OrderStatusBadge({ status }) {
  const s = status?.toUpperCase() || 'NEW';
  let styles = 'bg-white/10 text-white/60';
  if (s === 'NEW') styles = 'bg-yellow-500/10 text-yellow-400';
  if (s === 'CONFIRMED' || s === 'PROCESSING') styles = 'bg-blue-500/10 text-blue-400';
  if (s === 'SHIPPED') styles = 'bg-purple-500/10 text-purple-400';
  if (s === 'COMPLETED') styles = 'bg-green-500/10 text-green-400';
  if (s === 'CANCELLED') styles = 'bg-red-500/10 text-red-400';
  return <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${styles}`}>{s}</span>;
}

export default function AdminDashboard() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      router.push('/admin/login');
      return;
    }
    loadDashboard();
  }, [user]);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [productsRes, customRes, wholesaleRes, ordersRes] = await Promise.all([
        supabase.from('products').select('id, is_active', { count: 'exact' }),
        supabase.from('customization_products').select('id', { count: 'exact' }),
        supabase.from('wholesale_products').select('id', { count: 'exact' }),
        supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(5),
      ]);

      const products = productsRes.data || [];
      setStats({
        totalProducts: productsRes.count || 0,
        activeProducts: products.filter(p => p.is_active).length,
        customizationProducts: customRes.count || 0,
        wholesaleProducts: wholesaleRes.count || 0,
        recentOrders: ordersRes.data || [],
        pendingOrders: (ordersRes.data || []).filter(o => o.status === 'NEW').length,
      });
    } catch (err) {
      console.error('Dashboard load error:', err);
    } finally {
      setLoading(false);
    }
  };

  const sidebarLinks = [
    { href: '/admin', label: 'Dashboard', icon: '📊' },
    { href: '/admin/products', label: 'ALONA Products', icon: '🛍️' },
    { href: '/admin/customization', label: 'Customization', icon: '👕' },
    { href: '/admin/wholesale', label: 'Wholesale / Multi-Brand', icon: '📦' },
    { href: '/admin/orders', label: 'Orders', icon: '📋' },
    { href: '/admin/banners', label: 'Hero Banners', icon: '🖼️' },
    { href: '/admin/content', label: 'Website Content', icon: '📝' },
    { href: '/admin/media', label: 'Media', icon: '📁' },
    { href: '/admin/settings', label: 'Settings', icon: '⚙️' },
    { href: '/admin/profile', label: 'Admin Profile', icon: '👤' },
  ];

  return (
    <div className="min-h-screen bg-[#050505] flex">
      {/* Sidebar */}
      <div className="w-64 bg-black border-r border-white/10 flex flex-col fixed inset-y-0 left-0 z-40">
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 gradient-neon rounded-xl flex items-center justify-center text-black font-bold">A</div>
            <div>
              <p className="font-heading font-bold tracking-widest text-sm">ALONA</p>
              <p className="text-white/30 text-xs">Admin Panel</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {sidebarLinks.map(link => (
            <Link key={link.href} href={link.href}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/60 hover:text-white hover:bg-white/5 transition-all">
              <span className="text-base">{link.icon}</span>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="px-4 py-2">
            <p className="text-xs text-white/30">Signed in as</p>
            <p className="text-sm text-white/70 truncate">{user?.email}</p>
          </div>
          <Link href="/" className="flex items-center gap-2 px-4 py-2 text-sm text-white/40 hover:text-white">
            <span>🌐</span> View Site
          </Link>
          <button onClick={logout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl transition-all">
            <span>🚪</span> Logout
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 ml-64 p-8">
        <div className="mb-8">
          <h1 className="font-heading text-3xl font-bold tracking-widest uppercase">Dashboard</h1>
          <p className="text-white/40 text-sm mt-1">Welcome back! Here's a live overview of ALONA LABEL.</p>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {[...Array(6)].map((_, i) => <div key={i} className="skeleton rounded-2xl h-36" />)}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              <StatCard icon="🛍️" label="Total Products" value={stats?.totalProducts} />
              <StatCard icon="👁️" label="Active Products" value={stats?.activeProducts} />
              <StatCard icon="👕" label="Customization Templates" value={stats?.customizationProducts} />
              <StatCard icon="📦" label="Wholesale Products" value={stats?.wholesaleProducts} />
              <StatCard icon="⏳" label="New Orders" value={stats?.pendingOrders} />
            </div>

            <div className="glass rounded-2xl border border-white/5">
              <div className="flex items-center justify-between p-6 border-b border-white/5">
                <h3 className="font-semibold">Recent Orders</h3>
                <Link href="/admin/orders" className="text-neon text-sm hover:underline">View All →</Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/5">
                      {['Customer', 'Type', 'Amount', 'Status', 'Date'].map(h => (
                        <th key={h} className="text-left px-6 py-3 text-xs text-white/40 font-medium tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stats?.recentOrders?.map(order => (
                      <tr key={order.id} className="border-b border-white/5 hover:bg-white/2 transition-colors">
                        <td className="px-6 py-4">{order.customer_name || '—'}</td>
                        <td className="px-6 py-4 capitalize">{order.order_type || '—'}</td>
                        <td className="px-6 py-4 font-semibold">₹{order.total_amount?.toLocaleString() || '—'}</td>
                        <td className="px-6 py-4"><OrderStatusBadge status={order.status} /></td>
                        <td className="px-6 py-4 text-white/40">{new Date(order.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(!stats?.recentOrders?.length) && (
                  <div className="text-center py-10 text-white/30">No orders yet. They will appear here once customers order via WhatsApp.</div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

AdminDashboard.noLayout = true;