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
  
  // Portfolio state
  const [posts, setPosts] = useState([]);
  const [postForm, setPostForm] = useState({ title: '', description: '', price: '', category: '', is_published: true });
  const [editingPostId, setEditingPostId] = useState(null);
  const [postImageFile, setPostImageFile] = useState(null);

  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState(null);

  useEffect(() => {
    if (user?.role !== 'admin') { router.push('/admin/login'); return; }
    fetchAll();
  }, [user]);

  const fetchAll = async () => {
    setLoading(true);
    const [prodRes, priceRes, postsRes] = await Promise.all([
      supabase.from('customization_products').select('*').order('created_at', { ascending: false }),
      supabase.from('customization_pricing').select('*').order('min_quantity'),
      supabase.from('customization_posts').select('*').order('created_at', { ascending: false }),
    ]);
    if (prodRes.error) toast.error('Failed to load customization products');
    else setProducts(prodRes.data || []);
    if (priceRes.error) toast.error('Failed to load pricing');
    else setPricing(priceRes.data || []);
    if (postsRes.error && postsRes.error.code !== '42P01') toast.error('Failed to load posts');
    else setPosts(postsRes.data || []);
    setLoading(false);
  };

  const handleImageUpload = async (file) => {
    if (!file) return null;
    const ext = file.name.split('.').pop();
    const filename = `customization/${Date.now()}.${ext}`;
    const { data, error } = await supabase.storage.from('media').upload(filename, file, { upsert: true });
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
        const url = await handleImageUpload(imageFile);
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

  const handleSavePost = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let image_url = postForm.image_url;
      if (postImageFile) {
        const url = await handleImageUpload(postImageFile);
        if (url) image_url = url;
      }
      const payload = { 
        title: postForm.title,
        description: postForm.description,
        price: postForm.price ? parseFloat(postForm.price) : null,
        category: postForm.category,
        is_published: postForm.is_published,
        image_url
      };
      if (editingPostId) {
        const { error } = await supabase.from('customization_posts').update(payload).eq('id', editingPostId);
        if (error) throw error;
        toast.success('Post updated!');
      } else {
        const { error } = await supabase.from('customization_posts').insert(payload);
        if (error) throw error;
        toast.success('Post created!');
      }
      setPostForm({ title: '', description: '', price: '', category: '', is_published: true });
      setEditingPostId(null);
      setPostImageFile(null);
      fetchAll();
    } catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  const handleDeletePost = async (id) => {
    if (!confirm('Delete this post?')) return;
    const { error } = await supabase.from('customization_posts').delete().eq('id', id);
    if (error) toast.error('Delete failed');
    else { toast.success('Deleted'); fetchAll(); }
  };

  return (
    <div>
      <h1 className="text-3xl font-heading font-bold tracking-widest uppercase text-white mb-8">Customization</h1>

      <div className="flex gap-2 mb-8 border-b border-white/10 pb-4">
        <button onClick={() => setActiveTab('portfolio')} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === 'portfolio' ? 'gradient-neon text-black' : 'glass text-white/60 hover:text-white'}`}>Portfolio / CMS</button>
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
      {activeTab === 'portfolio' && (
        <>
          <form onSubmit={handleSavePost} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-4">
            <h2 className="text-xl font-bold">{editingPostId ? 'Edit Post' : 'Add Portfolio Post'}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Title *</label>
                <input required value={postForm.title} onChange={e => setPostForm(f => ({...f, title: e.target.value}))} className="input-alona mt-1" placeholder="Custom Oversized Tee" />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Price (₹)</label>
                <input type="number" value={postForm.price} onChange={e => setPostForm(f => ({...f, price: e.target.value}))} className="input-alona mt-1" placeholder="799" />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-white/50 uppercase tracking-wider">Description</label>
                <textarea value={postForm.description} onChange={e => setPostForm(f => ({...f, description: e.target.value}))} rows={2} className="input-alona mt-1 resize-none" placeholder="Description of the work..." />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Category</label>
                <input value={postForm.category} onChange={e => setPostForm(f => ({...f, category: e.target.value}))} className="input-alona mt-1" placeholder="e.g. Embroidery, Screen Print" />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Image *</label>
                <input type={editingPostId && postForm.image_url ? 'file' : 'file'} required={!editingPostId || !postForm.image_url} accept="image/*" onChange={e => setPostImageFile(e.target.files[0])} className="block mt-2 text-sm text-white/60" />
                {postForm.image_url && <img src={postForm.image_url} alt="" className="h-10 mt-2 rounded object-cover" />}
              </div>
            </div>
            
            <label className="flex items-center gap-2 text-sm cursor-pointer mt-4">
              <input type="checkbox" checked={postForm.is_published} onChange={e => setPostForm(f => ({...f, is_published: e.target.checked}))} className="accent-neon w-4 h-4" />
              Published / Visible on website
            </label>
            <button type="submit" disabled={saving} className="mt-4 px-8 py-3 gradient-neon text-black font-bold rounded-xl disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Portfolio Post'}
            </button>
          </form>

          {loading ? <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div> : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {posts.map(post => (
                <div key={post.id} className="glass border border-white/10 rounded-xl overflow-hidden flex flex-col">
                  {post.image_url ? (
                    <img src={post.image_url} alt={post.title} className="w-full h-48 object-cover bg-white/5" />
                  ) : (
                    <div className="w-full h-48 bg-white/5 flex items-center justify-center">No Image</div>
                  )}
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-lg leading-tight">{post.title}</h3>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${post.is_published ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white/50'}`}>
                        {post.is_published ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    {post.price && <p className="text-neon font-bold mb-2">₹{post.price}</p>}
                    <p className="text-xs text-white/50 mb-4 flex-1 line-clamp-3">{post.description}</p>
                    <div className="flex gap-2 pt-4 border-t border-white/10">
                      <button onClick={() => { setPostForm(post); setEditingPostId(post.id); window.scrollTo(0, 0); }} className="flex-1 py-2 bg-blue-500/20 text-blue-400 rounded-lg text-xs font-semibold hover:bg-blue-500/30">Edit</button>
                      <button onClick={() => handleDeletePost(post.id)} className="flex-1 py-2 bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold hover:bg-red-500/30">Delete</button>
                    </div>
                  </div>
                </div>
              ))}
              {posts.length === 0 && <div className="col-span-full text-center py-12 text-white/40 glass rounded-xl border border-white/5">No portfolio posts yet. Add one above.</div>}
            </div>
          )}
        </>
      )}

    </div>
  );
}

AdminCustomization.adminLayout = true;
