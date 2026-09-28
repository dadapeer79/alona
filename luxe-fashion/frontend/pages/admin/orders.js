import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const updateStatus = async (orderId, newStatus) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId);
        
      if (error) throw error;
      toast.success('Order status updated');
      fetchOrders();
    } catch (error) {
      toast.error('Error updating order');
    }
  };

  const deleteOrder = async (id) => {
    if (confirm('Are you sure you want to delete this order?')) {
      try {
        const { error } = await supabase.from('orders').delete().eq('id', id);
        if (error) throw error;
        toast.success('Order deleted');
        fetchOrders();
      } catch (error) {
        toast.error('Error deleting order');
      }
    }
  };

  return (
    <AdminLayout>
      <div className="p-8">
        <h1 className="text-3xl font-heading font-bold mb-8">Order Management</h1>
        
        {/* List */}
        <div className="glass rounded-xl border border-white/5 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-white/5 border-b border-white/10">
                <th className="p-4 font-semibold text-sm">Order ID</th>
                <th className="p-4 font-semibold text-sm">Customer Info</th>
                <th className="p-4 font-semibold text-sm">Type</th>
                <th className="p-4 font-semibold text-sm">Items / Total</th>
                <th className="p-4 font-semibold text-sm">Date</th>
                <th className="p-4 font-semibold text-sm">Status</th>
                <th className="p-4 font-semibold text-sm text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-white/5 hover:bg-white/2 align-top">
                  <td className="p-4 font-mono text-neon text-xs">{order.id}</td>
                  <td className="p-4 text-sm">
                    <p className="font-bold">{order.customer_name}</p>
                    <p className="text-white/60 text-xs">{order.phone}</p>
                    {order.address && <p className="text-white/40 text-[10px] mt-1 line-clamp-2 max-w-[200px]">{order.address}</p>}
                  </td>
                  <td className="p-4 text-xs">
                    <span className="bg-white/10 px-2 py-1 rounded">{order.order_type || 'Standard'}</span>
                  </td>
                  <td className="p-4 text-sm">
                    <p>{order.items?.length || 0} items</p>
                    <p className="font-bold text-neon mt-1">₹{order.total_amount || '---'}</p>
                  </td>
                  <td className="p-4 text-xs text-white/60">
                    {order.created_at ? new Date(order.created_at).toLocaleString() : 'N/A'}
                  </td>
                  <td className="p-4">
                    <select
                      value={order.status || 'NEW'}
                      onChange={(e) => updateStatus(order.id, e.target.value)}
                      className="bg-black/50 border border-white/10 text-xs p-1 rounded focus:outline-none focus:border-neon"
                    >
                      <option value="NEW">New</option>
                      <option value="CONTACTED">Contacted</option>
                      <option value="CONFIRMED">Confirmed</option>
                      <option value="PROCESSING">Processing</option>
                      <option value="SHIPPED">Shipped</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                  </td>
                  <td className="p-4 text-right">
                    <button onClick={() => deleteOrder(order.id)} className="px-3 py-1 bg-red-500/20 text-red-400 rounded hover:bg-red-500/30 text-xs">Delete</button>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && !loading && (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-white/40">No orders found. Orders placed via WhatsApp will appear here if recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

AdminOrders.isAdminPage = true;
