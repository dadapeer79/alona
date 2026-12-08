// ============================================
// UNIFIED STORE CATALOGUE & PRODUCT COMPOSER
// Supports Regular Products, Wholesale Products, & Customization Products
// scoped strictly by selected store (with global Store + Type selection support).
// ============================================
import { useState, useEffect, useCallback } from 'react';
import { adminMarketplaceAPI, productAPI } from '../../lib/api';
import { dedupeAndSanitizeImageUrls, uploadAdminMediaFile, uploadProductImagesBatch } from '../../lib/mediaUpload';
import ProductImagesField from './ProductImagesField';
import toast from 'react-hot-toast';

const REGULAR_CATEGORIES = [
  { value: 'tops', label: 'Tops (All)' },
  { value: "Men's Tops", label: "Men's Tops" },
  { value: "Women's Tops", label: "Women's Tops" },
  { value: 'bottoms', label: 'Bottoms' },
  { value: 'outerwear', label: 'Outerwear' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'sale', label: 'Sale' },
];

const PUBLICATION_OPTIONS = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'archived', label: 'Archived' },
];

function resolveImgSrc(img) {
  if (!img) return null;
  if (typeof img === 'string') return img;
  return img.url || null;
}

export function UnifiedProductComposer({
  stores = [],
  initialStoreId = '',
  lockStoreSelection = false,
  initialType = 'regular',
  editingItem = null,
  onCancel,
  onSaved,
}) {
  const [productType, setProductType] = useState(editingItem?.__type || initialType || 'regular');
  const [storeId, setStoreId] = useState(editingItem?.store_id || initialStoreId || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);

  const selectedStore = stores.find((s) => s.id === storeId) || null;

  // Regular fields
  const [regForm, setRegForm] = useState(() => {
    const p = editingItem?.__type === 'regular' ? editingItem : {};
    const rawSizes = Array.isArray(p.sizes)
      ? p.sizes
      : Array.isArray(p.size_stock)
        ? p.size_stock.map((s) => (typeof s === 'string' ? s : s?.size)).filter(Boolean)
        : [];
    const rawColors = Array.isArray(p.colors)
      ? p.colors.map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean)
      : [];
    return {
      name: p.name || '',
      slug: p.slug || '',
      originalSlug: editingItem?.__type === 'regular' ? (p.slug || '') : '',
      brand: p.brand || (selectedStore?.is_alona_official ? 'ALONA' : selectedStore?.name || ''),
      price: p.price !== undefined ? String(p.price) : '',
      sale_price: p.sale_price ? String(p.sale_price) : '',
      category: p.category || 'tops',
      stock: p.stock !== undefined ? String(p.stock) : '25',
      stock_status: p.stock_status || 'in_stock',
      publication_status: p.publication_status || 'published',
      is_active: p.is_active !== undefined ? Boolean(p.is_active) : true,
      is_new_arrival: Boolean(p.is_new_arrival),
      is_on_sale: Boolean(p.is_on_sale),
      is_trending: Boolean(p.is_trending),
      sizesText: rawSizes.join(', '),
      colorsText: rawColors.join(', '),
      description: p.description || '',
      images: dedupeAndSanitizeImageUrls(p.images || []),
    };
  });

  // Wholesale fields
  const [wsForm, setWsForm] = useState(() => {
    const w = editingItem?.__type === 'wholesale' ? editingItem : {};
    return {
      brand: w.brand || selectedStore?.name || '',
      name: w.name || '',
      wholesale_price: w.wholesale_price !== undefined ? String(w.wholesale_price) : '',
      moq: w.moq !== undefined ? String(w.moq) : '12',
      stock: w.stock !== undefined ? String(w.stock) : '100',
      fabric: w.fabric || '',
      gsm: w.gsm ? String(w.gsm) : '',
      sizesText: (Array.isArray(w.sizes) ? w.sizes : []).join(', '),
      colorsText: (Array.isArray(w.colors) ? w.colors : []).join(', '),
      publication_status: w.publication_status || 'published',
      is_active: w.is_active !== undefined ? Boolean(w.is_active) : true,
      description: w.description || '',
      images: dedupeAndSanitizeImageUrls(w.images || []),
    };
  });

  // Customization fields
  const [custForm, setCustForm] = useState(() => {
    const c = editingItem?.__type === 'customization' ? editingItem : {};
    return {
      name: c.name || '',
      base_price: c.base_price !== undefined && c.base_price !== null ? String(c.base_price) : '',
      moq: c.moq !== undefined ? String(c.moq) : '10',
      print_type: c.print_type || '',
      fabric: c.fabric || '',
      gsm: c.gsm ? String(c.gsm) : '',
      sizesText: (Array.isArray(c.available_sizes) ? c.available_sizes : []).join(', '),
      colorsText: (Array.isArray(c.available_colors) ? c.available_colors : []).join(', '),
      publication_status: c.publication_status || 'published',
      is_active: c.is_active !== undefined ? Boolean(c.is_active) : true,
      description: c.description || '',
      images: dedupeAndSanitizeImageUrls(c.images || []),
    };
  });

  // Keep default brand in sync when changing target store on new create
  useEffect(() => {
    if (editingItem) return;
    const st = stores.find((s) => s.id === storeId);
    if (!st) return;
    setRegForm((f) => ({
      ...f,
      brand: st.is_alona_official ? 'ALONA' : st.name,
    }));
    setWsForm((f) => ({
      ...f,
      brand: f.brand || st.name,
    }));
  }, [storeId, stores, editingItem]);

  const getActiveImages = () =>
    productType === 'regular' ? regForm.images : productType === 'wholesale' ? wsForm.images : custForm.images;

  const setActiveImages = (nextImages) => {
    const clean = dedupeAndSanitizeImageUrls(nextImages);
    if (productType === 'regular') setRegForm((f) => ({ ...f, images: clean }));
    else if (productType === 'wholesale') setWsForm((f) => ({ ...f, images: clean }));
    else setCustForm((f) => ({ ...f, images: clean }));
  };

  const uploadMediaFiles = async (folder) => {
    const current = dedupeAndSanitizeImageUrls(getActiveImages());
    if (!imageFiles.length) return { urls: current, hadErrors: false };
    setUploading(true);
    setUploadErrors([]);
    const { uploadedUrls, errors } = await uploadProductImagesBatch(imageFiles, {
      folder,
      onProgress: (prog) => setUploadProgress(prog),
    });
    const merged = dedupeAndSanitizeImageUrls([...current, ...uploadedUrls]);
    setActiveImages(merged);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!storeId) {
      toast.error('Please select a store first.');
      return;
    }

    setSaving(true);
    try {
      const targetFolder = productType === 'wholesale' ? 'wholesale' : productType === 'customization' ? 'customization' : 'products';
      const { urls: allImages, hadErrors } = await uploadMediaFiles(targetFolder);
      if (hadErrors) {
        setSaving(false);
        return;
      }

      if (productType === 'regular') {
        const parsedSizes = regForm.sizesText.split(',').map((s) => s.trim()).filter(Boolean);
        const parsedColors = regForm.colorsText.split(',').map((c) => c.trim()).filter(Boolean);
        const stockNum = Math.max(parseInt(regForm.stock, 10) || 0, 0);
        const stockStatus = stockNum === 0 ? 'out_of_stock' : (regForm.stock_status || 'in_stock');

        const trimmedSlug = regForm.slug.trim();
        const isEditing = Boolean(editingItem?.id);
        const shouldIncludeSlug = isEditing
          ? Boolean(trimmedSlug && trimmedSlug !== (regForm.originalSlug || ''))
          : Boolean(trimmedSlug);

        const payload = {
          store_id: storeId,
          name: regForm.name.trim(),
          ...(shouldIncludeSlug ? { slug: trimmedSlug } : {}),
          brand: regForm.brand.trim() || selectedStore?.name || 'ALONA',
          price: parseFloat(regForm.price) || 0,
          salePrice: regForm.sale_price ? parseFloat(regForm.sale_price) : null,
          category: regForm.category,
          stock: stockNum,
          stock_status: stockStatus,
          publication_status: regForm.publication_status,
          is_active: regForm.is_active,
          isNewArrival: regForm.is_new_arrival,
          isOnSale: regForm.is_on_sale,
          isTrending: regForm.is_trending,
          sizes: parsedSizes,
          colors: parsedColors,
          description: regForm.description,
          images: allImages,
        };

        if (editingItem?.id) {
          await productAPI.update(editingItem.id, payload);
          toast.success('Regular product updated!');
        } else {
          await adminMarketplaceAPI.createProduct(payload);
          toast.success('Regular product added!');
        }
      } else if (productType === 'wholesale') {
        const parsedSizes = wsForm.sizesText.split(',').map((s) => s.trim()).filter(Boolean);
        const parsedColors = wsForm.colorsText.split(',').map((c) => c.trim()).filter(Boolean);

        const payload = {
          store_id: storeId,
          brand: wsForm.brand.trim() || selectedStore?.name || 'ALONA',
          name: wsForm.name.trim(),
          wholesale_price: parseFloat(wsForm.wholesale_price) || 0,
          moq: Math.max(parseInt(wsForm.moq, 10) || 1, 1),
          stock: Math.max(parseInt(wsForm.stock, 10) || 0, 0),
          fabric: wsForm.fabric.trim() || null,
          gsm: wsForm.gsm ? parseInt(wsForm.gsm, 10) : null,
          sizes: parsedSizes,
          colors: parsedColors,
          publication_status: wsForm.publication_status,
          is_active: wsForm.is_active,
          description: wsForm.description,
          images: allImages,
        };

        if (editingItem?.id) {
          await adminMarketplaceAPI.updateWholesale(editingItem.id, payload);
          toast.success('Wholesale product updated!');
        } else {
          await adminMarketplaceAPI.createWholesale(payload);
          toast.success('Wholesale product added!');
        }
      } else {
        const parsedSizes = custForm.sizesText.split(',').map((s) => s.trim()).filter(Boolean);
        const parsedColors = custForm.colorsText.split(',').map((c) => c.trim()).filter(Boolean);

        const payload = {
          entity: 'product',
          store_id: storeId,
          name: custForm.name.trim(),
          base_price: custForm.base_price !== '' ? parseFloat(custForm.base_price) : null,
          moq: Math.max(parseInt(custForm.moq, 10) || 1, 1),
          print_type: custForm.print_type.trim() || null,
          fabric: custForm.fabric.trim() || null,
          gsm: custForm.gsm ? parseInt(custForm.gsm, 10) : null,
          available_sizes: parsedSizes,
          available_colors: parsedColors,
          publication_status: custForm.publication_status,
          is_active: custForm.is_active,
          description: custForm.description,
          images: allImages,
        };

        if (editingItem?.id) {
          await adminMarketplaceAPI.updateCustomization(editingItem.id, 'product', payload);
          toast.success('Customization product updated!');
        } else {
          await adminMarketplaceAPI.createCustomization(payload);
          toast.success('Customization product added!');
        }
      }

      onSaved?.({ storeId, productType });
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.message || err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const currentImages = getActiveImages();

  return (
    <form onSubmit={handleSubmit} className="glass border border-neon/25 rounded-2xl p-6 mb-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <p className="text-[11px] text-neon uppercase tracking-widest">
            {editingItem ? 'Edit Catalogue Item' : lockStoreSelection ? 'Add Product Inside Store' : 'Add Marketplace Product'}
          </p>
          <h2 className="text-xl font-bold text-white mt-0.5">
            {editingItem ? editingItem.name : 'Store & Product Type Setup'}
          </h2>
        </div>
        <button type="button" onClick={onCancel} className="text-xs text-white/50 hover:text-white px-3 py-1.5 rounded-lg bg-white/5">
          ✕ Close
        </button>
      </div>

      {/* Step 1 & 2: Store Assignment + Product Type */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white/[0.03] border border-white/10 rounded-xl p-4">
        <div>
          <label className="label-alona">1. Select Store *</label>
          <select
            required
            disabled={lockStoreSelection && !editingItem}
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="input-alona mt-1 bg-[#141414] disabled:opacity-75"
          >
            <option value="">— Select Target Store —</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.is_alona_official ? `★ ${s.name} (Priority #1)` : `#${s.manual_rank} ${s.name}`} ({s.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-alona">2. Product Type *</label>
          <div className="grid grid-cols-3 gap-2 mt-1">
            {[
              { id: 'regular', label: 'Regular' },
              { id: 'wholesale', label: 'Wholesale' },
              { id: 'customization', label: 'Custom' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={Boolean(editingItem)}
                onClick={() => setProductType(t.id)}
                className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                  productType === t.id
                    ? 'bg-neon text-black border-neon'
                    : 'bg-white/5 text-white/60 border-white/10 hover:text-white'
                } disabled:opacity-60`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Regular Product Form */}
      {productType === 'regular' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label-alona">Product Name *</label>
            <input required value={regForm.name} onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))} className="input-alona mt-1" placeholder="e.g. Spider-Man Oversized Tee" />
          </div>
          <div>
            <label className="label-alona">Slug (auto-generated if blank)</label>
            <input value={regForm.slug} onChange={(e) => setRegForm((f) => ({ ...f, slug: e.target.value }))} className="input-alona mt-1" placeholder="spider-man-oversized-tee" />
          </div>
          <div>
            <label className="label-alona">Price (₹) *</label>
            <input required type="number" min="0" value={regForm.price} onChange={(e) => setRegForm((f) => ({ ...f, price: e.target.value }))} className="input-alona mt-1" placeholder="1299" />
          </div>
          <div>
            <label className="label-alona">Sale Price (₹)</label>
            <input type="number" min="0" value={regForm.sale_price} onChange={(e) => setRegForm((f) => ({ ...f, sale_price: e.target.value }))} className="input-alona mt-1" placeholder="999" />
          </div>
          <div>
            <label className="label-alona">Category</label>
            <select value={regForm.category} onChange={(e) => setRegForm((f) => ({ ...f, category: e.target.value }))} className="input-alona mt-1 bg-[#141414]">
              {REGULAR_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label-alona">Brand</label>
            <input value={regForm.brand} onChange={(e) => setRegForm((f) => ({ ...f, brand: e.target.value }))} className="input-alona mt-1" placeholder="Store / Label Brand" />
          </div>
          <div>
            <label className="label-alona">Stock Quantity</label>
            <input type="number" min="0" value={regForm.stock} onChange={(e) => setRegForm((f) => ({ ...f, stock: e.target.value }))} className="input-alona mt-1" />
          </div>
          <div>
            <label className="label-alona">Availability & Publication</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <select value={regForm.stock_status} onChange={(e) => setRegForm((f) => ({ ...f, stock_status: e.target.value }))} className="input-alona bg-[#141414] text-xs">
                <option value="in_stock">In Stock</option>
                <option value="out_of_stock">Sold Out</option>
              </select>
              <select value={regForm.publication_status} onChange={(e) => setRegForm((f) => ({ ...f, publication_status: e.target.value }))} className="input-alona bg-[#141414] text-xs">
                {PUBLICATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label-alona">Sizes (comma-separated)</label>
            <input value={regForm.sizesText} onChange={(e) => setRegForm((f) => ({ ...f, sizesText: e.target.value }))} className="input-alona mt-1" placeholder="S, M, L, XL" />
          </div>
          <div>
            <label className="label-alona">Colors (comma-separated)</label>
            <input value={regForm.colorsText} onChange={(e) => setRegForm((f) => ({ ...f, colorsText: e.target.value }))} className="input-alona mt-1" placeholder="Black, Neon, White" />
          </div>
          <div className="md:col-span-2">
            <label className="label-alona">Description</label>
            <textarea rows={2} value={regForm.description} onChange={(e) => setRegForm((f) => ({ ...f, description: e.target.value }))} className="input-alona mt-1" />
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-5">
            {[
              ['is_active', 'Active'],
              ['is_new_arrival', 'New Arrival'],
              ['is_on_sale', 'On Sale'],
              ['is_trending', 'Trending'],
            ].map(([k, lbl]) => (
              <label key={k} className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                <input type="checkbox" checked={Boolean(regForm[k])} onChange={(e) => setRegForm((f) => ({ ...f, [k]: e.target.checked }))} className="accent-neon w-4 h-4" />
                {lbl}
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Wholesale Product Form */}
      {productType === 'wholesale' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label-alona">Product Name *</label>
            <input required value={wsForm.name} onChange={(e) => setWsForm((f) => ({ ...f, name: e.target.value }))} className="input-alona mt-1" placeholder="240 GSM Oversized Bulk Blank" />
          </div>
          <div>
            <label className="label-alona">Brand *</label>
            <input required value={wsForm.brand} onChange={(e) => setWsForm((f) => ({ ...f, brand: e.target.value }))} className="input-alona mt-1" placeholder="ALONA / Partner Brand" />
          </div>
          <div>
            <label className="label-alona">Wholesale Price (₹) *</label>
            <input required type="number" min="0" value={wsForm.wholesale_price} onChange={(e) => setWsForm((f) => ({ ...f, wholesale_price: e.target.value }))} className="input-alona mt-1" placeholder="450" />
          </div>
          <div>
            <label className="label-alona">Minimum Order Qty (MOQ) & Stock</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <input type="number" min="1" value={wsForm.moq} onChange={(e) => setWsForm((f) => ({ ...f, moq: e.target.value }))} className="input-alona" placeholder="MOQ" />
              <input type="number" min="0" value={wsForm.stock} onChange={(e) => setWsForm((f) => ({ ...f, stock: e.target.value }))} className="input-alona" placeholder="Stock (0 = Sold Out)" />
            </div>
          </div>
          <div>
            <label className="label-alona">Fabric / GSM</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <input value={wsForm.fabric} onChange={(e) => setWsForm((f) => ({ ...f, fabric: e.target.value }))} className="input-alona" placeholder="French Terry" />
              <input type="number" value={wsForm.gsm} onChange={(e) => setWsForm((f) => ({ ...f, gsm: e.target.value }))} className="input-alona" placeholder="240" />
            </div>
          </div>
          <div>
            <label className="label-alona">Publication Status</label>
            <select value={wsForm.publication_status} onChange={(e) => setWsForm((f) => ({ ...f, publication_status: e.target.value }))} className="input-alona mt-1 bg-[#141414]">
              {PUBLICATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label-alona">Sizes (comma-separated)</label>
            <input value={wsForm.sizesText} onChange={(e) => setWsForm((f) => ({ ...f, sizesText: e.target.value }))} className="input-alona mt-1" placeholder="S, M, L, XL, XXL" />
          </div>
          <div>
            <label className="label-alona">Colors (comma-separated)</label>
            <input value={wsForm.colorsText} onChange={(e) => setWsForm((f) => ({ ...f, colorsText: e.target.value }))} className="input-alona mt-1" placeholder="Black, White" />
          </div>
          <div className="md:col-span-2">
            <label className="label-alona">Description</label>
            <textarea rows={2} value={wsForm.description} onChange={(e) => setWsForm((f) => ({ ...f, description: e.target.value }))} className="input-alona mt-1" />
          </div>
          <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
            <input type="checkbox" checked={Boolean(wsForm.is_active)} onChange={(e) => setWsForm((f) => ({ ...f, is_active: e.target.checked }))} className="accent-neon w-4 h-4" />
            Active / Visible
          </label>
        </div>
      )}

      {/* Customization Product Form */}
      {productType === 'customization' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label-alona">Customization Blank / Service Name *</label>
            <input required value={custForm.name} onChange={(e) => setCustForm((f) => ({ ...f, name: e.target.value }))} className="input-alona mt-1" placeholder="Custom Puff Print Heavy Hoodie" />
          </div>
          <div>
            <label className="label-alona">Base Price (₹)</label>
            <input type="number" min="0" value={custForm.base_price} onChange={(e) => setCustForm((f) => ({ ...f, base_price: e.target.value }))} className="input-alona mt-1" placeholder="799" />
          </div>
          <div>
            <label className="label-alona">Min Qty (MOQ) & Print Type</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <input type="number" min="1" value={custForm.moq} onChange={(e) => setCustForm((f) => ({ ...f, moq: e.target.value }))} className="input-alona" placeholder="10" />
              <input value={custForm.print_type} onChange={(e) => setCustForm((f) => ({ ...f, print_type: e.target.value }))} className="input-alona" placeholder="Puff / DTF / Embroidery" />
            </div>
          </div>
          <div>
            <label className="label-alona">Fabric / GSM</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <input value={custForm.fabric} onChange={(e) => setCustForm((f) => ({ ...f, fabric: e.target.value }))} className="input-alona" placeholder="100% Cotton" />
              <input type="number" value={custForm.gsm} onChange={(e) => setCustForm((f) => ({ ...f, gsm: e.target.value }))} className="input-alona" placeholder="280" />
            </div>
          </div>
          <div>
            <label className="label-alona">Available Sizes</label>
            <input value={custForm.sizesText} onChange={(e) => setCustForm((f) => ({ ...f, sizesText: e.target.value }))} className="input-alona mt-1" placeholder="S, M, L, XL, XXL" />
          </div>
          <div>
            <label className="label-alona">Available Colors</label>
            <input value={custForm.colorsText} onChange={(e) => setCustForm((f) => ({ ...f, colorsText: e.target.value }))} className="input-alona mt-1" placeholder="Black, Bone, Acid Wash" />
          </div>
          <div>
            <label className="label-alona">Publication Status</label>
            <select value={custForm.publication_status} onChange={(e) => setCustForm((f) => ({ ...f, publication_status: e.target.value }))} className="input-alona mt-1 bg-[#141414]">
              {PUBLICATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer self-end pb-2">
            <input type="checkbox" checked={Boolean(custForm.is_active)} onChange={(e) => setCustForm((f) => ({ ...f, is_active: e.target.checked }))} className="accent-neon w-4 h-4" />
            Available for Customization Orders
          </label>
          <div className="md:col-span-2">
            <label className="label-alona">Description</label>
            <textarea rows={2} value={custForm.description} onChange={(e) => setCustForm((f) => ({ ...f, description: e.target.value }))} className="input-alona mt-1" />
          </div>
        </div>
      )}

      {/* Shared Multi-Image Upload & Gallery Controls */}
      <ProductImagesField
        images={currentImages}
        onImagesChange={setActiveImages}
        pendingFiles={imageFiles}
        onPendingFilesChange={setImageFiles}
        onUploadPendingNow={() =>
          uploadMediaFiles(
            productType === 'wholesale' ? 'wholesale' : productType === 'customization' ? 'customization' : 'products'
          )
        }
        uploading={uploading}
        uploadProgress={uploadProgress}
        uploadErrors={uploadErrors}
      />

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={saving || uploading}
          className="px-7 py-2.5 gradient-neon text-black font-bold rounded-xl text-sm disabled:opacity-50"
        >
          {saving || uploading ? 'Saving...' : editingItem ? 'Update Item' : 'Save Product'}
        </button>
        <button type="button" onClick={onCancel} className="px-6 py-2.5 bg-white/10 text-white/70 rounded-xl text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function StoreCatalogueManager({
  store,
  stores = [],
  activeTab = 'regular',
  onTabChange,
  onStoreCountsChanged,
}) {
  const [regularItems, setRegularItems] = useState([]);
  const [wholesaleItems, setWholesaleItems] = useState([]);
  const [custItems, setCustItems] = useState([]);
  const [custPricing, setCustPricing] = useState([]);
  const [custPosts, setCustPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Store-scoped pricing slab & showcase post quick forms inside Customization tab
  const [slabForm, setSlabForm] = useState({ min_quantity: '', max_quantity: '', price_per_unit: '' });
  const [postForm, setPostForm] = useState({ title: '', price: '', category: '', description: '', image_url: '' });
  const [postFile, setPostFile] = useState(null);
  const [savingExtra, setSavingExtra] = useState(false);

  const loadStoreCatalogue = useCallback(async () => {
    if (!store?.id) return;
    setLoading(true);
    try {
      const [regRes, wsRes, custRes] = await Promise.all([
        adminMarketplaceAPI.getProducts({ store_id: store.id, limit: 100 }),
        adminMarketplaceAPI.getWholesale({ store_id: store.id }),
        adminMarketplaceAPI.getCustomization({ store_id: store.id }),
      ]);
      setRegularItems(regRes.data?.products || []);
      setWholesaleItems(wsRes.data?.products || []);
      setCustItems(custRes.data?.products || []);
      setCustPricing(custRes.data?.pricing || []);
      setCustPosts(custRes.data?.posts || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load store catalogue');
    } finally {
      setLoading(false);
    }
  }, [store?.id]);

  useEffect(() => {
    loadStoreCatalogue();
    setComposerOpen(false);
    setEditingItem(null);
  }, [loadStoreCatalogue]);

  const togglePublish = async (type, item) => {
    const currentlyPublished = (item.publication_status || 'published') === 'published' && item.is_active !== false;
    const nextPub = currentlyPublished ? 'draft' : 'published';
    const nextActive = !currentlyPublished;
    try {
      if (type === 'regular') {
        await productAPI.update(item.id, { publication_status: nextPub, is_active: nextActive });
      } else if (type === 'wholesale') {
        await adminMarketplaceAPI.updateWholesale(item.id, { publication_status: nextPub, is_active: nextActive });
      } else {
        await adminMarketplaceAPI.updateCustomization(item.id, 'product', { publication_status: nextPub, is_active: nextActive });
      }
      toast.success(nextActive ? 'Published to storefront' : 'Unpublished (moved to Draft)');
      await loadStoreCatalogue();
      onStoreCountsChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Status update failed');
    }
  };

  const toggleSoldOut = async (type, item) => {
    try {
      if (type === 'regular') {
        const isSoldOut = item.stock_status === 'out_of_stock' || Number(item.stock) === 0;
        await productAPI.update(item.id, isSoldOut
          ? { stock_status: 'in_stock', stock: Math.max(Number(item.stock) || 0, 10) }
          : { stock_status: 'out_of_stock', stock: 0 }
        );
        toast.success(isSoldOut ? 'Restored availability' : 'Marked Sold Out');
      } else if (type === 'wholesale') {
        const isSoldOut = Number(item.stock ?? 0) === 0;
        await adminMarketplaceAPI.updateWholesale(item.id, {
          stock: isSoldOut ? Math.max(Number(item.moq) || 1, 25) : 0,
        });
        toast.success(isSoldOut ? 'Restored wholesale availability' : 'Marked Sold Out');
      } else {
        const nextActive = !item.is_active;
        await adminMarketplaceAPI.updateCustomization(item.id, 'product', { is_active: nextActive });
        toast.success(nextActive ? 'Restored availability' : 'Marked Unavailable');
      }
      await loadStoreCatalogue();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Availability update failed');
    }
  };

  const handleDeleteItem = async (type, item) => {
    if (!confirm(`Delete "${item.name}" permanently?`)) return;
    try {
      if (type === 'regular') await productAPI.delete(`${item.id}?hard=true`);
      else if (type === 'wholesale') await adminMarketplaceAPI.deleteWholesale(item.id);
      else await adminMarketplaceAPI.deleteCustomization(item.id, 'product');
      toast.success('Deleted item');
      await loadStoreCatalogue();
      onStoreCountsChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const handleAddSlab = async (e) => {
    e.preventDefault();
    setSavingExtra(true);
    try {
      await adminMarketplaceAPI.createCustomization({
        entity: 'pricing',
        store_id: store.id,
        min_quantity: Number(slabForm.min_quantity),
        max_quantity: slabForm.max_quantity ? Number(slabForm.max_quantity) : null,
        price_per_unit: Number(slabForm.price_per_unit),
        is_active: true,
      });
      setSlabForm({ min_quantity: '', max_quantity: '', price_per_unit: '' });
      toast.success('Pricing slab added!');
      await loadStoreCatalogue();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add pricing slab');
    } finally {
      setSavingExtra(false);
    }
  };

  const handleAddPost = async (e) => {
    e.preventDefault();
    setSavingExtra(true);
    try {
      let image_url = postForm.image_url || null;
      if (postFile) {
        const uploaded = await uploadAdminMediaFile(postFile, 'customization');
        image_url = uploaded.publicUrl;
      }
      await adminMarketplaceAPI.createCustomization({
        entity: 'post',
        store_id: store.id,
        title: postForm.title,
        price: postForm.price ? Number(postForm.price) : null,
        category: postForm.category,
        description: postForm.description,
        image_url,
        is_published: true,
        publication_status: 'published',
      });
      setPostForm({ title: '', price: '', category: '', description: '', image_url: '' });
      setPostFile(null);
      toast.success('Showcase post added!');
      await loadStoreCatalogue();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add showcase');
    } finally {
      setSavingExtra(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Three Catalogue Tabs + Add Product Inside Store */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
        <div className="flex gap-2 flex-wrap">
          {[
            { id: 'regular', label: `Regular Products (${regularItems.length})` },
            { id: 'wholesale', label: `Wholesale Products (${wholesaleItems.length})` },
            { id: 'customization', label: `Customization Products (${custItems.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange?.(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider transition-all ${
                activeTab === tab.id ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setComposerOpen((o) => !o);
          }}
          className="px-4 py-2 gradient-neon text-black font-bold rounded-xl text-xs uppercase tracking-wider"
        >
          {composerOpen && !editingItem ? '✕ Cancel' : '+ Add Product to Store'}
        </button>
      </div>

      {composerOpen && (
        <UnifiedProductComposer
          stores={stores}
          initialStoreId={store.id}
          lockStoreSelection={!editingItem}
          initialType={activeTab}
          editingItem={editingItem}
          onCancel={() => {
            setComposerOpen(false);
            setEditingItem(null);
          }}
          onSaved={async ({ productType }) => {
            setComposerOpen(false);
            setEditingItem(null);
            if (productType !== activeTab) onTabChange?.(productType);
            await loadStoreCatalogue();
            onStoreCountsChanged?.();
          }}
        />
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* TAB 1: REGULAR PRODUCTS */}
          {activeTab === 'regular' && (
            regularItems.length === 0 ? (
              <div className="glass rounded-2xl p-12 text-center border border-white/10 text-white/40">
                No Regular Products in {store.name} yet.
              </div>
            ) : (
              <div className="space-y-3">
                {regularItems.map((p) => {
                  const img = resolveImgSrc(p.images?.[0]);
                  const published = (p.publication_status || 'published') === 'published' && p.is_active;
                  const soldOut = p.stock_status === 'out_of_stock' || Number(p.stock) === 0;
                  return (
                    <div key={p.id} className="glass border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                      {img ? (
                        <img src={img} alt={p.name} className="w-14 h-14 object-cover rounded-lg border border-white/10 flex-shrink-0" />
                      ) : (
                        <div className="w-14 h-14 bg-white/5 rounded-lg flex items-center justify-center text-white/20 flex-shrink-0">📷</div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-white truncate">{p.name}</p>
                          {soldOut && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">Sold Out</span>}
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${published ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/50'}`}>
                            {p.publication_status || 'published'}
                          </span>
                        </div>
                        <p className="text-xs text-white/45 mt-0.5">
                          {p.category} · Stock: {p.stock ?? 0} · ₹{Number(p.sale_price || p.price || 0).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePublish('regular', p)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${published ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/60'}`}
                        >
                          {published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSoldOut('regular', p)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${soldOut ? 'bg-neon/15 text-neon' : 'bg-amber-500/15 text-amber-300'}`}
                        >
                          {soldOut ? 'Restore Stock' : 'Mark Sold Out'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem({ ...p, __type: 'regular' });
                            setComposerOpen(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem('regular', p)}
                          className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 2: WHOLESALE PRODUCTS */}
          {activeTab === 'wholesale' && (
            wholesaleItems.length === 0 ? (
              <div className="glass rounded-2xl p-12 text-center border border-white/10 text-white/40">
                No Wholesale Products in {store.name} yet.
              </div>
            ) : (
              <div className="space-y-3">
                {wholesaleItems.map((w) => {
                  const img = resolveImgSrc(w.images?.[0]);
                  const published = (w.publication_status || 'published') === 'published' && w.is_active;
                  const soldOut = Number(w.stock ?? 0) === 0;
                  return (
                    <div key={w.id} className="glass border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                      {img ? (
                        <img src={img} alt={w.name} className="w-14 h-14 object-cover rounded-lg border border-white/10 flex-shrink-0" />
                      ) : (
                        <div className="w-14 h-14 bg-white/5 rounded-lg flex items-center justify-center text-white/20 flex-shrink-0">📦</div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-white truncate">{w.name}</p>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/60">{w.brand}</span>
                          {soldOut && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">Sold Out</span>}
                        </div>
                        <p className="text-xs text-white/45 mt-0.5">
                          ₹{w.wholesale_price}/pc · MOQ: {w.moq} · Stock: {w.stock ?? 0} · {w.publication_status || 'published'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePublish('wholesale', w)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${published ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/60'}`}
                        >
                          {published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSoldOut('wholesale', w)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${soldOut ? 'bg-neon/15 text-neon' : 'bg-amber-500/15 text-amber-300'}`}
                        >
                          {soldOut ? 'Restore Stock' : 'Mark Sold Out'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem({ ...w, __type: 'wholesale' });
                            setComposerOpen(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem('wholesale', w)}
                          className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 3: CUSTOMIZATION PRODUCTS (+ Pricing Slabs & Showcases) */}
          {activeTab === 'customization' && (
            <div className="space-y-8">
              {custItems.length === 0 ? (
                <div className="glass rounded-2xl p-10 text-center border border-white/10 text-white/40">
                  No Customization Base Products in {store.name} yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {custItems.map((c) => {
                    const img = resolveImgSrc(c.images?.[0]);
                    const published = (c.publication_status || 'published') === 'published' && c.is_active;
                    return (
                      <div key={c.id} className="glass border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                        {img ? (
                          <img src={img} alt={c.name} className="w-14 h-14 object-cover rounded-lg border border-white/10 flex-shrink-0" />
                        ) : (
                          <div className="w-14 h-14 bg-white/5 rounded-lg flex items-center justify-center text-white/20 flex-shrink-0">👕</div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-white truncate">{c.name}</p>
                            {!c.is_active && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">Unavailable</span>}
                          </div>
                          <p className="text-xs text-white/45 mt-0.5">
                            {c.base_price ? `₹${c.base_price} base · ` : ''}MOQ: {c.moq || 1} {c.print_type ? `· ${c.print_type}` : ''} · {c.publication_status || 'published'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePublish('customization', c)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${published ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/60'}`}
                          >
                            {published ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSoldOut('customization', c)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${!c.is_active ? 'bg-neon/15 text-neon' : 'bg-amber-500/15 text-amber-300'}`}
                          >
                            {!c.is_active ? 'Restore' : 'Mark Unavailable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem({ ...c, __type: 'customization' });
                              setComposerOpen(true);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem('customization', c)}
                            className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Store Pricing Slabs & Showcases */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-white/10">
                <div className="glass rounded-2xl p-5 border border-white/10 space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-neon">Bulk Pricing Slabs ({custPricing.length})</h3>
                  <form onSubmit={handleAddSlab} className="grid grid-cols-3 gap-2">
                    <input type="number" min="1" required placeholder="Min Qty *" value={slabForm.min_quantity} onChange={(e) => setSlabForm((s) => ({ ...s, min_quantity: e.target.value }))} className="input-alona text-xs" />
                    <input type="number" placeholder="Max Qty" value={slabForm.max_quantity} onChange={(e) => setSlabForm((s) => ({ ...s, max_quantity: e.target.value }))} className="input-alona text-xs" />
                    <div className="flex gap-1">
                      <input type="number" min="0" required placeholder="₹/pc *" value={slabForm.price_per_unit} onChange={(e) => setSlabForm((s) => ({ ...s, price_per_unit: e.target.value }))} className="input-alona text-xs flex-1 min-w-0" />
                      <button type="submit" disabled={savingExtra} className="px-3 py-1.5 bg-neon text-black font-bold text-xs rounded-lg">+</button>
                    </div>
                  </form>
                  <div className="space-y-2">
                    {custPricing.map((slab) => (
                      <div key={slab.id} className="flex justify-between items-center text-xs bg-white/5 rounded-lg px-3 py-2">
                        <span>{slab.min_quantity} – {slab.max_quantity ?? '∞'} pcs → <strong className="text-neon">₹{slab.price_per_unit}/pc</strong></span>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminMarketplaceAPI.deleteCustomization(slab.id, 'pricing');
                            await loadStoreCatalogue();
                          }}
                          className="text-red-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass rounded-2xl p-5 border border-white/10 space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">Showcase Portfolio ({custPosts.length})</h3>
                  <form onSubmit={handleAddPost} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input required placeholder="Showcase Title *" value={postForm.title} onChange={(e) => setPostForm((p) => ({ ...p, title: e.target.value }))} className="input-alona text-xs" />
                      <input type="number" placeholder="Starting ₹" value={postForm.price} onChange={(e) => setPostForm((p) => ({ ...p, price: e.target.value }))} className="input-alona text-xs" />
                    </div>
                    <input type="file" accept="image/*" onChange={(e) => setPostFile(e.target.files?.[0] || null)} className="text-[11px] text-white/60" />
                    <button type="submit" disabled={savingExtra} className="px-4 py-1.5 bg-white/10 hover:bg-neon hover:text-black text-xs font-bold rounded-lg transition-colors">
                      + Add Showcase
                    </button>
                  </form>
                  <div className="space-y-2">
                    {custPosts.map((post) => (
                      <div key={post.id} className="flex justify-between items-center text-xs bg-white/5 rounded-lg px-3 py-2">
                        <span className="truncate">{post.title} {post.price ? `· ₹${post.price}` : ''}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminMarketplaceAPI.deleteCustomization(post.id, 'post');
                            await loadStoreCatalogue();
                          }}
                          className="text-red-400 hover:underline ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
