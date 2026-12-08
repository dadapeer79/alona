import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreSelectField, { useAdminStores } from '../../components/admin/StoreSelectField';
import ProductImagesField from '../../components/admin/ProductImagesField';
import { supabase } from '../../lib/supabase';
import { dedupeAndSanitizeImageUrls, uploadProductImagesBatch } from '../../lib/mediaUpload';
import toast from 'react-hot-toast';

const emptyForm = {
  brand: '', name: '', description: '', store_id: '',
  wholesale_price: '', moq: 1, stock: 0,
  sizes: [], colors: [], images: [], is_active: true
};

export default function AdminWholesale() {
  const { stores, storeMap } = useAdminStores();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [sizesInput, setSizesInput] = useState('');
  const [colorsInput, setColorsInput] = useState('');

  useEffect(() => { fetchProducts(); }, []);

  const fetchProducts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('wholesale_products')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) toast.error('Failed to load wholesale products: ' + error.message);
    else setProducts(data || []);
    setLoading(false);
  };

  const uploadPendingImages = async () => {
    const existing = dedupeAndSanitizeImageUrls(form.images || []);
    if (!imageFiles.length) return { urls: existing, hadErrors: false };
    setUploading(true);
    setUploadErrors([]);
    const { uploadedUrls, errors } = await uploadProductImagesBatch(imageFiles, {
      folder: 'wholesale',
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

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { urls: allImages, hadErrors } = await uploadPendingImages();
      if (hadErrors) {
        setSaving(false);
        return;
      }

      if (!editingId && !form.store_id) {
        toast.error('Please select the approved store for this wholesale listing');
        setSaving(false);
        return;
      }

      const payload = {
        brand: form.brand.trim(),
        name: form.name.trim(),
        description: form.description,
        ...(form.store_id ? { store_id: form.store_id } : {}),
        wholesale_price: parseFloat(form.wholesale_price) || 0,
        moq: parseInt(form.moq) || 1,
        stock: parseInt(form.stock) || 0,
        sizes: sizesInput ? sizesInput.split(',').map(s => s.trim()).filter(Boolean) : form.sizes,
        colors: colorsInput ? colorsInput.split(',').map(c => c.trim()).filter(Boolean) : form.colors,
        images: allImages,
        is_active: form.is_active,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error } = await supabase.from('wholesale_products').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Product updated!');
      } else {
        payload.created_at = new Date().toISOString();
        const { error } = await supabase.from('wholesale_products').insert(payload);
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
      store_id: p.store_id || '',
      wholesale_price: String(p.wholesale_price || ''),
      images: dedupeAndSanitizeImageUrls(p.images || []),
    });
    setSizesInput((p.sizes || []).join(', '));
    setColorsInput((p.colors || []).join(', '));
    setEditingId(p.id);
    setImageFiles([]);
    setUploadErrors([]);
    setUploadProgress(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this wholesale product permanently?')) return;
    const { error } = await supabase.from('wholesale_products').delete().eq('id', id);
    if (error) toast.error('Delete failed: ' + error.message);
    else { toast.success('Product deleted'); fetchProducts(); }
  };

  const handleToggleActive = async (p) => {
    const { error } = await supabase
      .from('wholesale_products')
      .update({ is_active: !p.is_active, updated_at: new Date().toISOString() })
      .eq('id', p.id);
    if (error) toast.error('Update failed: ' + error.message);
    else { toast.success(p.is_active ? 'Hidden from wholesale page' : 'Now visible on wholesale page'); fetchProducts(); }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setImageFiles([]);
    setUploadErrors([]);
    setUploadProgress(null);
    setSizesInput('');
    setColorsInput('');
  };

  // Group by brand for display
  const brands = [...new Set(products.map(p => p.brand))].filter(Boolean);

  return (
    <AdminLayout>
      <div className="p-6 md:p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">Wholesale / Multi-Brand</h1>
            <p className="text-white/40 text-sm mt-1">{brands.length} brand{brands.length !== 1 ? 's' : ''} · {products.length} product{products.length !== 1 ? 's' : ''}</p>
          </div>
          <button
            onClick={() => { resetForm(); setShowForm(s => !s); }}
            className={`px-5 py-2.5 font-bold rounded-xl text-sm transition-all ${
              showForm ? 'bg-white/10 text-white' : 'gradient-neon text-black hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]'
            }`}
          >
            {showForm && !editingId ? '✕ Cancel' : editingId ? '✕ Cancel Edit' : '+ Add Product'}
          </button>
        </div>

        {/* ── Form ── */}
        {showForm && (
          <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-5">
            <h2 className="text-lg font-bold text-white">{editingId ? '✏️ Edit Product' : '➕ Add Wholesale Product'}</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-alona">Brand Name *</label>
                <input required value={form.brand} onChange={e => setForm(f => ({ ...f, brand: e.target.value }))}
                  className="input-alona mt-1" placeholder="e.g. Nike, Adidas, Custom Brand" />
              </div>
              <div>
                <label className="label-alona">Product Name *</label>
                <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="input-alona mt-1" placeholder="e.g. Classic Polo" />
              </div>
              <StoreSelectField
                label="Store Assignment *"
                stores={stores}
                value={form.store_id}
                onChange={(storeId) => setForm((f) => ({ ...f, store_id: storeId }))}
                isEditing={Boolean(editingId)}
                className="md:col-span-2"
                helperText="Partner listings require their approved partner store; ALONA is never auto-selected."
              />
              <div>
                <label className="label-alona">Wholesale Price (₹) *</label>
                <input type="number" required min="0" value={form.wholesale_price} onChange={e => setForm(f => ({ ...f, wholesale_price: e.target.value }))}
                  className="input-alona mt-1" placeholder="450" />
              </div>
              <div>
                <label className="label-alona">Minimum Order Quantity (MOQ)</label>
                <input type="number" min="1" value={form.moq} onChange={e => setForm(f => ({ ...f, moq: e.target.value }))}
                  className="input-alona mt-1" placeholder="12" />
              </div>
              <div>
                <label className="label-alona">Stock</label>
                <input type="number" min="0" value={form.stock} onChange={e => setForm(f => ({ ...f, stock: e.target.value }))}
                  className="input-alona mt-1" placeholder="500" />
              </div>
              <div>
                <label className="label-alona">Sizes (comma-separated)</label>
                <input value={sizesInput} onChange={e => setSizesInput(e.target.value)}
                  className="input-alona mt-1" placeholder="S, M, L, XL, XXL" />
              </div>
              <div className="md:col-span-2">
                <label className="label-alona">Colors (comma-separated)</label>
                <input value={colorsInput} onChange={e => setColorsInput(e.target.value)}
                  className="input-alona mt-1" placeholder="Black, White, Navy Blue" />
              </div>
            </div>

            <div>
              <label className="label-alona">Description</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                rows={3} className="input-alona mt-1 resize-none" placeholder="Product description..." />
            </div>

            <ProductImagesField
              images={dedupeAndSanitizeImageUrls(form.images || [])}
              onImagesChange={(next) => setForm((f) => ({ ...f, images: next }))}
              pendingFiles={imageFiles}
              onPendingFilesChange={setImageFiles}
              onUploadPendingNow={uploadPendingImages}
              uploading={uploading}
              uploadProgress={uploadProgress}
              uploadErrors={uploadErrors}
            />

            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
                className="accent-neon w-4 h-4" />
              <span className="text-white/70">Active / Visible on wholesale page</span>
            </label>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving}
                className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
                {saving ? 'Saving...' : editingId ? 'Update Product' : 'Save Product'}
              </button>
              <button type="button" onClick={resetForm}
                className="px-8 py-2.5 bg-white/10 text-white/70 font-medium rounded-xl hover:bg-white/15 text-sm">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* ── Product List grouped by Brand ── */}
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" />
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-24 text-white/30">
            <p className="text-4xl mb-4">📦</p>
            <p>No wholesale products yet. Add your first product above.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {brands.map(brand => (
              <div key={brand}>
                <h3 className="text-sm font-bold text-white/40 uppercase tracking-widest mb-3 px-1">📦 {brand}</h3>
                <div className="space-y-3">
                  {products.filter(p => p.brand === brand).map(p => (
                    <div key={p.id} className={`glass border rounded-xl p-4 flex items-center gap-4 transition-all ${p.is_active ? 'border-white/10' : 'border-white/5 opacity-60'}`}>
                      {p.images?.[0] ? (
                        <img src={p.images[0]} alt={p.name} className="w-14 h-14 object-cover rounded-lg flex-shrink-0 border border-white/10" />
                      ) : (
                        <div className="w-14 h-14 bg-white/5 rounded-lg flex-shrink-0 flex items-center justify-center text-white/20 text-xl">📷</div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-white truncate">{p.name}</p>
                        <p className="text-xs text-white/40 mt-0.5">
                          {p.store_id && storeMap[p.store_id] ? (
                            <span className="text-white/60">{storeMap[p.store_id].name} · </span>
                          ) : (
                            <span className="text-amber-400">Unassigned · </span>
                          )}
                          ₹{p.wholesale_price} · MOQ: {p.moq} · Stock: {p.stock}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button onClick={() => handleToggleActive(p)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${p.is_active ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/40'}`}>
                          {p.is_active ? '🟢 Live' : '⚫ Hidden'}
                        </button>
                        <button onClick={() => handleEdit(p)} className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs">Edit</button>
                        <button onClick={() => handleDelete(p.id)} className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs">Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminWholesale.isAdminPage = true;
