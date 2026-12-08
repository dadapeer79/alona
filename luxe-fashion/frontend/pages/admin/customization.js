import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreSelectField, { useAdminStores } from '../../components/admin/StoreSelectField';
import ProductImagesField from '../../components/admin/ProductImagesField';
import { supabase } from '../../lib/supabase';
import { dedupeAndSanitizeImageUrls, uploadAdminMediaFile, uploadProductImagesBatch } from '../../lib/mediaUpload';
import { useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'portfolio', label: '🎨 Portfolio / CMS' },
  { id: 'products', label: '👕 T-Shirt Products' },
  { id: 'pricing', label: '🏷️ Bulk Pricing Slabs' },
];

export default function AdminCustomization() {
  const { user } = useAuthStore();
  const { stores, storeMap } = useAdminStores();
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [pricing, setPricing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('portfolio');
  const [form, setForm] = useState({ name: '', description: '', is_active: true, images: [], available_sizes: [], store_id: '' });
  const [pricingForm, setPricingForm] = useState({ min_quantity: '', max_quantity: '', price_per_unit: '', is_active: true, store_id: '' });
  const [editingId, setEditingId] = useState(null);
  const [editingPricingId, setEditingPricingId] = useState(null);
  
  // Portfolio state
  const [posts, setPosts] = useState([]);
  const [postForm, setPostForm] = useState({ title: '', description: '', price: '', category: '', is_published: true, store_id: '' });
  const [editingPostId, setEditingPostId] = useState(null);
  const [postImageFile, setPostImageFile] = useState(null);

  const [saving, setSaving] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadErrors, setUploadErrors] = useState([]);

  useEffect(() => {
    if (user?.role !== 'admin') {
      router.push('/admin/login');
      return;
    }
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
    try {
      const { publicUrl } = await uploadAdminMediaFile(file, 'customization');
      return publicUrl;
    } catch (err) {
      toast.error(err.message || 'Image upload failed');
      return null;
    }
  };

  const uploadPendingProductImages = async () => {
    const existing = dedupeAndSanitizeImageUrls(form.images || []);
    if (!imageFiles.length) return { urls: existing, hadErrors: false };
    setUploading(true);
    setUploadErrors([]);
    const { uploadedUrls, errors } = await uploadProductImagesBatch(imageFiles, {
      folder: 'customization',
      onProgress: (prog) => setUploadProgress(prog),
    });
    const merged = dedupeAndSanitizeImageUrls([...existing, ...uploadedUrls]);
    setForm((f) => ({ ...f, images: merged }));
    setImageFiles(errors.map((err) => err.file).filter(Boolean));
    setUploadErrors(errors);
    setUploadProgress(null);
    setUploading(false);
    if (uploadedUrls.length > 0) {
      toast.success(`Uploaded ${uploadedUrls.length} image${uploadedUrls.length === 1 ? '' : 's'}`);
    }
    if (errors.length > 0) {
      toast.error(`${errors.length} image upload(s) failed`);
    }
    return { urls: merged, hadErrors: errors.length > 0 };
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!editingId && !form.store_id) {
      toast.error('Please select a store for this customization product');
      return;
    }
    setSaving(true);
    try {
      const { urls: images, hadErrors } = await uploadPendingProductImages();
      if (hadErrors) {
        setSaving(false);
        return;
      }
      const payload = {
        name: form.name,
        description: form.description,
        is_active: form.is_active,
        images,
        available_sizes: form.available_sizes || [],
        ...(form.store_id ? { store_id: form.store_id } : {}),
      };
      if (editingId) {
        const { error } = await supabase.from('customization_products').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Product updated!');
      } else {
        const { error } = await supabase.from('customization_products').insert(payload);
        if (error) throw error;
        toast.success('Product created!');
      }
      setForm({ name: '', description: '', is_active: true, images: [], available_sizes: [], store_id: '' });
      setEditingId(null);
      setImageFiles([]);
      setUploadErrors([]);
      setUploadProgress(null);
      fetchAll();
    } catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    if (!editingPricingId && !pricingForm.store_id) {
      toast.error('Please select a store for this pricing slab');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        min_quantity: parseInt(pricingForm.min_quantity),
        max_quantity: pricingForm.max_quantity ? parseInt(pricingForm.max_quantity) : null,
        price_per_unit: parseFloat(pricingForm.price_per_unit),
        is_active: pricingForm.is_active,
        ...(pricingForm.store_id ? { store_id: pricingForm.store_id } : {}),
      };
      if (editingPricingId) {
        const { error } = await supabase.from('customization_pricing').update(payload).eq('id', editingPricingId);
        if (error) throw error;
        toast.success('Pricing slab updated!');
      } else {
        const { error } = await supabase.from('customization_pricing').insert(payload);
        if (error) throw error;
        toast.success('Pricing slab added!');
      }
      setPricingForm({ min_quantity: '', max_quantity: '', price_per_unit: '', is_active: true, store_id: '' });
      setEditingPricingId(null);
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
    if (!editingPostId && !postForm.store_id) {
      toast.error('Please select a store for this showcase post');
      return;
    }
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
        image_url,
        ...(postForm.store_id ? { store_id: postForm.store_id } : {}),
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
      setPostForm({ title: '', description: '', price: '', category: '', is_published: true, store_id: '' });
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
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-7xl mx-auto w-full">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-heading font-bold tracking-widest uppercase text-white">Customization CMS</h1>
          <p className="text-white/40 text-xs md:text-sm mt-1">Manage portfolio showcases, custom base products, and bulk pricing slabs</p>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-8 border-b border-white/10 pb-0 overflow-x-auto no-scrollbar">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-2.5 text-sm font-medium rounded-t-xl border-b-2 transition-all whitespace-nowrap -mb-px ${
                activeTab === tab.id
                  ? 'border-neon text-neon bg-neon/5'
                  : 'border-transparent text-white/40 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ======================================================== */}
        {/* TAB 1: PORTFOLIO / CMS                                   */}
        {/* ======================================================== */}
        {activeTab === 'portfolio' && (
          <div className="space-y-8">
            <form onSubmit={handleSavePost} className="glass border border-white/10 rounded-2xl p-6 md:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-neon"></span>
                  {editingPostId ? 'Edit Portfolio Showcase' : 'Add New Portfolio Showcase'}
                </h2>
                {editingPostId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPostId(null);
                      setPostForm({ title: '', description: '', price: '', category: '', is_published: true });
                      setPostImageFile(null);
                    }}
                    className="text-xs text-white/40 hover:text-white transition-colors"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Showcase Title *</label>
                  <input
                    required
                    value={postForm.title}
                    onChange={e => setPostForm(f => ({ ...f, title: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. Custom Chenille Oversized Tee"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Estimated Price (₹)</label>
                  <input
                    type="number"
                    value={postForm.price}
                    onChange={e => setPostForm(f => ({ ...f, price: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. 899"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Craft / Technique</label>
                  <input
                    value={postForm.category}
                    onChange={e => setPostForm(f => ({ ...f, category: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. High-Density Puff Print, Chenille Patch"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Showcase Image *</label>
                  <input
                    type="file"
                    required={!editingPostId || !postForm.image_url}
                    accept="image/*"
                    onChange={e => setPostImageFile(e.target.files[0])}
                    className="block w-full text-sm text-white/60 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20 file:cursor-pointer cursor-pointer"
                  />
                  {postForm.image_url && (
                    <div className="mt-2 flex items-center gap-2">
                      <img src={postForm.image_url} alt="" className="h-12 w-12 rounded-lg object-cover border border-white/10" />
                      <span className="text-[11px] text-white/40 truncate max-w-xs">Current image attached</span>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <StoreSelectField
                    label="Store Assignment *"
                    stores={stores}
                    value={postForm.store_id}
                    onChange={(storeId) => setPostForm((f) => ({ ...f, store_id: storeId }))}
                    isEditing={Boolean(editingPostId)}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Project Description</label>
                  <textarea
                    value={postForm.description}
                    onChange={e => setPostForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    className="input-alona w-full resize-none"
                    placeholder="Describe the fabric, design details, print technique, client specs..."
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-white/5">
                <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={postForm.is_published}
                    onChange={e => setPostForm(f => ({ ...f, is_published: e.target.checked }))}
                    className="accent-neon w-4 h-4 rounded cursor-pointer"
                  />
                  <span className="text-white/70">Published & Visible on Website</span>
                </label>

                <div className="flex items-center gap-3">
                  {editingPostId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPostId(null);
                        setPostForm({ title: '', description: '', price: '', category: '', is_published: true });
                        setPostImageFile(null);
                      }}
                      className="px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white text-sm transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm transition-all hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]"
                  >
                    {saving ? 'Saving...' : editingPostId ? 'Update Showcase' : 'Save Showcase'}
                  </button>
                </div>
              </div>
            </form>

            {/* Showcase Grid */}
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Existing Showcase Posts ({posts.length})</h3>
              {loading ? (
                <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {posts.map(post => (
                    <div key={post.id} className="glass border border-white/10 rounded-2xl overflow-hidden flex flex-col hover:border-white/20 transition-all">
                      <div className="w-full h-48 bg-white/5 relative overflow-hidden">
                        {post.image_url ? (
                          <img src={post.image_url} alt={post.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30 text-xs">No Image</div>
                        )}
                        <span className={`absolute top-3 right-3 text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full backdrop-blur-md ${
                          post.is_published ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-white/10 text-white/50 border border-white/10'
                        }`}>
                          {post.is_published ? 'Published' : 'Hidden'}
                        </span>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          {post.category && (
                            <span className="text-[10px] font-mono text-neon uppercase tracking-widest block mb-1">
                              {post.category}
                            </span>
                          )}
                          <p className="text-[11px] mb-1">
                            {post.store_id && storeMap[post.store_id] ? (
                              <span className="text-white/50">Store: {storeMap[post.store_id].name}</span>
                            ) : (
                              <span className="text-amber-400">Unassigned (hidden on site)</span>
                            )}
                          </p>
                          <h4 className="font-bold text-white text-base leading-snug line-clamp-1 mb-1">{post.title}</h4>
                          {post.price && <p className="text-neon font-bold text-sm mb-2">₹{post.price}</p>}
                          <p className="text-xs text-white/50 line-clamp-2 leading-relaxed mb-4">{post.description || 'No description provided.'}</p>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-white/5">
                          <button
                            onClick={() => {
                              setPostForm({ ...post, store_id: post.store_id || '' });
                              setEditingPostId(post.id);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="flex-1 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeletePost(post.id)}
                            className="flex-1 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {posts.length === 0 && (
                    <div className="col-span-full text-center py-12 text-white/40 glass rounded-2xl border border-white/5">
                      No portfolio showcases added yet. Use the form above to add your first work!
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: T-SHIRT PRODUCTS                                  */}
        {/* ======================================================== */}
        {activeTab === 'products' && (
          <div className="space-y-8">
            <form onSubmit={handleSaveProduct} className="glass border border-white/10 rounded-2xl p-6 md:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-neon"></span>
                  {editingId ? 'Edit Customization Base Product' : 'Add Customization Base Product'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setForm({ name: '', description: '', is_active: true, images: [], available_sizes: [], store_id: '' });
                      setImageFiles([]);
                      setUploadErrors([]);
                      setUploadProgress(null);
                    }}
                    className="text-xs text-white/40 hover:text-white transition-colors"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Product Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. 240 GSM French Terry Heavyweight Tee"
                  />
                </div>

                <div className="md:col-span-2">
                  <ProductImagesField
                    label="Base Product Images"
                    images={dedupeAndSanitizeImageUrls(form.images || [])}
                    onImagesChange={(next) => setForm((f) => ({ ...f, images: next }))}
                    pendingFiles={imageFiles}
                    onPendingFilesChange={setImageFiles}
                    onUploadPendingNow={uploadPendingProductImages}
                    uploading={uploading}
                    uploadProgress={uploadProgress}
                    uploadErrors={uploadErrors}
                  />
                </div>

                <div className="md:col-span-2">
                  <StoreSelectField
                    label="Store Assignment *"
                    stores={stores}
                    value={form.store_id}
                    onChange={(storeId) => setForm((f) => ({ ...f, store_id: storeId }))}
                    isEditing={Boolean(editingId)}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Product Details / Description</label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    className="input-alona w-full resize-none"
                    placeholder="Describe GSM, fit (oversized/regular), fabric composition, rib collar..."
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-white/5">
                <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
                    className="accent-neon w-4 h-4 rounded cursor-pointer"
                  />
                  <span className="text-white/70">Active & Visible on Website</span>
                </label>

                <div className="flex items-center gap-3">
                  {editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setForm({ name: '', description: '', is_active: true, images: [], available_sizes: [], store_id: '' });
                        setImageFiles([]);
                        setUploadErrors([]);
                        setUploadProgress(null);
                      }}
                      className="px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white text-sm transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm transition-all hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]"
                  >
                    {saving ? 'Saving...' : editingId ? 'Update Product' : 'Save Product'}
                  </button>
                </div>
              </div>
            </form>

            {/* Products Grid */}
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Available Base Products ({products.length})</h3>
              {loading ? (
                <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {products.map(p => (
                    <div key={p.id} className="glass border border-white/10 rounded-2xl p-4 flex items-center gap-4 hover:border-white/20 transition-all">
                      <div className="w-16 h-16 rounded-xl bg-white/5 flex-shrink-0 overflow-hidden border border-white/10">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30 text-[10px]">No Image</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-bold text-white text-sm truncate">{p.name}</p>
                          <span className={`text-[9px] uppercase px-2 py-0.5 rounded-full ${
                            p.is_active ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white/40'
                          }`}>
                            {p.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-xs text-white/40 truncate">
                          {p.store_id && storeMap[p.store_id] ? `${storeMap[p.store_id].name} · ` : 'Unassigned · '}
                          {p.description || 'No description'}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => {
                            setForm({ ...p, store_id: p.store_id || '', images: dedupeAndSanitizeImageUrls(p.images || []) });
                            setEditingId(p.id);
                            setImageFiles([]);
                            setUploadErrors([]);
                            setUploadProgress(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
                          className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                  {products.length === 0 && (
                    <div className="col-span-full text-center py-12 text-white/40 glass rounded-2xl border border-white/5">
                      No base products added yet. Add your first blank tee or apparel above!
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: BULK PRICING SLABS                                */}
        {/* ======================================================== */}
        {activeTab === 'pricing' && (
          <div className="space-y-8">
            <form onSubmit={handleSavePricing} className="glass border border-white/10 rounded-2xl p-6 md:p-8 space-y-6">
              <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2 border-b border-white/10 pb-4">
                <span className="w-2.5 h-2.5 rounded-full bg-neon"></span>
                {editingPricingId ? 'Edit Pricing Slab' : 'Add New Pricing Slab'}
              </h2>

              <StoreSelectField
                label="Store Assignment *"
                stores={stores}
                value={pricingForm.store_id}
                onChange={(storeId) => setPricingForm((f) => ({ ...f, store_id: storeId }))}
                isEditing={Boolean(editingPricingId)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Minimum Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={pricingForm.min_quantity}
                    onChange={e => setPricingForm(f => ({ ...f, min_quantity: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. 10"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Maximum Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={pricingForm.max_quantity}
                    onChange={e => setPricingForm(f => ({ ...f, max_quantity: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="Leave blank for unlimited"
                  />
                  <span className="text-[11px] text-white/30 mt-1 block">Blank = No upper limit</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">Price Per Unit (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={pricingForm.price_per_unit}
                    onChange={e => setPricingForm(f => ({ ...f, price_per_unit: e.target.value }))}
                    className="input-alona w-full"
                    placeholder="e.g. 650"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-white/5">
                {editingPricingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPricingId(null);
                      setPricingForm({ min_quantity: '', max_quantity: '', price_per_unit: '', is_active: true, store_id: '' });
                    }}
                    className="px-5 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white text-sm"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm transition-all hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]"
                >
                  {saving ? 'Saving...' : editingPricingId ? 'Update Pricing Slab' : 'Add Pricing Slab'}
                </button>
              </div>
            </form>

            {/* Slabs Table */}
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Active Pricing Slabs</h3>
              {loading ? (
                <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <div className="glass border border-white/10 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-white/10 text-white/40 text-xs uppercase tracking-wider bg-white/5">
                        <tr>
                          <th className="text-left px-6 py-4">Quantity Range</th>
                          <th className="text-left px-6 py-4">Store</th>
                          <th className="text-left px-6 py-4">Price / Piece</th>
                          <th className="text-left px-6 py-4">Status</th>
                          <th className="text-right px-6 py-4">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pricing.map(row => (
                          <tr key={row.id} className="hover:bg-white/5 transition-colors">
                            <td className="px-6 py-4 font-semibold text-white">
                              {row.min_quantity} – {row.max_quantity ? `${row.max_quantity} pcs` : 'Above (Unlimited)'}
                            </td>
                            <td className="px-6 py-4 text-xs">
                              {row.store_id && storeMap[row.store_id] ? (
                                <span className="text-white/70">{storeMap[row.store_id].name}</span>
                              ) : (
                                <span className="text-amber-400">Unassigned</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-neon font-bold text-base">
                              ₹{row.price_per_unit}
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                                Active
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right space-x-2">
                              <button
                                onClick={() => {
                                  setPricingForm({
                                    min_quantity: String(row.min_quantity),
                                    max_quantity: row.max_quantity ? String(row.max_quantity) : '',
                                    price_per_unit: String(row.price_per_unit),
                                    is_active: row.is_active !== false,
                                    store_id: row.store_id || '',
                                  });
                                  setEditingPricingId(row.id);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="px-3.5 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeletePricing(row.id)}
                                className="px-3.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pricing.length === 0 && (
                    <p className="text-center py-12 text-white/30 text-sm">No pricing slabs configured yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminCustomization.adminLayout = true;
