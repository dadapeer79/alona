import { useEffect, useState } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminAPI } from '../../lib/api';
import toast from 'react-hot-toast';

function VerificationBadge({ active, label }) {
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${active ? 'bg-green-500/10 text-green-400' : 'bg-white/5 text-white/35'}`}>
      {label}
    </span>
  );
}

export default function AdminVerifiedUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async (query = '') => {
    setLoading(true);
    try {
      const res = await adminAPI.getVerifiedUsers({ search: query || undefined });
      setUsers(res.data.users || []);
    } catch {
      toast.error('Failed to load verified users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('');
  }, []);

  return (
    <AdminLayout>
      <div className="p-8">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <h1 className="font-heading text-3xl font-bold">Verified Users</h1>
            <p className="text-white/40 text-sm mt-1">Users verified through Google or phone OTP</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load(search);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email or phone..."
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm w-72 focus:outline-none focus:border-neon/40"
            />
            <button type="submit" className="btn-neon px-4 py-2 text-sm rounded-xl">Search</button>
          </form>
        </div>

        <div className="glass rounded-2xl border border-white/5 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-white/40 text-xs uppercase tracking-wider">
                <th className="px-6 py-4 text-left">User</th>
                <th className="px-6 py-4 text-left">Login</th>
                <th className="px-6 py-4 text-left">Email</th>
                <th className="px-6 py-4 text-left">Phone</th>
                <th className="px-6 py-4 text-left">Verification</th>
                <th className="px-6 py-4 text-left">Last Login</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(6)].map((_, index) => (
                  <tr key={index} className="border-b border-white/5">
                    {[...Array(6)].map((__, cellIndex) => (
                      <td key={cellIndex} className="px-6 py-4"><div className="skeleton h-4 rounded w-24" /></td>
                    ))}
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-white/30">No verified users found</td>
                </tr>
              ) : users.map((user) => (
                <tr key={user._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={user.avatar || '/images/default-avatar.png'}
                        alt={user.name || 'User'}
                        className="w-9 h-9 rounded-full object-cover"
                      />
                      <div>
                        <div className="font-medium text-white">{user.name || 'No name'}</div>
                        <div className="text-xs text-white/35">Joined {new Date(user.createdAt).toLocaleDateString('en-IN')}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-white/70 capitalize">{user.loginMethod || 'unknown'}</td>
                  <td className="px-6 py-4 text-white/70">{user.email || '—'}</td>
                  <td className="px-6 py-4 text-white/70">{user.phone || '—'}</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-2">
                      <VerificationBadge active={Boolean(user.emailVerified)} label="Email" />
                      <VerificationBadge active={Boolean(user.phoneVerified)} label="Phone" />
                      <VerificationBadge active={Boolean(user.googleVerified)} label="Google" />
                    </div>
                  </td>
                  <td className="px-6 py-4 text-white/50 text-xs">{user.lastLogin ? new Date(user.lastLogin).toLocaleString('en-IN') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

AdminVerifiedUsers.isAdminPage = true;