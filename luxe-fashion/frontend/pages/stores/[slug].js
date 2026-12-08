// ============================================
// INDIVIDUAL STOREFRONT PAGE (/stores/[slug])
// ============================================
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import ProductCard from '../../components/product/ProductCard';
import { storeAPI, enquiryAPI } from '../../lib/api';
import { openWhatsApp } from '../../lib/whatsapp';
import toast from 'react-hot-toast';

export default function StorefrontPage() {
  const router = useRouter();
  const { slug } = router.query;

  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [wholesale, setWholesale] = useState([]);
  const [customization, setCustomization] = useState({ products: [], pricing: [], posts: [] });
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [activeTab, setActiveTab] = useState('retail');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Store enquiry modal
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [savedStoreWa, setSavedStoreWa] = useState(null);
  const [enquiryForm, setEnquiryForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    enquiry_type: 'retail',
    wholesale_product_id: '',
    quantity: '',
    message: '',
  });

  useEffect(() => {
    if (!router.isReady || !slug) return;
    setLoading(true);
    setNotFound(false);

    storeAPI.getBySlug(slug)
      .then((res) => {
        if (!res.data?.success || !res.data?.store) {
          setNotFound(true);
          return;
        }
        const nextProducts = res.data.products || [];
        const nextWholesale = res.data.wholesale || [];
        const nextCustom = res.data.customization || { products: [], pricing: [], posts: [] };
        setStore(res.data.store);
        setProducts(nextProducts);
        setWholesale(nextWholesale);
        setCustomization(nextCustom);

        const hasCustomContent = (nextCustom.products?.length || 0) > 0 || (nextCustom.posts?.length || 0) > 0;
        if (nextProducts.length > 0) setActiveTab('retail');
        else if (nextWholesale.length > 0) setActiveTab('wholesale');
        else if (hasCustomContent) setActiveTab('customization');
        else setActiveTab(null);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [router.isReady, slug]);

  const hasRetail = products.length > 0;
  const hasWholesale = wholesale.length > 0;
  const hasCustomization = customization.products.length > 0 || customization.posts.length > 0;

  const categories = ['all', ...new Set(products.map((p) => p.category).filter(Boolean))];
  const filteredProducts = products.filter((p) => {
    const matchCat = categoryFilter === 'all' || p.category?.toLowerCase() === categoryFilter.toLowerCase();
    const q = search.trim().toLowerCase();
    const matchQ = !q || p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q) || p.fabric?.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const handleSubmitEnquiry = async (e) => {
    e.preventDefault();
    if (!store) return;
    setSubmittingEnquiry(true);
    try {
      const res = await enquiryAPI.submit({
        store_id: store.id,
        enquiry_type: enquiryForm.enquiry_type,
        wholesale_product_id: enquiryForm.wholesale_product_id || undefined,
        customer_name: enquiryForm.customer_name,
        customer_phone: enquiryForm.customer_phone,
        customer_email: enquiryForm.customer_email || undefined,
        quantity: enquiryForm.quantity ? Number(enquiryForm.quantity) : undefined,
        message: enquiryForm.message,
        channel: 'web',
      });
      const preparedUrl = res.data?.whatsapp?.whatsappUrl || '';
      const ref = res.data?.enquiry?.enquiry_ref || 'submitted';
      setSavedStoreWa({ ref, whatsappUrl: preparedUrl });
      if (preparedUrl) {
        const launch = await openWhatsApp({ whatsappUrl: preparedUrl });
        if (launch?.opened) {
          toast.success(`Enquiry ${ref} saved! Please press SEND inside WhatsApp.`);
        } else {
          toast.success(`Enquiry ${ref} saved! Click "Open WhatsApp" below to send.`);
        }
      } else {
        toast.success(`Enquiry saved (${ref})`);
      }
      setEnquiryForm({ customer_name: '', customer_phone: '', customer_email: '', enquiry_type: 'retail', wholesale_product_id: '', quantity: '', message: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit enquiry');
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  if (loading) {
    return (
      <div className="pt-28 min-h-screen max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="skeleton h-60 rounded-2xl" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          {[...Array(8)].map((_, i) => <div key={i} className="skeleton aspect-[3/4] rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (notFound || !store) {
    return (
      <div className="pt-28 min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <p className="text-5xl mb-4">🏬</p>
        <h1 className="font-heading text-4xl mb-2">Store Unavailable</h1>
        <p className="text-white/50 text-sm mb-6">This store may be paused, unverified, or no longer active on ALONA.</p>
        <Link href="/stores" className="gradient-neon text-black font-bold text-xs tracking-widest uppercase px-6 py-3">
          Browse Verified Stores
        </Link>
      </div>
    );
  }

  return (
    <>
      <NextSeo
        title={`${store.name} — ALONA Marketplace Storefront`}
        description={store.description || `Shop verified drops from ${store.name} on ALONA LABEL.`}
      />

      <div className="pt-20 min-h-screen">
        {/* Store Banner Header */}
        <div className="relative border-b border-white/10 bg-[#0d0d0d]">
          <div className="h-44 sm:h-64 relative overflow-hidden">
            {store.banner_url ? (
              <img src={store.banner_url} alt={store.name} className="w-full h-full object-cover opacity-55" />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-black via-[#171c0a] to-black flex items-center justify-center">
                <span className="font-heading text-6xl sm:text-8xl tracking-[0.25em] text-white/[0.06]">{store.name}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-black/40 to-transparent" />
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 -mt-12 relative z-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="flex items-end gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-black border-2 border-white/15 overflow-hidden flex items-center justify-center flex-shrink-0 shadow-2xl">
                  {store.logo_url ? (
                    <img src={store.logo_url} alt={store.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="font-heading text-3xl text-neon">{store.name?.slice(0, 2)}</span>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    {store.is_alona_official && (
                      <span className="bg-neon text-black text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        ★ ALONA Official
                      </span>
                    )}
                    {store.is_verified && (
                      <span className="bg-white/10 text-neon border border-neon/30 text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        ✓ Verified Store
                      </span>
                    )}
                    <span className="text-xs font-mono text-white/40">{store.store_code}</span>
                  </div>
                  <h1 className="font-heading text-4xl sm:text-5xl text-white tracking-wide">{store.name}</h1>
                  <p className="text-sm text-white/50 mt-0.5">
                    {[store.city, store.state].filter(Boolean).join(', ') || 'India'} • Pan-India Marketplace Shipping
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                {store.website_url && (
                  <a
                    href={store.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 glass border border-white/15 hover:border-neon/40 text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
                  >
                    Visit Website ↗
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(true)}
                  className="px-5 py-3 glass border border-white/15 hover:border-neon/40 text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
                >
                  Send Store Enquiry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnquiryForm((f) => ({
                      ...f,
                      message: f.message || `Concierge enquiry for store ${store.name} (${store.store_code}).`,
                    }));
                    setEnquiryOpen(true);
                  }}
                  className="px-5 py-3 gradient-neon text-black text-xs font-bold uppercase tracking-widest rounded-xl hover:shadow-[0_0_20px_rgba(200,255,0,0.3)] transition-all"
                >
                  WhatsApp Concierge
                </button>
              </div>
            </div>

            {store.description && (
              <p className="text-white/60 text-sm max-w-3xl mt-4 leading-relaxed">{store.description}</p>
            )}
          </div>
        </div>

        {/* Store Catalog Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          {(hasRetail || hasWholesale || hasCustomization) ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-white/10">
                <div className="flex gap-2 flex-wrap">
                  {hasRetail && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('retail')}
                      className={`px-5 py-2.5 rounded-full text-xs uppercase tracking-widest transition-all ${
                        activeTab === 'retail' ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                      }`}
                    >
                      Retail ({products.length})
                    </button>
                  )}
                  {hasWholesale && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('wholesale')}
                      className={`px-5 py-2.5 rounded-full text-xs uppercase tracking-widest transition-all ${
                        activeTab === 'wholesale' ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                      }`}
                    >
                      Wholesale ({wholesale.length})
                    </button>
                  )}
                  {hasCustomization && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('customization')}
                      className={`px-5 py-2.5 rounded-full text-xs uppercase tracking-widest transition-all ${
                        activeTab === 'customization' ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                      }`}
                    >
                      Custom Print ({customization.products.length})
                    </button>
                  )}
                </div>

                {activeTab === 'retail' && hasRetail && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Search this store..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="bg-white/5 border border-white/10 rounded-full px-4 py-2 text-xs text-white outline-none focus:border-neon"
                    />
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-3 py-1.5 rounded-full text-[11px] uppercase tracking-wider ${
                          categoryFilter === cat ? 'bg-white/20 text-white font-semibold' : 'text-white/40 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Retail Tab */}
              {activeTab === 'retail' && hasRetail && (
                filteredProducts.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
                    {filteredProducts.map((product, i) => (
                      <ProductCard key={product.id} product={{ ...product, _id: product.id }} index={i} />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-20 text-white/40">No matching retail products in this store.</div>
                )
              )}

              {/* Wholesale Tab */}
              {activeTab === 'wholesale' && hasWholesale && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {wholesale.map((item) => {
                    const isSoldOut = item.stock !== undefined && item.stock !== null && Number(item.stock) <= 0;
                    return (
                      <div key={item.id} className="glass p-5 rounded-2xl border border-white/10 flex flex-col">
                        <div className="aspect-square bg-black/50 rounded-xl overflow-hidden mb-4 relative">
                          {item.images?.[0] ? (
                            <img src={item.images[0]} alt={item.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20 text-3xl">📦</div>
                          )}
                          {isSoldOut && (
                            <div className="absolute top-3 right-3 bg-red-500/90 text-white text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full">
                              Sold Out
                            </div>
                          )}
                        </div>
                        <h3 className="font-bold text-lg text-white">{item.name}</h3>
                        {item.description && <p className="text-xs text-white/45 mt-1 mb-3 line-clamp-2">{item.description}</p>}
                        <div className="mt-auto pt-3 border-t border-white/10 flex justify-between items-center mb-3">
                          <span className="text-neon font-bold text-lg">₹{item.wholesale_price}/pc</span>
                          <span className="text-xs text-white/50">MOQ {item.moq}</span>
                        </div>
                        {isSoldOut ? (
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-bold uppercase tracking-widest rounded-xl cursor-not-allowed"
                          >
                            Sold Out
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEnquiryForm((f) => ({
                                ...f,
                                enquiry_type: 'wholesale',
                                wholesale_product_id: item.id,
                                quantity: String(item.moq || 10),
                                message: `Wholesale enquiry for ${item.name} (MOQ ${item.moq}, ₹${item.wholesale_price}/pc).`,
                              }));
                              setEnquiryOpen(true);
                            }}
                            className="w-full py-2.5 bg-white/5 hover:bg-neon hover:text-black text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
                          >
                            Enquire Bulk
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Customization Tab */}
              {activeTab === 'customization' && hasCustomization && (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {customization.products.map((item) => (
                      <div key={item.id} className="glass p-5 rounded-2xl border border-white/10 flex flex-col">
                        <div className="aspect-[4/3] bg-black/50 rounded-xl overflow-hidden mb-4">
                          {item.images?.[0] ? (
                            <img src={item.images[0]} alt={item.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20 text-3xl">👕</div>
                          )}
                        </div>
                        <h3 className="font-bold text-lg text-white">{item.name}</h3>
                        <p className="text-xs text-white/50 mt-1 flex-1">{item.description}</p>
                        {Number(item.base_price) > 0 && (
                          <p className="text-xs text-neon font-bold mt-3">Starting ₹{item.base_price} · MOQ {item.moq || 1}</p>
                        )}
                        <Link
                          href={`/customization?store_id=${store.id}`}
                          className="mt-4 w-full py-2.5 text-center border border-neon/40 text-neon hover:bg-neon hover:text-black text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
                        >
                          Configure Custom Order
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-20 text-white/40 glass rounded-2xl border border-white/10">
              <p className="text-3xl mb-3">🏪</p>
              Catalogue coming soon for this store.
            </div>
          )}
        </div>
      </div>

      {/* Store Enquiry Modal */}
      {enquiryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setEnquiryOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitEnquiry}
            className="w-full max-w-lg glass-dark rounded-2xl border border-white/15 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-neon uppercase tracking-widest">Direct Store Enquiry</p>
                <h2 className="font-heading text-2xl text-white">{store.name}</h2>
              </div>
              <button type="button" onClick={() => setEnquiryOpen(false)} className="text-white/40 hover:text-white">✕</button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Your Name *"
                required
                value={enquiryForm.customer_name}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_name: e.target.value }))}
                className="input-alona text-sm"
              />
              <input
                type="tel"
                placeholder="Phone / WhatsApp *"
                required
                value={enquiryForm.customer_phone}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_phone: e.target.value }))}
                className="input-alona text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Email (optional)"
                value={enquiryForm.customer_email}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, customer_email: e.target.value }))}
                className="input-alona text-sm"
              />
              <select
                value={enquiryForm.enquiry_type}
                onChange={(e) => setEnquiryForm((f) => ({ ...f, enquiry_type: e.target.value }))}
                className="input-alona text-sm"
              >
                <option value="retail">Retail Product Enquiry</option>
                <option value="wholesale">Wholesale / Bulk Order</option>
                <option value="customization">Custom Print / OEM</option>
                <option value="general">General Question</option>
              </select>
            </div>

            <input
              type="number"
              min="1"
              placeholder="Estimated Quantity (optional)"
              value={enquiryForm.quantity}
              onChange={(e) => setEnquiryForm((f) => ({ ...f, quantity: e.target.value }))}
              className="input-alona text-sm w-full"
            />

            <textarea
              rows={3}
              required
              placeholder="Describe sizes, fabric, delivery city, or product requirement..."
              value={enquiryForm.message}
              onChange={(e) => setEnquiryForm((f) => ({ ...f, message: e.target.value }))}
              className="input-alona text-sm w-full"
            />

            {savedStoreWa ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-xs">
                <p className="text-emerald-200">
                  Saved ({savedStoreWa.ref}). Open WhatsApp and manually press Send to share with ALONA LABEL.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedStoreWa(null);
                      setEnquiryOpen(false);
                    }}
                    className="px-3 py-1.5 rounded border border-white/15 text-white/70"
                  >
                    Done
                  </button>
                  {savedStoreWa.whatsappUrl && (
                    <a
                      href={savedStoreWa.whatsappUrl}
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
