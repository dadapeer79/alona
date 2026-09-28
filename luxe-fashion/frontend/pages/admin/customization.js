import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

export default function AdminCustomization() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [pricing, setPricing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('products');
  const [form, setForm] = useState({ name: '', description: '', is_active: true, images: [], available_sizes: [] });
  const [pricingForm, setPricingForm] = useState({ min_quantity: '', max_quantity: '', price_per_unit: '', is_active: true });
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState(null);

  useEffect(() => {
    if (user?.role !== 'admin') { router.push('/admin/login'); return; }
    fetchAll();
  }, [user]);

  const fetchAll = async () => {
    setLoading(true);
    const [prodRes, priceRes] = await Promise.all([
      supabase.from('customization_products').select('*').order('created_at', { ascending: false }),
      supabase.from('customization_pricing').select('*').order('min_quantity'),
    ]);
    if (prodRes.error) toast.error('Failed to load customization products');
    else setProducts(prodRes.data || []);
    if (priceRes.error) toast.error('Failed to load pricing');
    else setPricing(priceRes.data || []);
    setLoading(false);
  };

  const handleImageUpload = async () => {
    if (!imageFile) return null;
    const ext = imageFile.name.split('.').pop();
    const filename = `customization/${Date.now()}.${ext}`;
    const { data, error } = await supabase.storage.from('media').upload(filename, imageFile, { upsert: true });
    if (error) { toast.error('Image upload failed'); return null; }
    const { data: urlData } = supabase.storage.from('media').getPublicUrl(data.path);
    return urlData.publicUrl;
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let images = form.images || [];
      if (imageFile) {
        const url = await handleImageUpload();
        if (url) images = [...images, url];
      }
      const payload = { ...form, images };
      if (editingId) {
        const { error } = await supabase.from('customization_products').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Product updated!');
      } else {
        const { error } = await supabase.from('customization_products').insert(payload);
        if (error) throw error;
        toast.success('Product created!');
      }
      setForm({ name: '', description: '', is_active: true, images: [], available_sizes: [] });
      setEditingId(null);
      setImageFile(null);
      fetchAll();
    } catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        min_quantity: parseInt(pricingForm.min_quantity),
        max_quantity: pricingForm.max_quantity ? parseInt(pricingForm.max_quantity) : null,
        price_per_unit: parseFloat(pricingForm.price_per_unit),
        is_active: pricingForm.is_active,
      };
      const { error } = await supabase.from('customization_pricing').insert(payload);
      if (error) throw error;
      toast.success('Pricing slab added!');
      setPricingForm({ min_quantity: '', max_quantity: '', price_per_unit: '', is_active: true });
      fetchAll();
    } catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  const handleDeleteProduct = async (id) => {
    if (!confirm('Delete this product?')) return;
    const { error } = await supabase.from('customization_products').delete().eq('id', id);
    if (error) toast.error('Delete failed');
    else { toast.success('Deleted'); fetchAll(); }
  };

  const handleDeletePricing = async (id) => {
    if (!confirm('Delete this pricing slab?')) return;
    const { error } = await supabase.from('customization_pricing').delete().eq('id', id);
    if (error) toast.error('Delete failed');
    else { toast.success('Deleted'); fetchAll(); }
  };

  return (
    <div>
      <h1 className="text-3xl font-heading font-bold tracking-widest uppercase text-white mb-8">Customization</h1>

      <div className="flex gap-2 mb-8">
        <button onClick={() => setActiveTab('products')} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === 'products' ? 'gradient-neon text-black' : 'glass text-white/60 hover:text-white'}`}>T-Shirt Products</button>
        <button onClick={() => setActiveTab('pricing')} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === 'pricing' ? 'gradient-neon text-black' : 'glass text-white/60 hover:text-white'}`}>Bulk Pricing Slabs</button>
      </div>

      {activeTab === 'products' && (
        <>
          <form onSubmit={handleSaveProduct} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-4">
            <h2 className="text-xl font-bold">{editingId ? 'Edit Product' : 'Add Customization Product'}</h2>
            <input required value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} className="input-alona" placeholder="Plain White T-Shirt *" />
            <textarea value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))} rows={2} className="input-alona resize-none" placeholder="Description" />
            <div>
              <label className="text-xs text-white/50 uppercase tracking-wider">Product Image</label>
              <input type="file" accept="image/*" onChange={e => setImageFile(e.target.files[0])} className="block mt-2 text-sm text-white/60" />
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({...f, is_active: e.target.checked}))} className="accent-neon w-4 h-4" />
              Active / Visible on website
            </label>
            <button type="submit" disabled={saving} className="px-8 py-3 gradient-neon text-black font-bold rounded-xl disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Product'}
            </button>
          </form>

          {loading ? <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div> : (
            <div className="space-y-3">
              {products.map(p => (
                <div key={p.id} className="glass border border-white/10 rounded-xl p-4 flex items-center gap-4">
                  {p.images?.[0] && <img src={p.images[0]} alt="" className="w-14 h-14 object-cover rounded-lg" />}
                  <div className="flex-1">
                    <p className="font-bold">{p.name}</p>
                    <p className="text-xs text-white/40">{p.description}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setForm(p); setEditingId(p.id); }} className="px-3 py-1.5 bg-blue-500/20 text-blue-400 rounded-lg text-xs">Edit</button>
                    <button onClick={() => handleDeleteProduct(p.id)} className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg text-xs">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'pricing' && (
        <>
          <form onSubmit={handleSavePricing} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-4">
            <h2 className="text-xl font-bold">Add Pricing Slab</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Min Quantity *</label>
                <input type="number" required value={pricingForm.min_quantity} onChange={e => setPricingForm(f => ({...f, min_quantity: e.target.value}))} className="input-alona mt-1" placeholder="1" />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Max Quantity (blank = unlimited)</label>
                <input type="number" value={pricingForm.max_quantity} onChange={e => setPricingForm(f => ({...f, max_quantity: e.target.value}))} className="input-alona mt-1" placeholder="9" />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Price per piece (₹) *</label>
                <input type="number" required value={pricingForm.price_per_unit} onChange={e => setPricingForm(f => ({...f, price_per_unit: e.target.value}))} className="input-alona mt-1" placeholder="900" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="px-8 py-3 gradient-neon text-black font-bold rounded-xl disabled:opacity-50">
              {saving ? 'Saving...' : 'Add Pricing Slab'}
            </button>
          </form>

          {loading ? <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div> : (
            <div className="glass border border-white/10 rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="border-b border-white/10 text-white/40 text-xs uppercase tracking-wider">
                  <tr><th className="text-left px-6 py-3">Min Qty</th><th className="text-left px-6 py-3">Max Qty</th><th className="text-left px-6 py-3">Price/pc</th><th className="text-right px-6 py-3">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {pricing.map(row => (
                    <tr key={row.id} className="hover:bg-white/5">
                      <td className="px-6 py-4 font-bold">{row.min_quantity}</td>
                      <td className="px-6 py-4 text-white/60">{row.max_quantity || '∞'}</td>
                      <td className="px-6 py-4 text-neon font-bold">₹{row.price_per_unit}</td>
                      <td className="px-6 py-4 text-right"><button onClick={() => handleDeletePricing(row.id)} className="px-3 py-1 bg-red-500/20 text-red-400 rounded-lg text-xs">Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pricing.length === 0 && <p className="text-center py-8 text-white/30">No pricing slabs yet.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

AdminCustomization.adminLayout = true;
