// ============================================
// CUSTOMIZATION & PRINT STUDIO (/customization)
// Backed by /api/customization + /api/enquiries
// ============================================
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { NextSeo } from 'next-seo';
import { customizationAPI, enquiryAPI } from '../lib/api';
import { openWhatsApp } from '../lib/whatsapp';
import toast from 'react-hot-toast';

export default function CustomizationPage() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [pricing, setPricing] = useState([]);
  const [posts, setPosts] = useState([]);
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);

  const [form, setForm] = useState({
    quantity: 10,
    size: '',
    color: '',
    customText: '',
    notes: '',
    customerName: '',
    customerPhone: '',
    referenceImageUrl: '',
  });
  const [uploadingRefImg, setUploadingRefImg] = useState(false);
  const [savedMainWa, setSavedMainWa] = useState(null); // { ref, whatsappUrl }

  const uploadCustomReferenceFile = async (file, onSuccess) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Reference image must be 5 MB or smaller.');
      return;
    }
    setUploadingRefImg(true);
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      const res = await enquiryAPI.uploadReference({
        fileName: file.name,
        contentType: file.type,
        dataBase64,
      });
      if (res.data?.publicUrl) {
        onSuccess(res.data.publicUrl);
        toast.success('Reference image uploaded and attached to your request!');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not upload reference image');
    } finally {
      setUploadingRefImg(false);
    }
  };

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.store_id) {
      setSelectedStoreId(String(router.query.store_id));
    }
  }, [router.isReady, router.query.store_id]);

  useEffect(() => {
    setLoading(true);
    const params = selectedStoreId !== 'all' ? { store_id: selectedStoreId } : undefined;
    customizationAPI.getAll(params)
      .then((res) => {
        if (res.data?.success) {
          setProducts(res.data.products || []);
          setPricing(res.data.pricing || []);
          setPosts(res.data.posts || []);
          setStores(res.data.stores || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedStoreId]);

  const activePricing = selectedProduct?.store_id
    ? pricing.filter((p) => p.store_id === selectedProduct.store_id)
    : pricing;

  const getPriceForQty = (qty) => {
    const pool = activePricing.length > 0 ? activePricing : pricing;
    const slab = pool.find((p) => qty >= p.min_quantity && (p.max_quantity === null || qty <= p.max_quantity));
    return slab ? slab.price_per_unit : null;
  };

  const [quickEnquiryTarget, setQuickEnquiryTarget] = useState(null); // { mode: 'product'|'post', item }
  const [quickEnquiryForm, setQuickEnquiryForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    quantity: '50',
    message: '',
    reference_image_url: '',
  });
  const [submittingQuick, setSubmittingQuick] = useState(false);
  const [savedQuickWa, setSavedQuickWa] = useState(null);

  const unitPrice = getPriceForQty(form.quantity);
  const totalPrice = unitPrice ? unitPrice * form.quantity : null;

  const handleSaveEnquiryAndWhatsApp = async (openWa = false) => {
    if (!selectedProduct) return;

    const phoneDigits = form.customerPhone.replace(/\D/g, '');
    if (!form.customerName.trim() || phoneDigits.length < 10) {
      toast.error('Please enter your name and valid 10-digit WhatsApp/phone number first so your enquiry is saved.');
      return;
    }

    setSubmittingEnquiry(true);
    try {
      const res = await enquiryAPI.submit({
        store_id: selectedProduct.store_id,
        customization_product_id: selectedProduct.id,
        enquiry_type: 'customization',
        customer_name: form.customerName.trim(),
        customer_phone: form.customerPhone.trim(),
        quantity: form.quantity,
        specifications: {
          item_title: selectedProduct.name,
          product_name: selectedProduct.name,
          size_breakdown: form.size,
          color: form.color,
          print_type: form.customText,
          estimated_unit_price: unitPrice,
          estimated_total: totalPrice,
          reference_image_url: form.referenceImageUrl || undefined,
        },
        message: form.notes || `Custom order enquiry for ${selectedProduct.name}`,
        channel: openWa ? 'whatsapp' : 'web',
      });
      const savedRef = res.data?.enquiry?.enquiry_ref || 'submitted';
      const preparedUrl = res.data?.whatsapp?.whatsappUrl || '';
      setSavedMainWa({ ref: savedRef, whatsappUrl: preparedUrl });

      if (openWa && preparedUrl) {
        const launch = await openWhatsApp({ whatsappUrl: preparedUrl });
        if (launch?.opened) {
          toast.success(`Custom enquiry ${savedRef} saved! Review & press SEND in WhatsApp.`);
        } else {
          toast.success(`Custom enquiry ${savedRef} saved! Click "Open WhatsApp" below to send.`);
        }
      } else {
        toast.success(`Custom order request saved (${savedRef}). Use Open WhatsApp below anytime to chat!`);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save custom enquiry. Please check your details.');
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  const handleEnquire = (product) => {
    setSavedQuickWa(null);
    setQuickEnquiryTarget({ mode: 'product', item: product });
    setQuickEnquiryForm((f) => ({
      ...f,
      message: `Interested in customizing ${product.name}`,
    }));
  };

  const handlePostEnquire = (post) => {
    setSavedQuickWa(null);
    setQuickEnquiryTarget({ mode: 'post', item: post });
    setQuickEnquiryForm((f) => ({
      ...f,
      message: `Enquiry about custom creation reference: ${post.title}`,
    }));
  };

  const handleSubmitQuickEnquiry = async (e) => {
    e.preventDefault();
    if (!quickEnquiryTarget?.item) return;
    const { mode, item } = quickEnquiryTarget;
    setSubmittingQuick(true);
    try {
      const res = await enquiryAPI.submit({
        store_id: item.store_id || item.store?.id || undefined,
        customization_product_id: mode === 'product' ? item.id : undefined,
        enquiry_type: 'customization',
        customer_name: quickEnquiryForm.customer_name,
        customer_phone: quickEnquiryForm.customer_phone,
        customer_email: quickEnquiryForm.customer_email || undefined,
        quantity: quickEnquiryForm.quantity ? Number(quickEnquiryForm.quantity) : undefined,
        specifications: {
          item_title: item.name || item.title,
          reference_type: mode,
          reference_post_id: mode === 'post' ? item.id : undefined,
          reference_image_url: quickEnquiryForm.reference_image_url || undefined,
        },
        message: quickEnquiryForm.message,
        channel: 'whatsapp',
      });
      const ref = res.data?.enquiry?.enquiry_ref || 'saved';
      const preparedUrl = res.data?.whatsapp?.whatsappUrl || '';
      setSavedQuickWa({ ref, whatsappUrl: preparedUrl });
      if (preparedUrl) {
        await openWhatsApp({ whatsappUrl: preparedUrl });
        toast.success(`Enquiry ${ref} saved! Please press SEND in WhatsApp.`);
      } else {
        toast.success(`Customization enquiry saved (${ref})`);
      }
      setQuickEnquiryForm({ customer_name: '', customer_phone: '', customer_email: '', quantity: '50', message: '', reference_image_url: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save enquiry');
    } finally {
      setSubmittingQuick(false);
    }
  };

  return (
    <>
      <NextSeo
        title="Custom Apparel & Print Labs — ALONA LABEL"
        description="Customize blanks with verified Indian print labs. Puff print, DTF, screen print & embroidery bulk pricing."
      />
      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="text-center mb-12">
            <p className="text-neon text-xs tracking-[0.4em] uppercase mb-4">Verified Print Labs</p>
            <h1 className="font-heading text-5xl md:text-7xl font-bold mb-4 uppercase tracking-wide">
              Custom <span className="text-neon">Apparel</span>
            </h1>
            <p className="text-white/60 max-w-2xl mx-auto text-lg">
              Choose premium blanks, configure bulk print specs, and connect with verified customization studios across the ALONA network.
            </p>
          </div>

          {/* Store filter bar */}
          {stores.length > 1 && (
            <div className="flex flex-wrap justify-center gap-2 mb-10">
              <button
                type="button"
                onClick={() => setSelectedStoreId('all')}
                className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider transition-all ${
                  selectedStoreId === 'all' ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                }`}
              >
                All Print Labs
              </button>
              {stores.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStoreId(s.id)}
                  className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider transition-all ${
                    selectedStoreId === s.id ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-10 h-10 border-4 border-neon border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
              {/* Products */}
              <div className="lg:col-span-2 space-y-8">
                <h2 className="font-heading text-2xl font-bold tracking-widest uppercase text-white/80">Choose Your Base</h2>
                {products.length === 0 ? (
                  <div className="text-center py-20 text-white/30">No customization products available right now. Check back soon.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {products.map((product) => (
                      <div
                        key={product.id}
                        onClick={() => setSelectedProduct(product)}
                        className={`glass p-5 rounded-2xl border cursor-pointer transition-all ${
                          selectedProduct?.id === product.id ? 'border-neon shadow-[0_0_20px_rgba(200,255,0,0.15)]' : 'border-white/5 hover:border-white/20'
                        }`}
                      >
                        <div className="aspect-[4/3] bg-black/50 rounded-xl overflow-hidden mb-4">
                          {(typeof product.images?.[0] === 'string' ? product.images[0] : product.images?.[0]?.url) ? (
                            <img
                              src={typeof product.images?.[0] === 'string' ? product.images[0] : product.images[0].url}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20 text-3xl">👕</div>
                          )}
                        </div>
                        {product.store && (
                          <Link
                            href={`/stores/${product.store.slug}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[11px] text-neon/80 hover:underline block mb-1"
                          >
                            {product.store.is_alona_official ? '★ ALONA Official' : product.store.name}
                          </Link>
                        )}
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-lg">{product.name}</h3>
                          {selectedProduct?.id === product.id && <span className="text-neon text-xs font-bold">SELECTED ✓</span>}
                        </div>
                        <p className="text-sm text-white/50 mt-1">{product.description}</p>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleEnquire(product); }}
                          className="mt-4 w-full py-2.5 border border-white/10 rounded-xl text-sm text-white/60 hover:text-white hover:border-neon/50 transition-all"
                        >
                          Quick Enquire on WhatsApp
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Order form */}
                {selectedProduct && (
                  <div className="glass border border-neon/20 rounded-2xl p-6 space-y-4">
                    <h3 className="font-bold text-xl">Configure: {selectedProduct.name}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Your Name *</label>
                        <input
                          value={form.customerName}
                          onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
                          className="input-alona mt-1"
                          placeholder="Full name"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Phone / WhatsApp *</label>
                        <input
                          value={form.customerPhone}
                          onChange={(e) => setForm((f) => ({ ...f, customerPhone: e.target.value }))}
                          className="input-alona mt-1"
                          placeholder="10-digit number"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Quantity *</label>
                        <input
                          type="number"
                          min="1"
                          value={form.quantity}
                          onChange={(e) => setForm((f) => ({ ...f, quantity: parseInt(e.target.value, 10) || 1 }))}
                          className="input-alona mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Color</label>
                        <input
                          value={form.color}
                          onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                          className="input-alona mt-1"
                          placeholder="White, Jet Black..."
                        />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Size Breakdown</label>
                        <input
                          value={form.size}
                          onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
                          className="input-alona mt-1"
                          placeholder="S×2, M×5, L×3..."
                        />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Print Type / Placement</label>
                        <input
                          value={form.customText}
                          onChange={(e) => setForm((f) => ({ ...f, customText: e.target.value }))}
                          className="input-alona mt-1"
                          placeholder="Puff print, Glow, Embroidery..."
                        />
                      </div>
                    </div>
                    <textarea
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                      rows={2}
                      className="input-alona resize-none"
                      placeholder="Artwork specs or extra requirements..."
                    />

                    {/* Reference Image Upload */}
                    <div className="bg-black/35 border border-white/10 rounded-xl p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-white/70 font-medium">Upload Artwork / Reference Image (Optional)</span>
                        <label className="px-3 py-1.5 rounded-lg border border-neon/40 text-neon text-xs font-semibold cursor-pointer hover:bg-neon/10">
                          {uploadingRefImg ? 'Uploading...' : (form.referenceImageUrl ? 'Replace Image' : 'Choose Image')}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            className="hidden"
                            disabled={uploadingRefImg}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                uploadCustomReferenceFile(file, (url) => setForm((f) => ({ ...f, referenceImageUrl: url })));
                              }
                            }}
                          />
                        </label>
                      </div>
                      {form.referenceImageUrl && (
                        <div className="flex items-center gap-3">
                          <img src={form.referenceImageUrl} alt="Custom reference preview" className="w-14 h-14 object-cover rounded-lg border border-white/15" />
                          <div className="text-[11px] text-white/60 min-w-0 flex-1">
                            <p className="text-emerald-300 font-semibold">Reference image saved &amp; linked</p>
                            <p className="truncate">{form.referenceImageUrl}</p>
                            <p className="text-white/45 mt-0.5">Tip: WhatsApp links include this URL; you can also attach raw artwork files manually in WhatsApp before sending.</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {unitPrice && (
                      <div className="bg-neon/10 border border-neon/20 rounded-xl p-4 flex justify-between items-center">
                        <div>
                          <p className="text-xs text-white/50">Estimated for {form.quantity} pcs:</p>
                          <p className="font-bold text-neon text-2xl">₹{totalPrice?.toLocaleString()}</p>
                        </div>
                        <p className="text-sm text-white/50">₹{unitPrice}/pc</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={submittingEnquiry}
                        onClick={() => handleSaveEnquiryAndWhatsApp(false)}
                        className="w-full py-3.5 glass border border-neon/40 text-neon rounded-xl font-bold uppercase tracking-widest text-xs hover:bg-neon/10 transition-all disabled:opacity-50"
                      >
                        {submittingEnquiry ? 'SAVING...' : 'Save Request Only'}
                      </button>
                      <button
                        type="button"
                        disabled={submittingEnquiry}
                        onClick={() => handleSaveEnquiryAndWhatsApp(true)}
                        className="w-full py-3.5 gradient-neon rounded-xl text-black font-bold uppercase tracking-widest text-xs hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all disabled:opacity-50"
                      >
                        {submittingEnquiry ? 'SAVING...' : 'Save & Open WhatsApp'}
                      </button>
                    </div>

                    {savedMainWa && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-emerald-200">
                          Saved ({savedMainWa.ref}). Open WhatsApp and press Send to complete your enquiry.
                        </span>
                        {savedMainWa.whatsappUrl && (
                          <a
                            href={savedMainWa.whatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-neon text-black font-bold uppercase tracking-wider"
                          >
                            Open WhatsApp ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pricing Sidebar */}
              <div className="glass p-8 rounded-2xl border border-white/5 h-fit sticky top-28">
                <h3 className="text-2xl font-bold mb-6 font-heading tracking-widest text-neon uppercase">Bulk Pricing</h3>
                <div className="space-y-0">
                  {(activePricing.length > 0 ? activePricing : pricing).length > 0 ? (
                    (activePricing.length > 0 ? activePricing : pricing).map((slab, i, arr) => (
                      <div key={slab.id} className={`flex justify-between items-center py-4 ${i < arr.length - 1 ? 'border-b border-white/10' : ''}`}>
                        <div>
                          <span className="font-bold">{slab.min_quantity}</span>
                          <span className="text-white/40"> – </span>
                          <span className="font-bold">{slab.max_quantity ?? '∞'} pcs</span>
                        </div>
                        <span className="text-neon font-bold text-lg">₹{slab.price_per_unit}/pc</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-white/40 text-sm text-center py-4">Pricing slabs will be updated soon.</p>
                  )}
                </div>

                <div className="mt-8 p-4 bg-neon/10 rounded-xl border border-neon/20">
                  <p className="text-sm text-white/80 leading-relaxed text-center">
                    Need a bulk custom order?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedProduct) {
                          handleEnquire(selectedProduct);
                        } else if (products[0]) {
                          handleEnquire(products[0]);
                        } else {
                          setQuickEnquiryTarget({
                            mode: 'post',
                            item: { title: 'Custom Bulk Printing Enquiry' },
                          });
                        }
                      }}
                      className="text-neon font-bold hover:underline"
                    >
                      Request Callback &amp; WhatsApp Alert
                    </button>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Portfolio Section */}
          {!loading && posts.length > 0 && (
            <div className="mt-28">
              <div className="text-center mb-12">
                <h2 className="font-heading text-4xl font-bold uppercase tracking-wide">Past Custom Creations</h2>
                <p className="text-white/60 mt-4">Get inspired by verified custom runs produced across our studios.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {posts.map((post) => (
                  <div key={post.id} className="glass border border-white/10 rounded-2xl overflow-hidden flex flex-col hover:border-neon/30 transition-colors group">
                    <div className="aspect-[4/5] bg-white/5 relative overflow-hidden">
                      {post.image_url ? (
                        <img src={post.image_url} alt={post.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">No Image</div>
                      )}
                    </div>
                    <div className="p-6 flex-1 flex flex-col">
                      {post.store && (
                        <Link href={`/stores/${post.store.slug}`} className="text-[11px] text-neon/80 hover:underline mb-1">
                          {post.store.name}
                        </Link>
                      )}
                      <h3 className="font-bold text-xl leading-tight mb-2">{post.title}</h3>
                      {post.price && <p className="text-neon font-bold mb-3">Starting from ₹{post.price}</p>}
                      <p className="text-sm text-white/60 mb-6 flex-1">{post.description}</p>
                      <button
                        type="button"
                        onClick={() => handlePostEnquire(post)}
                        className="w-full py-3 border border-neon/50 text-neon rounded-xl font-bold tracking-wider hover:bg-neon hover:text-black transition-all"
                      >
                        CONTACT FOR CUSTOMIZATION
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Customization Enquiry Modal (saves to DB + dispatches server WhatsApp alert) */}
      {quickEnquiryTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setQuickEnquiryTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitQuickEnquiry}
            className="w-full max-w-md glass-dark rounded-2xl border border-white/15 p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] text-neon uppercase tracking-widest">Customization Enquiry</p>
                <h2 className="font-heading text-2xl text-white">
                  {quickEnquiryTarget.item?.name || quickEnquiryTarget.item?.title}
                </h2>
              </div>
              <button type="button" onClick={() => setQuickEnquiryTarget(null)} className="text-white/40 hover:text-white">✕</button>
            </div>
            <input
              type="text"
              required
              placeholder="Your Name *"
              value={quickEnquiryForm.customer_name}
              onChange={(e) => setQuickEnquiryForm((f) => ({ ...f, customer_name: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <input
              type="tel"
              required
              placeholder="Phone / WhatsApp *"
              value={quickEnquiryForm.customer_phone}
              onChange={(e) => setQuickEnquiryForm((f) => ({ ...f, customer_phone: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Email (optional)"
                value={quickEnquiryForm.customer_email}
                onChange={(e) => setQuickEnquiryForm((f) => ({ ...f, customer_email: e.target.value }))}
                className="input-alona text-sm w-full"
              />
              <input
                type="number"
                min="1"
                placeholder="Quantity"
                value={quickEnquiryForm.quantity}
                onChange={(e) => setQuickEnquiryForm((f) => ({ ...f, quantity: e.target.value }))}
                className="input-alona text-sm w-full"
              />
            </div>
            <textarea
              rows={3}
              required
              placeholder="Print technique, size breakdown, fabric, or artwork notes..."
              value={quickEnquiryForm.message}
              onChange={(e) => setQuickEnquiryForm((f) => ({ ...f, message: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <div className="bg-black/40 border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-white/60 truncate">
                {quickEnquiryForm.reference_image_url ? 'Reference image attached ✓' : 'Reference image (optional)'}
              </span>
              <label className="px-3 py-1 rounded border border-neon/40 text-neon cursor-pointer hover:bg-neon/10 flex-shrink-0">
                {uploadingRefImg ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  disabled={uploadingRefImg}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      uploadCustomReferenceFile(file, (url) => setQuickEnquiryForm((f) => ({ ...f, reference_image_url: url })));
                    }
                  }}
                />
              </label>
            </div>
            {savedQuickWa ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-xs">
                <p className="text-emerald-200">
                  Saved ({savedQuickWa.ref}). Open WhatsApp and manually press Send to share with ALONA LABEL.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedQuickWa(null);
                      setQuickEnquiryTarget(null);
                    }}
                    className="px-3 py-1.5 rounded border border-white/15 text-white/70"
                  >
                    Done
                  </button>
                  {savedQuickWa.whatsappUrl && (
                    <a
                      href={savedQuickWa.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-1.5 rounded gradient-neon text-black font-bold"
                    >
                      Open WhatsApp ↗
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submittingQuick}
                className="w-full py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl disabled:opacity-50"
              >
                {submittingQuick ? 'SAVING...' : 'SAVE & OPEN WHATSAPP'}
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
