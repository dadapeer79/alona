// ============================================
// WHOLESALE & MULTI-BRAND CATALOGUE (/wholesale)
// Enforces active-store visibility via /api/wholesale & saves B2B enquiries
// ============================================
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import { wholesaleAPI, enquiryAPI } from '../lib/api';
import { openWhatsApp } from '../lib/whatsapp';
import toast from 'react-hot-toast';

export default function WholesalePage() {
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedStoreId, setSelectedStoreId] = useState('all');

  const [enquiryProduct, setEnquiryProduct] = useState(null);
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [savedEnquiryWa, setSavedEnquiryWa] = useState(null);
  const [enquiryForm, setEnquiryForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    quantity: '',
    message: '',
  });

  useEffect(() => {
    wholesaleAPI.getAll()
      .then((res) => {
        if (res.data?.success) {
          setProducts(res.data.products || []);
          setStores(res.data.stores || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const brands = ['all', ...new Set(products.map((p) => p.brand).filter(Boolean))];
  const filtered = products.filter((p) => {
    const matchBrand = selectedBrand === 'all' || p.brand === selectedBrand;
    const matchStore = selectedStoreId === 'all' || p.store_id === selectedStoreId;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.brand?.toLowerCase().includes(q) ||
      p.store?.name?.toLowerCase().includes(q);
    return matchBrand && matchStore && matchSearch;
  });

  const handleWhatsAppEnquire = (product) => {
    setEnquiryProduct({ ...product, preferWhatsApp: true });
    setEnquiryForm((f) => ({
      ...f,
      quantity: String(product.moq || 10),
      message: f.message || `Wholesale WhatsApp enquiry for ${product.name}`,
    }));
  };

  const handleSaveEnquiry = async (e) => {
    e.preventDefault();
    if (!enquiryProduct) return;
    setSubmittingEnquiry(true);
    try {
      const res = await enquiryAPI.submit({
        store_id: enquiryProduct.store_id,
        wholesale_product_id: enquiryProduct.id,
        enquiry_type: 'wholesale',
        customer_name: enquiryForm.customer_name,
        customer_phone: enquiryForm.customer_phone,
        customer_email: enquiryForm.customer_email || undefined,
        quantity: enquiryForm.quantity ? Number(enquiryForm.quantity) : Number(enquiryProduct.moq || 1),
        specifications: {
          brand: enquiryProduct.brand,
          item_title: enquiryProduct.name,
          wholesale_price: enquiryProduct.wholesale_price,
          moq: enquiryProduct.moq,
        },
        message: enquiryForm.message || `Wholesale enquiry for ${enquiryProduct.name}`,
        channel: enquiryProduct.preferWhatsApp ? 'whatsapp' : 'web',
      });
      const preparedUrl = res.data?.whatsapp?.whatsappUrl || '';
      const ref = res.data?.enquiry?.enquiry_ref || 'saved';
      setSavedEnquiryWa({ ref, whatsappUrl: preparedUrl });
      if (preparedUrl) {
        const launch = await openWhatsApp({ whatsappUrl: preparedUrl });
        if (launch?.opened) {
          toast.success(`Wholesale enquiry ${ref} saved! Review & press SEND in WhatsApp.`);
        } else {
          toast.success(`Wholesale enquiry ${ref} saved! Click "Open WhatsApp" below to send.`);
        }
      } else {
        toast.success(`Wholesale enquiry logged (${ref})`);
      }
      setEnquiryForm({ customer_name: '', customer_phone: '', customer_email: '', quantity: '', message: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit enquiry');
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  return (
    <>
      <NextSeo
        title="Wholesale & Multi-Brand — ALONA LABEL"
        description="Verified multi-brand wholesale clothing and bulk apparel catalog at competitive prices."
      />
      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="text-center mb-12">
            <p className="text-neon text-xs tracking-[0.4em] uppercase mb-4">For Retailers & Boutiques</p>
            <h1 className="font-heading text-5xl md:text-7xl font-bold mb-4 uppercase tracking-wide">
              Wholesale <span className="text-neon">&</span> Multi-Brand
            </h1>
            <p className="text-white/60 max-w-2xl mx-auto text-lg">
              Source directly from ALONA Official and verified Indian manufacturers at competitive wholesale MOQ rates.
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 mb-8 items-center">
            <div className="flex items-center gap-2 glass rounded-full px-4 py-2 flex-1 min-w-[200px] max-w-xs">
              <svg className="w-4 h-4 text-white/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search brand, store or product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent text-white text-sm outline-none flex-1 placeholder:text-white/30"
              />
            </div>

            {stores.length > 0 && (
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="glass rounded-full px-4 py-2 text-xs text-white/80 bg-transparent outline-none cursor-pointer"
              >
                <option value="all" style={{ background: '#111' }}>All Verified Stores</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id} style={{ background: '#111' }}>{s.name}</option>
                ))}
              </select>
            )}

            <div className="flex gap-2 flex-wrap">
              {brands.map((brand) => (
                <button
                  key={brand}
                  onClick={() => setSelectedBrand(brand)}
                  className={`px-4 py-2 rounded-full text-xs tracking-wider uppercase transition-all ${
                    selectedBrand === brand ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                  }`}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[...Array(8)].map((_, i) => <div key={i} className="skeleton rounded-2xl h-80" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-white/30">
              <p className="text-5xl mb-4">📦</p>
              No wholesale products available right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filtered.map((product) => {
                const isSoldOut = product.stock !== undefined && product.stock !== null && Number(product.stock) <= 0;
                return (
                <div key={product.id} className="glass p-5 rounded-2xl border border-white/5 flex flex-col group hover:border-white/15 transition-all">
                  <div className="aspect-square bg-black/50 rounded-xl overflow-hidden mb-4 relative">
                    {(typeof product.images?.[0] === 'string' ? product.images[0] : product.images?.[0]?.url) ? (
                      <img
                        src={typeof product.images?.[0] === 'string' ? product.images[0] : product.images[0].url}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-4xl text-white/10">📦</div>
                    )}
                    <div className="absolute top-3 left-3 bg-black/80 backdrop-blur text-neon text-[10px] uppercase font-bold tracking-widest px-3 py-1 rounded-full border border-neon/20">
                      {product.brand}
                    </div>
                    {isSoldOut && (
                      <div className="absolute top-3 right-3 bg-red-500/90 text-white text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 rounded-full">
                        Sold Out
                      </div>
                    )}
                  </div>

                  {product.store && (
                    <Link
                      href={`/stores/${product.store.slug}`}
                      className="text-[11px] text-neon/80 hover:underline mb-1 truncate"
                    >
                      {product.store.is_alona_official ? '★ ALONA Official' : product.store.name}
                    </Link>
                  )}

                  <h3 className="font-bold text-lg mb-1 leading-tight">{product.name}</h3>
                  {product.description && <p className="text-xs text-white/40 mb-4 line-clamp-2 flex-1">{product.description}</p>}

                  <div className="mt-auto pt-4 border-t border-white/10 flex justify-between items-end mb-4">
                    <div>
                      <p className="text-[10px] text-white/40 uppercase tracking-widest">Wholesale Price</p>
                      <p className="font-bold text-xl text-neon">₹{product.wholesale_price}</p>
                      <p className="text-[10px] text-white/30">per piece</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-white/40 uppercase tracking-widest">Min Order</p>
                      <p className="font-bold text-lg">{product.moq}</p>
                      <p className="text-[10px] text-white/30">pieces</p>
                    </div>
                  </div>

                  {isSoldOut ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 bg-red-500/10 border border-red-500/25 text-red-400 font-bold uppercase tracking-wider text-[11px] rounded-xl cursor-not-allowed"
                    >
                      Sold Out
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEnquiryProduct(product);
                          setEnquiryForm((f) => ({ ...f, quantity: String(product.moq || 10) }));
                        }}
                        className="py-2.5 glass border border-white/15 hover:border-neon/40 font-bold uppercase tracking-wider text-[11px] rounded-xl transition-all"
                      >
                        Request Quote
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsAppEnquire(product)}
                        className="py-2.5 bg-white/5 hover:bg-neon hover:text-black font-bold uppercase tracking-wider text-[11px] rounded-xl transition-all"
                      >
                        WhatsApp
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Wholesale Quote Modal */}
      {enquiryProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setEnquiryProduct(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEnquiry}
            className="w-full max-w-md glass-dark rounded-2xl border border-white/15 p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] text-neon uppercase tracking-widest">Wholesale Quote Request</p>
                <h2 className="font-heading text-2xl text-white">{enquiryProduct.name}</h2>
                <p className="text-xs text-white/40">MOQ {enquiryProduct.moq} pcs • ₹{enquiryProduct.wholesale_price}/pc</p>
              </div>
              <button type="button" onClick={() => setEnquiryProduct(null)} className="text-white/40 hover:text-white">✕</button>
            </div>
            <input
              type="text"
              required
              placeholder="Business / Contact Name *"
              value={enquiryForm.customer_name}
              onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_name: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <input
              type="tel"
              required
              placeholder="Phone / WhatsApp *"
              value={enquiryForm.customer_phone}
              onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_phone: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Email (optional)"
                value={enquiryForm.customer_email}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_email: e.target.value }))}
                className="input-alona text-sm w-full"
              />
              <input
                type="number"
                min={enquiryProduct.moq || 1}
                placeholder={`Qty (min ${enquiryProduct.moq || 1})`}
                value={enquiryForm.quantity}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, quantity: e.target.value }))}
                className="input-alona text-sm w-full"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Delivery city, size ratio, or GST billing notes..."
              value={enquiryForm.message}
              onChange={(e) => setEnquiryForm((f) => ({ ...f, message: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            {savedEnquiryWa ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-xs">
                <p className="text-emerald-200">
                  Saved ({savedEnquiryWa.ref}). Open WhatsApp and manually press Send to share with ALONA LABEL.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedEnquiryWa(null);
                      setEnquiryProduct(null);
                    }}
                    className="px-3 py-1.5 rounded border border-white/15 text-white/70"
                  >
                    Done
                  </button>
                  {savedEnquiryWa.whatsappUrl && (
                    <a
                      href={savedEnquiryWa.whatsappUrl}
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
                disabled={submittingEnquiry}
                className="w-full py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl disabled:opacity-50"
              >
                {submittingEnquiry ? 'SAVING...' : 'SAVE & OPEN WHATSAPP'}
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
