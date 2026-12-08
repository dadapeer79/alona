import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreSelectField, { useAdminStores } from '../../components/admin/StoreSelectField';
import ProductImagesField from '../../components/admin/ProductImagesField';
import { adminMarketplaceAPI, productAPI } from '../../lib/api';
import { dedupeAndSanitizeImageUrls, uploadProductImagesBatch } from '../../lib/mediaUpload';
import toast from 'react-hot-toast';

const CATEGORIES = [
  { value: 'tops', label: 'Tops (All)' },
  { value: "Men's Tops", label: "Men's Tops" },
  { value: "Women's Tops", label: "Women's Tops" },
  { value: 'bottoms', label: 'Bottoms' },
  { value: 'outerwear', label: 'Outerwear' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'sale', label: 'Sale' },
];

const PUBLICATION_STATUSES = [
  { value: 'published', label: 'Published (Live)' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'archived', label: 'Archived' },
];

const emptyForm = {
  name: '',
  slug: '',
  originalSlug: '',
  description: '',
  price: '',
  sale_price: '',
  category: 'tops',
  stock: 0,
  stock_status: 'in_stock',
  sku: '',
  brand: 'ALONA',
  store_id: '',
  publication_status: 'published',
  is_new_arrival: false,
  is_on_sale: false,
  is_trending: false,
  is_active: true,
  images: [],
  sizes: [],
  colors: [],
};

export default function AdminProducts() {
  const router = useRouter();
  const { stores: hookStores, officialStore } = useAdminStores();
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [storeFilter, setStoreFilter] = useState('all');
  const [pubFilter, setPubFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchFilter, setSearchFilter] = useState('');

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [sizesInput, setSizesInput] = useState('');
  const [colorsInput, setColorsInput] = useState('');

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.store_id) {
      setStoreFilter(String(router.query.store_id));
    }
  }, [router.isReady, router.query.store_id]);

  const activeStoresList = stores.length > 0 ? stores : hookStores;
  const storeMap = {};
  for (const s of activeStoresList) storeMap[s.id] = s;

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        store_id: storeFilter,
        publication_status: pubFilter,
        category: categoryFilter,
        ...(searchFilter.trim() ? { search: searchFilter.trim() } : {}),
        limit: 100,
      };
      const res = await adminMarketplaceAPI.getProducts(params);
      setProducts(res.data?.products || []);
      if (Array.isArray(res.data?.stores)) {
        setStores(res.data.stores);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, pubFilter, categoryFilter, searchFilter]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const uploadPendingImages = async () => {
    if (!imageFiles.length) return { urls: dedupeAndSanitizeImageUrls(form.images || []), hadErrors: false };
    setUploading(true);
    setUploadErrors([]);
    const { uploadedUrls, errors } = await uploadProductImagesBatch(imageFiles, {
      folder: 'products',
      onProgress: (prog) => setUploadProgress(prog),
    });
    const merged = dedupeAndSanitizeImageUrls([...(form.images || []), ...uploadedUrls]);
    setForm((f) => ({ ...f, images: merged }));
    setImageFiles(errors.map((err) => err.file).filter(Boolean));
    setUploadErrors(errors);
    setUploadProgress(null);
    setUploading(false);

    if (uploadedUrls.length > 0) {
      toast.success(`Uploaded ${uploadedUrls.length} image${uploadedUrls.length === 1 ? '' : 's'}`);
    }
    if (errors.length > 0) {
      toast.error(`${errors.length} image upload(s) failed — review errors below.`);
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

      const resolvedBrand = (form.brand || 'ALONA').trim();
      const isAlonaBrand = ['ALONA', 'ALONA LABEL'].includes(resolvedBrand.toUpperCase());
      let resolvedStoreId = form.store_id || '';
      if (!editingId && !resolvedStoreId && storeFilter !== 'all') {
        resolvedStoreId = storeFilter;
      }
      if (!editingId && !resolvedStoreId && isAlonaBrand && officialStore?.id) {
        resolvedStoreId = officialStore.id;
      }

      if (!editingId && !resolvedStoreId) {
        toast.error('Please select the approved store for this product');
        setSaving(false);
        return;
      }

      const parsedSizes = sizesInput
        ? sizesInput.split(',').map((s) => s.trim()).filter(Boolean)
        : (form.sizes || form.size_stock || []);
      const parsedColors = colorsInput
        ? colorsInput.split(',').map((c) => c.trim()).filter(Boolean)
        : (form.colors || []);

      const trimmedSlug = form.slug.trim();
      const shouldIncludeSlug = editingId
        ? Boolean(trimmedSlug && trimmedSlug !== (form.originalSlug || ''))
        : Boolean(trimmedSlug);

      const payload = {
        name: form.name.trim(),
        ...(shouldIncludeSlug ? { slug: trimmedSlug } : {}),
        description: form.description,
        price: parseFloat(form.price) || 0,
        salePrice: form.sale_price ? parseFloat(form.sale_price) : null,
        category: form.category,
        brand: resolvedBrand,
        ...(resolvedStoreId ? { store_id: resolvedStoreId } : {}),
        publication_status: form.publication_status || 'published',
        stock: parseInt(form.stock, 10) || 0,
        stock_status: form.stock_status || 'in_stock',
        sku: form.sku || null,
        isNewArrival: Boolean(form.is_new_arrival),
        isOnSale: Boolean(form.is_on_sale),
        isTrending: Boolean(form.is_trending),
        is_active: Boolean(form.is_active),
        images: allImages,
        sizes: parsedSizes,
        colors: parsedColors,
      };

      if (editingId) {
        await productAPI.update(editingId, payload);
        toast.success('Product updated!');
      } else {
        await adminMarketplaceAPI.createProduct(payload);
        toast.success('Product created!');
      }

      resetForm();
      await fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.message || err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (p) => {
    const rawSizes = Array.isArray(p.sizes) ? p.sizes : Array.isArray(p.size_stock) ? p.size_stock.map((s) => (typeof s === 'string' ? s : s.size)).filter(Boolean) : [];
    const rawColors = Array.isArray(p.colors) ? p.colors.map((c) => (typeof c === 'string' ? c : c.name)).filter(Boolean) : [];
    setForm({
      ...p,
      originalSlug: p.slug || '',
      brand: p.brand || 'ALONA',
      store_id: p.store_id || '',
      publication_status: p.publication_status || 'published',
      price: String(p.price || ''),
      sale_price: p.sale_price ? String(p.sale_price) : '',
      images: dedupeAndSanitizeImageUrls(p.images || []),
    });
    setSizesInput(rawSizes.join(', '));
    setColorsInput(rawColors.join(', '));
    setEditingId(p.id);
    setImageFiles([]);
    setUploadErrors([]);
    setUploadProgress(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this product permanently? This cannot be undone.')) return;
    try {
      await productAPI.delete(`${id}?hard=true`);
      toast.success('Product deleted');
      await fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Delete failed');
    }
  };

  const handleToggleActive = async (p) => {
    try {
      await productAPI.update(p.id, { is_active: !p.is_active });
      toast.success(p.is_active ? 'Product hidden from site' : 'Product now visible on site');
      await fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    }
  };

  const handleQuickPublicationChange = async (p, nextPubStatus) => {
    try {
      await productAPI.update(p.id, { publication_status: nextPubStatus });
      toast.success(`Publication status set to ${nextPubStatus}`);
      await fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update publication status');
    }
  };

  const resetForm = () => {
    const defaultStore = storeFilter !== 'all' ? storeFilter : (officialStore?.id || '');
    setForm({
      ...emptyForm,
      store_id: defaultStore,
    });
    setEditingId(null);
    setShowForm(false);
    setImageFiles([]);
    setUploadErrors([]);
    setUploadProgress(null);
    setSizesInput('');
    setColorsInput('');
  };

  const selectedStoreObj = storeFilter !== 'all' ? storeMap[storeFilter] : null;
  const formCategoryOptions = CATEGORIES.some((c) => c.value === form.category)
    ? CATEGORIES
    : [...CATEGORIES, { value: form.category, label: form.category }];

  return (
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-6xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">
                {selectedStoreObj ? `${selectedStoreObj.name} — Products` : 'Store Products'}
              </h1>
              {selectedStoreObj && (
                <Link href="/admin/stores" className="text-xs text-neon hover:underline">
                  ← Back to Store Manager
                </Link>
              )}
            </div>
            <p className="text-white/40 text-sm mt-1">
              {products.length} product{products.length !== 1 ? 's' : ''} shown
              {selectedStoreObj ? ` · ${selectedStoreObj.store_code}` : ' across stores'}
            </p>
          </div>
          <button
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                const defaultStore = storeFilter !== 'all' ? storeFilter : (officialStore?.id || '');
                setForm({ ...emptyForm, store_id: defaultStore });
                setEditingId(null);
                setShowForm(true);
              }
            }}
            className={`px-5 py-2.5 font-bold rounded-xl text-sm transition-all ${
              showForm
                ? 'bg-white/10 text-white hover:bg-white/15'
                : 'gradient-neon text-black hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]'
            }`}
          >
            {showForm && !editingId ? '✕ Cancel' : editingId ? '✕ Cancel Edit' : '+ Add Product'}
          </button>
        </div>

        {/* Store / Publication / Category Filter Bar */}
        <div className="glass border border-white/10 rounded-2xl p-4 mb-6 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Search products..."
            className="input-alona text-xs flex-1 min-w-[180px]"
          />
          <select
            value={storeFilter}
            onChange={(e) => {
              const val = e.target.value;
              setStoreFilter(val);
              router.replace(val === 'all' ? '/admin/products' : `/admin/products?store_id=${val}`, undefined, { shallow: true });
            }}
            className="input-alona text-xs bg-[#1a1a1a] w-auto"
          >
            <option value="all">All Stores ({activeStoresList.length})</option>
            {activeStoresList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.store_code})
              </option>
            ))}
          </select>

          <select
            value={pubFilter}
            onChange={(e) => setPubFilter(e.target.value)}
            className="input-alona text-xs bg-[#1a1a1a] w-auto"
          >
            <option value="all">All Statuses</option>
            {PUBLICATION_STATUSES.map((st) => (
              <option key={st.value} value={st.value}>{st.label}</option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-alona text-xs bg-[#1a1a1a] w-auto"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* ── Form ── */}
        {showForm && (
          <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-5">
            <h2 className="text-lg font-bold text-white">{editingId ? '✏️ Edit Product' : '➕ Add New Product'}</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-alona">Product Name *</label>
                <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="input-alona mt-1" placeholder="e.g. Black Oversized Tee" />
              </div>
              <div>
                <label className="label-alona">Slug (auto-generated if empty)</label>
                <input value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  className="input-alona mt-1" placeholder="black-oversized-tee" />
              </div>
              <div>
                <label className="label-alona">Price (₹) *</label>
                <input type="number" required min="0" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  className="input-alona mt-1" placeholder="999" />
              </div>
              <div>
                <label className="label-alona">Sale Price (₹) — optional</label>
                <input type="number" min="0" value={form.sale_price} onChange={(e) => setForm((f) => ({ ...f, sale_price: e.target.value }))}
                  className="input-alona mt-1" placeholder="799" />
              </div>
              <div>
                <label className="label-alona">Brand *</label>
                <input
                  required
                  value={form.brand}
                  onChange={(e) => {
                    const nextBrand = e.target.value;
                    const isAlona = ['ALONA', 'ALONA LABEL'].includes(nextBrand.trim().toUpperCase());
                    setForm((f) => ({
                      ...f,
                      brand: nextBrand,
                      store_id: !editingId && !isAlona && f.store_id === officialStore?.id ? '' : f.store_id,
                    }));
                  }}
                  className="input-alona mt-1"
                  placeholder="ALONA or partner brand"
                />
              </div>
              <StoreSelectField
                label="Store Assignment *"
                stores={activeStoresList}
                value={form.store_id}
                onChange={(storeId) => setForm((f) => ({ ...f, store_id: storeId }))}
                isEditing={Boolean(editingId)}
                helperText="Only products linked to an active store are publicly visible."
              />
              <div>
                <label className="label-alona">Category</label>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]">
                  {formCategoryOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label-alona">Publication Status</label>
                <select value={form.publication_status || 'published'} onChange={(e) => setForm((f) => ({ ...f, publication_status: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]">
                  {PUBLICATION_STATUSES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label-alona">Stock Quantity</label>
                <input type="number" min="0" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                  className="input-alona mt-1" placeholder="100" />
              </div>
              <div>
                <label className="label-alona">Stock Status</label>
                <select value={form.stock_status || 'in_stock'} onChange={(e) => setForm((f) => ({ ...f, stock_status: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]">
                  <option value="in_stock">In Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </div>
              <div>
                <label className="label-alona">Sizes (comma-separated)</label>
                <input value={sizesInput} onChange={(e) => setSizesInput(e.target.value)}
                  className="input-alona mt-1" placeholder="S, M, L, XL, XXL" />
              </div>
              <div>
                <label className="label-alona">Colors (comma-separated)</label>
                <input value={colorsInput} onChange={(e) => setColorsInput(e.target.value)}
                  className="input-alona mt-1" placeholder="Black, White, Navy" />
              </div>
            </div>

            <div>
              <label className="label-alona">Description</label>
              <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={3} className="input-alona mt-1 resize-none" placeholder="Product description..." />
            </div>

            {/* Multi-Image Upload & Gallery Management */}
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

            {/* Flags */}
            <div className="flex flex-wrap gap-5">
              {[
                ['is_new_arrival', 'New Arrival'],
                ['is_on_sale', 'On Sale'],
                ['is_trending', 'Trending'],
                ['is_active', 'Active / Visible on site'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input type="checkbox" checked={!!form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))}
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
            <p>No products match this store or filter.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {products.map((p) => {
              const storeName = p.store?.name || (p.store_id && storeMap[p.store_id]?.name);
              const imgUrl = typeof p.images?.[0] === 'string' ? p.images[0] : p.images?.[0]?.url;

              return (
                <div key={p.id} className={`glass border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-all ${p.is_active ? 'border-white/10' : 'border-white/5 opacity-60'}`}>
                  {imgUrl ? (
                    <img src={imgUrl} alt={p.name} className="w-14 h-14 object-cover rounded-lg flex-shrink-0 border border-white/10" />
                  ) : (
                    <div className="w-14 h-14 bg-white/5 rounded-lg flex-shrink-0 flex items-center justify-center text-white/20 text-xl">📷</div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white truncate">{p.name}</p>
                    <p className="text-xs text-white/40 mt-0.5">
                      {storeName ? (
                        <span className="text-neon/80">{storeName} · </span>
                      ) : (
                        <span className="text-amber-400">Unassigned · </span>
                      )}
                      {p.category} ·{' '}
                      {p.sale_price ? (
                        <><span className="line-through text-white/30">₹{p.price}</span> <span className="text-neon font-bold">₹{p.sale_price}</span></>
                      ) : (
                        <span className="text-neon font-bold">₹{p.price}</span>
                      )}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 flex-shrink-0 flex-wrap items-center">
                    <select
                      value={p.publication_status || 'published'}
                      onChange={(e) => handleQuickPublicationChange(p, e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white/70 outline-none cursor-pointer"
                      title="Publication Status"
                    >
                      {PUBLICATION_STATUSES.map((st) => (
                        <option key={st.value} value={st.value} style={{ background: '#111' }}>{st.value}</option>
                      ))}
                    </select>

                    <button onClick={() => handleToggleActive(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${p.is_active ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25' : 'bg-white/10 text-white/40 hover:bg-white/15'}`}>
                      {p.is_active ? '🟢 Live' : '⚫ Hidden'}
                    </button>
                    <button onClick={() => handleEdit(p)} className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs hover:bg-blue-500/25">Edit</button>
                    <button onClick={() => handleDelete(p.id)} className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs hover:bg-red-500/25">Delete</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminProducts.isAdminPage = true;
