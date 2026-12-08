// ============================================
// ADMIN COUPONS - Coupon management
// ============================================
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreSelectField, { useAdminStores } from '../../components/admin/StoreSelectField';
import { couponAPI } from '../../lib/api';
import toast from 'react-hot-toast';

const EMPTY_FORM = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  minOrderAmount: '',
  maxDiscount: '',
  usageLimit: '',
  perUserLimit: 1,
  validFrom: '',
  validUntil: '',
  store_id: '',
  isActive: true,
};

export default function AdminCoupons() {
  const { stores, storeMap } = useAdminStores();
  const router = useRouter();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    couponAPI.getAll()
      .then(res => setCoupons(res.data.coupons || []))
      .catch(() => toast.error('Failed to load coupons'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { 
    load();
    // Auto-open form if ?new=true is in URL
    if (router.query.new === 'true') {
      setShowForm(true);
    }
  }, [router.query]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.code || !form.discountValue || !form.validFrom || !form.validUntil || !form.store_id) {
      toast.error('Fill in all required fields including Store Assignment');
      return;
    }
    setSaving(true);
    try {
      await couponAPI.create({
        code: form.code.toUpperCase(),
        description: form.description,
        discount_type: form.discountType,
        discount_value: Number(form.discountValue),
        min_order_amount: Number(form.minOrderAmount) || 0,
        max_discount: form.maxDiscount ? Number(form.maxDiscount) : undefined,
        usage_limit: form.usageLimit ? Number(form.usageLimit) : undefined,
        per_user_limit: Number(form.perUserLimit) || 1,
        valid_from: form.validFrom,
        valid_until: form.validUntil,
        is_active: form.isActive,
        store_id: form.store_id,
      });
      toast.success('Coupon created!');
      setForm(EMPTY_FORM);
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create coupon');
    } finally {
      setSaving(false);
    }
  };

  const deleteCoupon = async (id, code) => {
    if (!confirm(`Delete coupon "${code}"?`)) return;
    try {
      await couponAPI.delete(id);
      setCoupons(prev => prev.filter(c => (c.id || c._id) !== id));
      toast.success('Coupon deleted');
    } catch {
      toast.error('Failed to delete');
    }
  };

  const formatDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const isExpired = (d) => new Date(d) < new Date();

  return (
    <AdminLayout>
      <div className="p-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="font-heading text-3xl font-bold">Coupons</h1>
            <p className="text-white/40 text-sm mt-1">{coupons.length} discount codes</p>
          </div>
          <button onClick={() => setShowForm(v => !v)} className="btn-neon px-5 py-2.5 text-sm rounded-xl">
            {showForm ? 'Cancel' : '+ New Coupon'}
          </button>
        </div>

        {/* Create Form */}
        <AnimatePresence>
          {showForm && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="glass rounded-2xl border border-neon/20 p-6 mb-8"
            >
              <h2 className="font-heading text-lg font-bold mb-6">Create Coupon</h2>
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-1">
                  <label className="block text-xs text-white/40 mb-1">Code *</label>
                  <input name="code" value={form.code} onChange={handleChange} placeholder="ALONA10"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40 uppercase" />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs text-white/40 mb-1">Description</label>
                  <input name="description" value={form.description} onChange={handleChange} placeholder="10% off sitewide"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>

                <div>
                  <label className="block text-xs text-white/40 mb-1">Discount Type *</label>
                  <select name="discountType" value={form.discountType} onChange={handleChange}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40">
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-white/40 mb-1">
                    {form.discountType === 'percentage' ? 'Discount %' : 'Discount ₹'} *
                  </label>
                  <input type="number" name="discountValue" value={form.discountValue} onChange={handleChange} placeholder="10"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>
                <div>
                  <label className="block text-xs text-white/40 mb-1">Min Order (₹)</label>
                  <input type="number" name="minOrderAmount" value={form.minOrderAmount} onChange={handleChange} placeholder="0"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>

                {form.discountType === 'percentage' && (
                  <div>
                    <label className="block text-xs text-white/40 mb-1">Max Discount Cap (₹)</label>
                    <input type="number" name="maxDiscount" value={form.maxDiscount} onChange={handleChange} placeholder="500"
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                  </div>
                )}
                <div>
                  <label className="block text-xs text-white/40 mb-1">Total Usage Limit</label>
                  <input type="number" name="usageLimit" value={form.usageLimit} onChange={handleChange} placeholder="Unlimited"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>
                <div>
                  <label className="block text-xs text-white/40 mb-1">Per User Limit</label>
                  <input type="number" name="perUserLimit" value={form.perUserLimit} onChange={handleChange}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>

                <div>
                  <label className="block text-xs text-white/40 mb-1">Valid From *</label>
                  <input type="date" name="validFrom" value={form.validFrom} onChange={handleChange}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>
                <div>
                  <label className="block text-xs text-white/40 mb-1">Valid Until *</label>
                  <input type="date" name="validUntil" value={form.validUntil} onChange={handleChange}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-neon/40" />
                </div>
                <StoreSelectField
                  label="Store Assignment *"
                  stores={stores}
                  value={form.store_id}
                  onChange={(storeId) => setForm((prev) => ({ ...prev, store_id: storeId }))}
                />

                <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" name="isActive" checked={form.isActive} onChange={handleChange}
                      className="w-4 h-4 accent-neon" />
                    Active immediately
                  </label>
                  <button type="submit" disabled={saving}
                    className="btn-neon px-6 py-2.5 text-sm rounded-xl disabled:opacity-50">
                    {saving ? 'Creating...' : 'Create Coupon'}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Coupons Table */}
        <div className="glass rounded-2xl border border-white/5 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-white/40 text-xs uppercase tracking-wider">
                <th className="px-6 py-4 text-left">Code</th>
                <th className="px-6 py-4 text-left">Discount</th>
                <th className="px-6 py-4 text-left">Min Order</th>
                <th className="px-6 py-4 text-left">Usage</th>
                <th className="px-6 py-4 text-left">Valid Until</th>
                <th className="px-6 py-4 text-left">Status</th>
                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(4)].map((_, i) => (
                  <tr key={i} className="border-b border-white/5">
                    {[...Array(7)].map((_, j) => (
                      <td key={j} className="px-6 py-4">
                        <div className="skeleton h-4 rounded w-20" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-white/30">
                    No coupons yet. Create one above.
                  </td>
                </tr>
              ) : coupons.map(coupon => {
                const cid = coupon.id || coupon._id;
                const dType = coupon.discount_type || coupon.discountType;
                const dVal = coupon.discount_value ?? coupon.discountValue;
                const minAmt = coupon.min_order_amount ?? coupon.minOrderAmount ?? 0;
                const maxDisc = coupon.max_discount ?? coupon.maxDiscount;
                const usedCnt = coupon.used_count ?? coupon.usedCount ?? 0;
                const uLimit = coupon.usage_limit ?? coupon.usageLimit;
                const vUntil = coupon.valid_until || coupon.validUntil;
                const activeFlag = coupon.is_active ?? coupon.isActive;
                const expired = vUntil ? isExpired(vUntil) : false;
                return (
                  <motion.tr
                    key={cid}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div>
                        <span className="font-mono font-bold text-neon">{coupon.code}</span>
                        <p className="text-[11px] text-white/45 mt-0.5">
                          {coupon.store_id && storeMap[coupon.store_id] ? storeMap[coupon.store_id].name : 'Unassigned'}
                        </p>
                        {coupon.description && (
                          <p className="text-xs text-white/30 mt-0.5">{coupon.description}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {dType === 'percentage'
                        ? `${dVal}%`
                        : `₹${dVal}`}
                      {maxDisc && <span className="text-white/30 text-xs"> (max ₹{maxDisc})</span>}
                    </td>
                    <td className="px-6 py-4 text-white/60">
                      {minAmt > 0 ? `₹${minAmt}` : '—'}
                    </td>
                    <td className="px-6 py-4 text-white/60">
                      {usedCnt}{uLimit ? `/${uLimit}` : ''}
                    </td>
                    <td className="px-6 py-4 text-white/60 text-xs">{vUntil ? formatDate(vUntil) : '—'}</td>
                    <td className="px-6 py-4">
                      {!activeFlag ? (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-white/5 text-white/30">Inactive</span>
                      ) : expired ? (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-red-500/10 text-red-400">Expired</span>
                      ) : (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-green-500/10 text-green-400">Active</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => deleteCoupon(cid, coupon.code)}
                        className="text-xs px-3 py-1 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        Delete
                      </button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

AdminCoupons.isAdminPage = true;
