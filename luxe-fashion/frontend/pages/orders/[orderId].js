// ============================================
// ORDER DETAILS PAGE
// ============================================
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuthStore } from '../../lib/store';
import { orderAPI } from '../../lib/api';

const statusClass = {
  pending: 'bg-yellow-500/10 text-yellow-400',
  processing: 'bg-blue-500/10 text-blue-400',
  shipped: 'bg-purple-500/10 text-purple-400',
  delivered: 'bg-green-500/10 text-green-400',
  cancelled: 'bg-red-500/10 text-red-400',
};

export default function OrderDetailsPage() {
  const router = useRouter();
  const { orderId } = router.query;
  const { user } = useAuthStore();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      router.replace(`/login?redirect=/orders/${orderId || ''}`);
      return;
    }
    if (!orderId) return;

    setLoading(true);
    orderAPI.getOne(orderId)
      .then((res) => {
        setOrder(res.data.order);
        setError('');
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Unable to load this order');
      })
      .finally(() => setLoading(false));
  }, [user, orderId, router]);

  const timeline = useMemo(() => {
    if (!order?.statusHistory) return [];
    return [...order.statusHistory].sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt));
  }, [order]);

  if (!user) return null;

  return (
    <div className="pt-24 min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold">Order Details</h1>
            <p className="text-white/40 text-sm mt-1">Track progress and status updates from admin.</p>
          </div>
          <Link href="/orders" className="text-neon text-sm hover:underline">← Back to My Orders</Link>
        </div>

        {loading ? (
          <div className="glass rounded-2xl p-10 text-center text-white/60">Loading order...</div>
        ) : error ? (
          <div className="glass rounded-2xl p-10 text-center">
            <p className="text-red-400">{error}</p>
          </div>
        ) : order ? (
          <div className="space-y-6">
            <div className="glass rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-neon font-semibold">{order.orderId}</p>
                  <p className="text-xs text-white/40 mt-1">Placed: {new Date(order.createdAt).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <span className={`text-xs px-3 py-1 rounded-full capitalize ${statusClass[order.orderStatus] || 'bg-white/10 text-white/70'}`}>
                    {order.orderStatus}
                  </span>
                  <p className="text-lg font-bold mt-3">Rs.{order.totalAmount?.toLocaleString()}</p>
                  <p className="text-xs text-white/40 capitalize">{order.paymentMethod} • {order.paymentStatus}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 mt-6 text-sm">
                <div className="bg-white/5 rounded-xl p-4">
                  <p className="text-white/40 text-xs mb-2">Shipping Address</p>
                  <p>{order.shippingAddress?.fullName}</p>
                  <p className="text-white/70 mt-1">{order.shippingAddress?.line1}</p>
                  {order.shippingAddress?.line2 ? <p className="text-white/70">{order.shippingAddress?.line2}</p> : null}
                  <p className="text-white/70">{order.shippingAddress?.city}, {order.shippingAddress?.state} - {order.shippingAddress?.pincode}</p>
                  <p className="text-white/70 mt-1">Phone: {order.shippingAddress?.phone}</p>
                </div>

                <div className="bg-white/5 rounded-xl p-4">
                  <p className="text-white/40 text-xs mb-2">Payment Summary</p>
                  <p>Subtotal: Rs.{order.subtotal?.toLocaleString()}</p>
                  <p>Shipping: Rs.{order.shippingCharge?.toLocaleString()}</p>
                  <p>Discount: Rs.{order.discount?.toLocaleString()}</p>
                  <p className="font-semibold mt-2">Total: Rs.{order.totalAmount?.toLocaleString()}</p>
                  {order.paymentMethod === 'cod' && order.advancePaidAmount > 0 ? (
                    <>
                      <p className="mt-2">Advance paid: Rs.{order.advancePaidAmount?.toLocaleString()}</p>
                      <p>Due on delivery: Rs.{order.codDueAmount?.toLocaleString()}</p>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="glass rounded-2xl p-6">
              <h2 className="font-semibold mb-4">Items</h2>
              <div className="space-y-3">
                {(order.items || []).map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex justify-between gap-3 text-sm border-b border-white/5 pb-3 last:border-0 last:pb-0">
                    <div>
                      <p>{item.name}</p>
                      <p className="text-white/40 text-xs mt-1">Qty {item.quantity} {item.size ? `• Size ${item.size}` : ''}</p>
                    </div>
                    <p className="font-medium">Rs.{(item.price * item.quantity).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass rounded-2xl p-6">
              <h2 className="font-semibold mb-4">Status Timeline</h2>
              {timeline.length === 0 ? (
                <p className="text-white/50 text-sm">No timeline updates yet.</p>
              ) : (
                <div className="space-y-4">
                  {timeline.map((entry, idx) => (
                    <div key={`${entry.status}-${entry.updatedAt}-${idx}`} className="flex gap-3">
                      <div className="w-2 h-2 rounded-full mt-2 bg-neon flex-shrink-0" />
                      <div>
                        <p className="text-sm capitalize font-medium">{entry.status}</p>
                        <p className="text-xs text-white/60 mt-1">{entry.note || 'Status updated'}</p>
                        <p className="text-xs text-white/35 mt-1">{new Date(entry.updatedAt).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
