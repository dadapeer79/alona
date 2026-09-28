// ============================================
// ADMIN NEWSLETTER - Newsletter subscriber management
// ============================================
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminNewsletter() {
  const [subscribers, setSubscribers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadSubscribers = () => {
    setLoading(true);
    adminAPI.getNewsletter()
      .then(res => {
        setSubscribers(res.data.subscribers || []);
      })
      .catch(() => toast.error('Failed to load subscribers'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadSubscribers(); }, []);

  const handleExportCSV = () => {
    if (subscribers.length === 0) {
      toast.error('No subscribers to export');
      return;
    }
    const csv = [
      ['Email', 'Subscribed Date'],
      ...subscribers.map(s => [
        s.email,
        new Date(s.subscribedAt || s.createdAt).toLocaleString('en-IN'),
      ]),
    ]
      .map(row => row.map(cell => `"${cell}"`).join(','))
      .join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newsletter-subscribers-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(`Exported ${subscribers.length} subscribers`);
  };

  const filteredSubscribers = subscribers.filter(s =>
    s.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AdminLayout>
      <div className="p-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="font-heading text-3xl font-bold">Newsletter</h1>
              <p className="text-white/40 text-sm mt-1">{subscribers.length} subscribers</p>
            </div>
            <button
              onClick={handleExportCSV}
              className="btn-neon px-5 py-2.5 text-sm rounded-xl"
              disabled={subscribers.length === 0}
            >
              📥 Export CSV
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search emails..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/30 focus:outline-none focus:border-neon/50"
            />
          </div>
        </div>

        {/* Subscribers Table */}
        <div className="glass rounded-2xl border border-white/5 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-white/40">Loading...</div>
          ) : filteredSubscribers.length === 0 ? (
            <div className="p-8 text-center text-white/40">
              {search ? 'No subscribers match your search' : 'No newsletter subscribers yet'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/5 bg-white/2">
                    <th className="text-left px-6 py-4 text-xs text-white/40 font-medium tracking-wider">Email</th>
                    <th className="text-left px-6 py-4 text-xs text-white/40 font-medium tracking-wider">Subscribed</th>
                    <th className="text-right px-6 py-4 text-xs text-white/40 font-medium tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSubscribers.map((subscriber) => (
                    <motion.tr
                      key={subscriber._id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="border-b border-white/5 hover:bg-white/2 transition-colors"
                    >
                      <td className="px-6 py-4 text-sm">{subscriber.email}</td>
                      <td className="px-6 py-4 text-sm text-white/60">
                        {new Date(subscriber.subscribedAt || subscriber.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <a
                          href={`mailto:${subscriber.email}`}
                          className="text-neon text-sm hover:underline"
                        >
                          Email
                        </a>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Stats */}
        {subscribers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-8">
            <div className="glass rounded-2xl p-6 border border-white/5">
              <div className="text-white/40 text-sm mb-2">Total Subscribers</div>
              <div className="text-4xl font-bold text-neon">{subscribers.length}</div>
            </div>
            <div className="glass rounded-2xl p-6 border border-white/5">
              <div className="text-white/40 text-sm mb-2">This Month</div>
              <div className="text-4xl font-bold text-neon">
                {subscribers.filter(s => {
                  const date = new Date(s.subscribedAt || s.createdAt);
                  const now = new Date();
                  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                }).length}
              </div>
            </div>
            <div className="glass rounded-2xl p-6 border border-white/5">
              <div className="text-white/40 text-sm mb-2">Growth Rate</div>
              <div className="text-4xl font-bold text-neon">100%</div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminNewsletter.isAdminPage = true;
