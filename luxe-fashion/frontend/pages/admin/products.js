import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

const CATEGORIES = ['tops', 'bottoms', 'outerwear', 'accessories', 'sale'];

const emptyForm = {
  name: '', slug: '', description: '', price: '', sale_price: '',
  category: 'tops', stock: 0, stock_status: 'in_stock', sku: '',
  is_new_arrival: false, is_on_sale: false, is_trending: false, is_active: true,
  images: [], sizes: [], colors: []
};

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [sizesInput, setSizesInput] = useState('');
  const [colorsInput, setColorsInput] = useState('');

  useEffect(() => { fetchProducts(); }, []);

  const fetchProducts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) toast.error('Failed to load products: ' + error.message);
    else setProducts(data || []);
    setLoading(false);
  };

  const uploadImages = async () => {
    if (!imageFiles.length) return [];
    setUploading(true);
    const urls = [];
    for (const file of imageFiles) {
      const ext = file.name.split('.').pop();
      const filename = `products/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { data, error } = await supabase.storage.from('media').upload(filename, file, { upsert: true });
      if (error) { toast.error('Image upload failed: ' + error.message); continue; }
      const { data: urlData } = supabase.storage.from('media').getPublicUrl(data.path);
      urls.push(urlData.publicUrl);
    }
    setUploading(false);
    return urls;
  };

  const removeExistingImage = async (imgUrl) => {
    setForm(f => ({ ...f, images: f.images.filter(u => u !== imgUrl) }));
    toast.success('Image removed');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const newImageUrls = await uploadImages();
      const allImages = [...(form.images || []), ...newImageUrls];

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || form.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
        description: form.description,
        price: parseFloat(form.price) || 0,
        sale_price: form.sale_price ? parseFloat(form.sale_price) : null,
        category: form.category,
        stock: parseInt(form.stock) || 0,
        stock_status: form.stock_status || 'in_stock',
        sku: form.sku || null,
        is_new_arrival: form.is_new_arrival,
        is_on_sale: form.is_on_sale,
        is_trending: form.is_trending,
        is_active: form.is_active,
        images: allImages,
        sizes: sizesInput ? sizesInput.split(',').map(s => s.trim()).filter(Boolean) : form.sizes,
        colors: colorsInput ? colorsInput.split(',').map(c => c.trim()).filter(Boolean) : form.colors,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error } = await supabase.from('products').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Product updated!');
      } else {
        payload.created_at = new Date().toISOString();
        const { error } = await supabase.from('products').insert(payload);
        if (error) throw error;
        toast.success('Product created!');
      }

      resetForm();
      fetchProducts();
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (p) => {
    setForm({
      ...p,
      price: String(p.price || ''),
      sale_price: String(p.sale_price || ''),
    });
    setSizesInput((p.sizes || []).join(', '));
    setColorsInput((p.colors || []).join(', '));
    setEditingId(p.id);
    setImageFiles([]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this product permanently? This cannot be undone.')) return;
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) toast.error('Delete failed: ' + error.message);
    else { toast.success('Product deleted'); fetchProducts(); }
  };

  const handleToggleActive = async (p) => {
    const { error } = await supabase.from('products').update({ is_active: !p.is_active, updated_at: new Date().toISOString() }).eq('id', p.id);
    if (error) toast.error('Update failed: ' + error.message);
    else { toast.success(p.is_active ? 'Product hidden from site' : 'Product now visible on site'); fetchProducts(); }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setImageFiles([]);
    setSizesInput('');
    setColorsInput('');
  };

  return (
    <AdminLayout>
      <div className="p-6 md:p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">ALONA Products</h1>
            <p className="text-white/40 text-sm mt-1">{products.length} product{products.length !== 1 ? 's' : ''} in database</p>
          </div>
          <button
            onClick={() => { resetForm(); setShowForm(s => !s); }}
            className={`px-5 py-2.5 font-bold rounded-xl text-sm transition-all ${
              showForm
                ? 'bg-white/10 text-white hover:bg-white/15'
                : 'gradient-neon text-black hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]'
            }`}
          >
            {showForm && !editingId ? '✕ Cancel' : editingId ? '✕ Cancel Edit' : '+ Add Product'}
          </button>
        </div>

        {/* ── Form ── */}
        {showForm && (
          <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-5">
            <h2 className="text-lg font-bold text-white">{editingId ? '✏️ Edit Product' : '➕ Add New Product'}</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-alona">Product Name *</label>
                <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="input-alona mt-1" placeholder="e.g. Black Oversized Tee" />
              </div>
              <div>
                <label className="label-alona">Slug (auto-generated if empty)</label>
                <input value={form.slug} onChange={e => setForm(f => ({ ...f, slug: e.target.value }))}
                  className="input-alona mt-1" placeholder="black-oversized-tee" />
              </div>
              <div>
                <label className="label-alona">Price (₹) *</label>
                <input type="number" required min="0" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  className="input-alona mt-1" placeholder="999" />
              </div>
              <div>
                <label className="label-alona">Sale Price (₹) — optional</label>
                <input type="number" min="0" value={form.sale_price} onChange={e => setForm(f => ({ ...f, sale_price: e.target.value }))}
                  className="input-alona mt-1" placeholder="799" />
              </div>
              <div>
                <label className="label-alona">Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                </select>
              </div>
              <div>
                <label className="label-alona">Stock Quantity</label>
                <input type="number" min="0" value={form.stock} onChange={e => setForm(f => ({ ...f, stock: e.target.value }))}
                  className="input-alona mt-1" placeholder="100" />
              </div>
              <div>
                <label className="label-alona">Stock Status</label>
                <select value={form.stock_status || 'in_stock'} onChange={e => setForm(f => ({ ...f, stock_status: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]">
                  <option value="in_stock">In Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </div>
              <div>
                <label className="label-alona">Sizes (comma-separated)</label>
                <input value={sizesInput} onChange={e => setSizesInput(e.target.value)}
                  className="input-alona mt-1" placeholder="S, M, L, XL, XXL" />
              </div>
              <div>
                <label className="label-alona">Colors (comma-separated)</label>
                <input value={colorsInput} onChange={e => setColorsInput(e.target.value)}
                  className="input-alona mt-1" placeholder="Black, White, Navy" />
              </div>
            </div>

            <div>
              <label className="label-alona">Description</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                rows={3} className="input-alona mt-1 resize-none" placeholder="Product description..." />
            </div>

            {/* Image Upload */}
            <div>
              <label className="label-alona">Product Images</label>
              <input type="file" accept="image/*" multiple
                onChange={e => setImageFiles(Array.from(e.target.files))}
                className="block mt-2 text-sm text-white/60 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-white/10 file:text-white file:text-xs file:cursor-pointer hover:file:bg-white/20" />
              {imageFiles.length > 0 && (
                <p className="text-xs text-neon mt-1">{imageFiles.length} file(s) selected — will upload on save</p>
              )}
              {form.images?.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {form.images.map((img, i) => (
                    <div key={i} className="relative group">
                      <img src={img} alt="" className="w-16 h-16 object-cover rounded-lg border border-white/10" />
                      <button type="button" onClick={() => removeExistingImage(img)}
                        className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Flags */}
            <div className="flex flex-wrap gap-5">
              {[
                ['is_new_arrival', 'New Arrival'],
                ['is_on_sale', 'On Sale'],
                ['is_trending', 'Trending'],
                ['is_active', 'Active / Visible on site'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input type="checkbox" checked={!!form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.checked }))}
                    className="accent-neon w-4 h-4" />
                  <span className="text-white/70">{label}</span>
                </label>
              ))}
            </div>

            {/* Buttons */}
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving || uploading}
                className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
                {saving || uploading ? 'Saving...' : editingId ? 'Update Product' : 'Save Product'}
              </button>
              <button type="button" onClick={resetForm}
                className="px-8 py-2.5 bg-white/10 text-white/70 font-medium rounded-xl hover:bg-white/15 text-sm">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* ── Product List ── */}
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" />
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-24 text-white/30">
            <p className="text-4xl mb-4">📦</p>
            <p>No products yet. Add your first product above.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {products.map(p => (
              <div key={p.id} className={`glass border rounded-xl p-4 flex items-center gap-4 transition-all ${p.is_active ? 'border-white/10' : 'border-white/5 opacity-60'}`}>
                {/* Image */}
                {p.images?.[0] ? (
                  <img src={p.images[0]} alt={p.name} className="w-14 h-14 object-cover rounded-lg flex-shrink-0 border border-white/10" />
                ) : (
                  <div className="w-14 h-14 bg-white/5 rounded-lg flex-shrink-0 flex items-center justify-center text-white/20 text-xl">📷</div>
                )}
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white truncate">{p.name}</p>
                  <p className="text-xs text-white/40 mt-0.5">
                    {p.category} · Stock: {p.stock} ·{' '}
                    {p.sale_price ? (
                      <><span className="line-through text-white/30">₹{p.price}</span> <span className="text-neon font-bold">₹{p.sale_price}</span></>
                    ) : (
                      <span className="text-neon font-bold">₹{p.price}</span>
                    )}
                  </p>
                  {(p.sizes?.length > 0 || p.colors?.length > 0) && (
                    <p className="text-[10px] text-white/25 mt-0.5">
                      {p.sizes?.join(' · ')} {p.colors?.length > 0 && `| ${p.colors.join(' · ')}`}
                    </p>
                  )}
                </div>
                {/* Actions */}
                <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
                  <button onClick={() => handleToggleActive(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${p.is_active ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25' : 'bg-white/10 text-white/40 hover:bg-white/15'}`}>
                    {p.is_active ? '🟢 Live' : '⚫ Hidden'}
                  </button>
                  <button onClick={() => handleEdit(p)} className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs hover:bg-blue-500/25">Edit</button>
                  <button onClick={() => handleDelete(p.id)} className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs hover:bg-red-500/25">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminProducts.isAdminPage = true;
