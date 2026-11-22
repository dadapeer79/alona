import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

export default function AdminReviews() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role !== 'admin') { router.push('/admin/login'); return; }
    fetchReviews();
  }, [user]);

  const fetchReviews = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('reviews')
      .select('*, product:products(name)')
      .order('created_at', { ascending: false });
      
    if (error && error.code !== '42P01') {
      toast.error('Failed to load reviews');
    } else {
      setReviews(data || []);
    }
    setLoading(false);
  };

  const handleToggleApproval = async (id, currentStatus) => {
    try {
      const { error } = await supabase
        .from('reviews')
        .update({ is_approved: !currentStatus })
        .eq('id', id);
        
      if (error) throw error;
      toast.success(currentStatus ? 'Review hidden' : 'Review approved');
      fetchReviews();
    } catch (err) {
      toast.error('Failed to update review status');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this review?')) return;
    try {
      const { error } = await supabase
        .from('reviews')
        .delete()
        .eq('id', id);
        
      if (error) throw error;
      toast.success('Review deleted');
      fetchReviews();
    } catch (err) {
      toast.error('Failed to delete review');
    }
  };

  return (
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-7xl mx-auto w-full">
        <h1 className="text-2xl md:text-3xl font-heading font-bold tracking-widest uppercase text-white mb-8">Customer Reviews</h1>

        {loading ? (
          <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="glass border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-white/10 text-white/40 text-xs uppercase tracking-wider bg-white/5">
                  <tr>
                    <th className="text-left px-6 py-4">Customer</th>
                    <th className="text-left px-6 py-4">Product</th>
                    <th className="text-left px-6 py-4">Rating</th>
                    <th className="text-left px-6 py-4">Review</th>
                    <th className="text-left px-6 py-4">Status</th>
                    <th className="text-right px-6 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {reviews.map(review => (
                    <tr key={review.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-white">{review.user_name}</p>
                        <p className="text-[10px] text-white/40">{new Date(review.created_at).toLocaleDateString()}</p>
                      </td>
                      <td className="px-6 py-4 text-white/60">{review.product?.name || 'Unknown Product'}</td>
                      <td className="px-6 py-4 text-neon font-bold">{review.rating} / 5</td>
                      <td className="px-6 py-4 max-w-xs">
                        <p className="font-bold text-white text-xs">{review.title}</p>
                        <p className="text-white/60 text-xs truncate">{review.comment}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${review.is_approved ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'}`}>
                          {review.is_approved ? 'Approved' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button 
                          onClick={() => handleToggleApproval(review.id, review.is_approved)} 
                          className="px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          {review.is_approved ? 'Hide' : 'Approve'}
                        </button>
                        <button 
                          onClick={() => handleDelete(review.id)} 
                          className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {reviews.length === 0 && <p className="text-center py-12 text-white/30">No reviews yet.</p>}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminReviews.isAdminPage = true;
