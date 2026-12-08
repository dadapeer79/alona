// ============================================
// USER PROFILE PAGE
// ============================================
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { NextSeo } from 'next-seo';
import { useAuthStore } from '../lib/store';
import { userAPI } from '../lib/api';
import toast from 'react-hot-toast';

export default function ProfilePage() {
  const router = useRouter();
  const { user, setUser } = useAuthStore();
  const [tab, setTab] = useState('profile');
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', gender: '', dateOfBirth: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) { router.replace('/login?redirect=/profile'); return; }
    setForm({ name: user.name || '', email: user.email || '', gender: user.gender || '', dateOfBirth: user.dateOfBirth || '' });
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await userAPI.updateProfile(form);
      setUser(data.user);
      toast.success('Profile updated!');
      setEditMode(false);
    } catch {
      toast.error('Failed to update profile');
    }
    setSaving(false);
  };

  if (!user) return null;

  return (
    <>
      <NextSeo title="My Profile - ALONA" />

      <div className="pt-24 min-h-screen">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
          {/* Profile Header */}
          <div className="flex items-center gap-6 mb-10 glass rounded-2xl p-6">
            {/* Avatar */}
            <div className="relative">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-neon/30">
                <Image
                  src={user.avatar || '/images/default-avatar.png'}
                  alt={user.name}
                  width={80}
                  height={80}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="flex-1">
              <h1 className="font-heading text-2xl font-bold">{user.name}</h1>
              <p className="text-white/40 text-sm">{user.email || user.phone}</p>
              <div className="flex items-center gap-3 mt-2">
                <span className="text-xs glass rounded-full px-3 py-1 text-white/50 capitalize">{user.loginMethod} login</span>
                {user.role === 'admin' && (
                  <Link href="/admin" className="text-xs bg-neon/10 border border-neon/20 rounded-full px-3 py-1 text-neon">Admin</Link>
                )}
              </div>
            </div>

            <div className="hidden sm:grid grid-cols-2 gap-6 text-center">
              <div>
                <p className="text-lg font-bold text-neon capitalize">{user.role || 'member'}</p>
                <p className="text-xs text-white/40">Account</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-neon">{user.wishlist?.length || 0}</p>
                <p className="text-xs text-white/40">Wishlist</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-8 overflow-x-auto pb-2">
            {['profile', 'wishlist', 'addresses'].map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-5 py-2.5 rounded-full text-sm font-medium capitalize whitespace-nowrap transition-all ${
                  tab === t ? 'gradient-neon text-black' : 'glass text-white/50 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Profile Tab */}
          {tab === 'profile' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-semibold text-lg">Personal Information</h2>
                <button
                  onClick={() => setEditMode(e => !e)}
                  className="text-neon text-sm hover:underline"
                >
                  {editMode ? 'Cancel' : 'Edit'}
                </button>
              </div>

              {editMode ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Full Name</label>
                      <input value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} className="input-alona" required />
                    </div>
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Email</label>
                      <input type="email" value={form.email} onChange={e => setForm(f => ({...f, email: e.target.value}))} className="input-alona" />
                    </div>
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Gender</label>
                      <select value={form.gender} onChange={e => setForm(f => ({...f, gender: e.target.value}))} className="input-alona cursor-pointer">
                        <option value="" style={{background:'#1a1a1a'}}>Select</option>
                        <option value="Male" style={{background:'#1a1a1a'}}>Male</option>
                        <option value="Female" style={{background:'#1a1a1a'}}>Female</option>
                        <option value="Other" style={{background:'#1a1a1a'}}>Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Date of Birth</label>
                      <input type="date" value={form.dateOfBirth ? form.dateOfBirth.split('T')[0] : ''} onChange={e => setForm(f => ({...f, dateOfBirth: e.target.value}))} className="input-alona" />
                    </div>
                  </div>
                  <button type="submit" disabled={saving} className="px-8 py-3 gradient-neon rounded-xl text-black font-bold disabled:opacity-50 transition-all">
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </form>
              ) : (
                <div className="grid grid-cols-2 gap-y-5 text-sm">
                  {[
                    { label: 'Name', value: user.name },
                    { label: 'Email', value: user.email || '—' },
                    { label: 'Phone', value: user.phone || '—' },
                    { label: 'Gender', value: user.gender || '—' },
                    { label: 'Member Since', value: new Date(user.createdAt || user.lastLogin).toLocaleDateString() },
                    { label: 'Login Method', value: user.loginMethod || '—' },
                  ].map(item => (
                    <div key={item.label}>
                      <p className="text-white/40 text-xs mb-1">{item.label}</p>
                      <p className="font-medium capitalize">{item.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Wishlist Tab */}
          {tab === 'wishlist' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {!user.wishlist || user.wishlist.length === 0 ? (
                <div className="text-center py-16">
                  <span className="text-6xl">❤️</span>
                  <p className="text-white/40 mt-4">Your wishlist is empty</p>
                  <Link href="/shop" className="mt-4 inline-block text-neon hover:underline">Browse Products →</Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {user.wishlist.map(product => {
                    const wishImg = typeof product.images?.[0] === 'string'
                      ? product.images[0]
                      : (product.images?.[0]?.url || product.images?.[0]?.publicUrl || null);
                    const pid = product.id || product._id;
                    return (
                      <Link key={pid} href={`/product/${product.slug || pid}`}
                        className="glass rounded-xl overflow-hidden hover:border-white/20 border border-white/5 transition-all hover:-translate-y-1">
                        <div className="relative aspect-square">
                          {wishImg ? (
                            <Image src={wishImg} alt={product.name} fill className="object-cover" sizes="200px" />
                          ) : <div className="w-full h-full bg-white/5" />}
                        </div>
                        <div className="p-3">
                          <p className="text-sm font-medium line-clamp-1">{product.name}</p>
                          <p className="text-neon font-semibold text-sm mt-1">₹{(product.sale_price ?? product.salePrice ?? product.price)?.toLocaleString()}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* Addresses Tab */}
          {tab === 'addresses' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="text-center py-16">
                <span className="text-6xl">📍</span>
                <p className="text-white/40 mt-4">Manage your saved addresses</p>
                <p className="text-white/25 text-sm">Addresses can be added during checkout</p>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </>
  );
}
