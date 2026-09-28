// ============================================
// ADMIN CUSTOMERS - User management
// ============================================
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminCustomers() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const LIMIT = 20;

  const load = (p = 1, q = search) => {
    setLoading(true);
    adminAPI.getUsers({ page: p, limit: LIMIT, search: q })
      .then(res => {
        setUsers(res.data.users || []);
        setTotal(res.data.total || 0);
        setPage(p);
      })
      .catch(() => toast.error('Failed to load customers'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(1, ''); }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    load(1, search);
  };

  const toggleActive = (id) => {
    adminAPI.toggleUser(id)
      .then(res => {
        const updated = res.data.user;
        setUsers(prev => prev.map(u => u._id === id ? { ...u, isActive: updated.isActive } : u));
        toast.success(updated.isActive ? 'User activated' : 'User blocked');
      })
      .catch(() => toast.error('Failed to update user'));
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <AdminLayout>
      <div className="p-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="font-heading text-3xl font-bold">Customers</h1>
            <p className="text-white/40 text-sm mt-1">{total} registered users</p>
          </div>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or phone..."
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm w-64 focus:outline-none focus:border-neon/40"
            />
            <button type="submit" className="btn-neon px-4 py-2 text-sm rounded-xl">Search</button>
          </form>
        </div>

        <div className="glass rounded-2xl border border-white/5 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-white/40 text-xs uppercase tracking-wider">
                <th className="px-6 py-4 text-left">Customer</th>
                <th className="px-6 py-4 text-left">Phone</th>
                <th className="px-6 py-4 text-left">Email</th>
                <th className="px-6 py-4 text-left">Joined</th>
                <th className="px-6 py-4 text-left">Status</th>
                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-white/5">
                    {[...Array(6)].map((_, j) => (
                      <td key={j} className="px-6 py-4">
                        <div className="skeleton h-4 rounded w-24" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-white/30">
                    No customers found
                  </td>
                </tr>
              ) : users.map((user) => (
                <motion.tr
                  key={user._id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={user.avatar || '/images/default-avatar.png'}
                        className="w-8 h-8 rounded-full object-cover"
                        onError={e => { e.target.src = '/images/default-avatar.png'; }}
                      />
                      <span className="font-medium">{user.name || 'No name'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-white/60">{user.phone || '—'}</td>
                  <td className="px-6 py-4 text-white/60">{user.email || '—'}</td>
                  <td className="px-6 py-4 text-white/40 text-xs">
                    {new Date(user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                      user.isActive !== false
                        ? 'bg-green-500/10 text-green-400'
                        : 'bg-red-500/10 text-red-400'
                    }`}>
                      {user.isActive !== false ? 'Active' : 'Blocked'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={() => toggleActive(user._id)}
                      className={`text-xs px-3 py-1 rounded-lg border transition-colors ${
                        user.isActive !== false
                          ? 'border-red-500/20 text-red-400 hover:bg-red-500/10'
                          : 'border-green-500/20 text-green-400 hover:bg-green-500/10'
                      }`}
                    >
                      {user.isActive !== false ? 'Block' : 'Unblock'}
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-6">
            <button
              onClick={() => load(page - 1)}
              disabled={page === 1}
              className="px-4 py-2 text-sm rounded-xl border border-white/10 disabled:opacity-30 hover:bg-white/5"
            >
              Prev
            </button>
            <span className="text-sm text-white/40">Page {page} of {totalPages}</span>
            <button
              onClick={() => load(page + 1)}
              disabled={page === totalPages}
              className="px-4 py-2 text-sm rounded-xl border border-white/10 disabled:opacity-30 hover:bg-white/5"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminCustomers.isAdminPage = true;
