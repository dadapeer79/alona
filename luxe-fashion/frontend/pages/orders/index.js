// ============================================
// MY ORDERS PAGE
// ============================================
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { useAuthStore } from '../../lib/store';
import { orderAPI } from '../../lib/api';

const statusClass = {
  pending: 'bg-yellow-500/10 text-yellow-400',
  processing: 'bg-blue-500/10 text-blue-400',
  shipped: 'bg-purple-500/10 text-purple-400',
  delivered: 'bg-green-500/10 text-green-400',
  cancelled: 'bg-red-500/10 text-red-400',
};

export default function MyOrdersPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.replace('/login?redirect=/orders');
      return;
    }

    orderAPI.getMyOrders()
      .then((res) => setOrders(res.data.orders || []))
      .finally(() => setLoading(false));
  }, [user, router]);

  const summary = useMemo(() => ({
    total: orders.length,
    active: orders.filter((o) => ['pending', 'processing', 'shipped'].includes(o.orderStatus)).length,
    delivered: orders.filter((o) => o.orderStatus === 'delivered').length,
  }), [orders]);

  if (!user) return null;

  return (
    <div className="pt-24 min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold">My Orders</h1>
            <p className="text-white/40 text-sm mt-1">All your orders with latest status updates from admin.</p>
          </div>
          <Link href="/shop" className="text-neon text-sm hover:underline">Continue Shopping</Link>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-8">
          <div className="glass rounded-xl p-4">
            <p className="text-xs text-white/40">Total Orders</p>
            <p className="text-2xl font-bold text-neon mt-1">{summary.total}</p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-xs text-white/40">Active</p>
            <p className="text-2xl font-bold text-neon mt-1">{summary.active}</p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-xs text-white/40">Delivered</p>
            <p className="text-2xl font-bold text-neon mt-1">{summary.delivered}</p>
          </div>
        </div>

        {loading ? (
          <div className="glass rounded-2xl p-10 text-center text-white/60">Loading your orders...</div>
        ) : orders.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center">
            <p className="text-white/50">No orders found yet.</p>
            <Link href="/shop" className="mt-3 inline-block text-neon hover:underline">Start shopping</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <motion.div
                key={order._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-neon font-semibold">{order.orderId}</p>
                    <p className="text-xs text-white/40 mt-1">Placed on {new Date(order.createdAt).toLocaleString()}</p>
                    <p className="text-xs text-white/50 mt-1">Items: {order.items?.length || 0}</p>
                  </div>

                  <div className="text-right">
                    <span className={`text-xs px-3 py-1 rounded-full capitalize ${statusClass[order.orderStatus] || 'bg-white/10 text-white/70'}`}>
                      {order.orderStatus}
                    </span>
                    <p className="text-lg font-bold mt-3">Rs.{order.totalAmount?.toLocaleString()}</p>
                    <p className="text-xs text-white/40 capitalize">{order.paymentMethod} • {order.paymentStatus}</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-4">
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {(order.items || []).slice(0, 3).map((item, idx) => (
                      <span key={`${item.name}-${idx}`} className="text-xs px-2.5 py-1 rounded-md bg-white/5 whitespace-nowrap">
                        {item.name} × {item.quantity}
                      </span>
                    ))}
                    {(order.items || []).length > 3 && (
                      <span className="text-xs px-2.5 py-1 rounded-md bg-white/5 whitespace-nowrap text-white/50">
                        +{order.items.length - 3} more
                      </span>
                    )}
                  </div>

                  <Link href={`/orders/${order.orderId}`} className="text-sm text-neon hover:underline whitespace-nowrap">
                    View Details →
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
