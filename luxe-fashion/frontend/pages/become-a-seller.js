// ============================================
// BECOME A SELLER (/become-a-seller)
// Public application form persisted via trusted /api/seller-applications
// ============================================
import { useState } from 'react';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import { motion } from 'framer-motion';
import { sellerApplicationAPI } from '../lib/api';
import { openWhatsApp } from '../lib/whatsapp';
import toast from 'react-hot-toast';

const CATEGORY_OPTIONS = [
  'Streetwear',
  'Oversized Tees',
  'Hoodies & Fleece',
  'Cargo & Bottoms',
  'Outerwear',
  'Accessories',
  'Wholesale / Bulk',
  'Custom Printing Lab',
];

export default function BecomeASellerPage() {
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);
  const [showWaPreview, setShowWaPreview] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [form, setForm] = useState({
    owner_name: '',
    mobile: '',
    email: '',
    store_name: '',
    business_address: '',
    city: '',
    state: '',
    categories: ['Streetwear'],
    products_services: '',
    description: '',
    gstin: '',
    logo_url: '',
    catalogueLinks: '',
  });

  const toggleCategory = (cat) => {
    setForm((prev) => {
      const exists = prev.categories.includes(cat);
      return {
        ...prev,
        categories: exists
          ? prev.categories.filter((c) => c !== cat)
          : [...prev.categories, cat],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const catalogue_urls = form.catalogueLinks
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await sellerApplicationAPI.submit({
        owner_name: form.owner_name,
        mobile: form.mobile,
        email: form.email,
        store_name: form.store_name,
        business_address: form.business_address,
        city: form.city,
        state: form.state,
        categories: form.categories,
        products_services: form.products_services,
        description: form.description,
        gstin: form.gstin || undefined,
        logo_url: form.logo_url || undefined,
        catalogue_urls,
      });

      const appData = res.data?.application || { application_ref: 'SUBMITTED', store_name: form.store_name };
      const whatsappUrl = res.data?.whatsapp?.whatsappUrl || '';
      const messageText = res.data?.whatsapp?.messageText || '';
      const recipient = res.data?.whatsapp?.recipient || '';

      let launch = { opened: false, popupBlocked: false };
      if (whatsappUrl) {
        launch = await openWhatsApp({ whatsappUrl });
      }

      setCopiedRef(false);
      setShowWaPreview(false);
      setSubmittedApp({
        ...appData,
        whatsappUrl,
        messageText,
        recipient,
        popupBlocked: Boolean(launch?.popupBlocked || (!launch?.opened && whatsappUrl)),
      });

      if (whatsappUrl && launch?.opened) {
        toast.success(`Application ${appData.application_ref} received! Review & press SEND in WhatsApp.`);
      } else {
        toast.success(`Application ${appData.application_ref} received!`);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit seller application');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = async () => {
    if (!submittedApp?.application_ref || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(submittedApp.application_ref);
      setCopiedRef(true);
      toast.success('Application reference copied!');
    } catch {
      toast.error('Unable to copy automatically');
    }
  };

  return (
    <>
      <NextSeo
        title="Become a Seller — ALONA LABEL Multi-Store Marketplace"
        description="Apply to launch your verified apparel store, wholesale catalogue, or customization workshop on ALONA LABEL."
      />

      <div className="pt-24 min-h-screen">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
          {/* Header */}
          <div className="text-center mb-12">
            <p className="text-neon text-xs tracking-[0.4em] uppercase mb-3">Pan-India Seller Network</p>
            <h1 className="font-heading text-5xl sm:text-7xl font-bold tracking-wide uppercase">
              Sell On <span className="text-neon">ALONA</span>
            </h1>
            <p className="text-white/55 max-w-2xl mx-auto mt-3 text-sm sm:text-base">
              Join India’s curated streetwear, wholesale apparel, and custom printing marketplace. Zero monthly tech fees—verified onboarding managed by the ALONA team.
            </p>
          </div>

          {/* Value Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
            {[
              { title: 'Verified Storefront', desc: 'Your own branded /stores/[slug] page + marketplace search placement.' },
              { title: 'Retail + Wholesale + Custom', desc: 'List regular drops, MOQ wholesale lines, and printing labs under one store.' },
              { title: 'Curated & Managed', desc: 'Dedicated ALONA verification protects genuine craft and buyer trust.' },
            ].map((item) => (
              <div key={item.title} className="glass rounded-2xl p-5 border border-white/10">
                <p className="text-neon font-bold text-sm mb-1">{item.title}</p>
                <p className="text-white/50 text-xs leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          {submittedApp ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass rounded-2xl border border-neon/40 p-8 sm:p-10 text-center space-y-5"
            >
              <div className="w-16 h-16 rounded-full bg-neon/15 border border-neon text-neon flex items-center justify-center text-2xl mx-auto">
                ✓
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-neon mb-2">Application Received</p>
                <h2 className="font-heading text-4xl text-white">{submittedApp.store_name}</h2>
                <div className="inline-flex items-center gap-2 mt-3 px-4 py-1.5 rounded-full bg-white/5 border border-white/15">
                  <span className="font-mono text-base sm:text-lg text-neon">{submittedApp.application_ref}</span>
                  <button
                    type="button"
                    onClick={handleCopyRef}
                    className="text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-neon/15 text-neon hover:bg-neon/25 transition-colors font-semibold"
                  >
                    {copiedRef ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
              </div>

              <p className="text-sm text-white/75 max-w-lg mx-auto leading-relaxed">
                Your application has been received. Open WhatsApp to send your introduction to our verification team.
                {submittedApp.recipient ? ` (ALONA WhatsApp: +${submittedApp.recipient})` : ''}
              </p>

              {submittedApp.popupBlocked && submittedApp.whatsappUrl && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 max-w-lg mx-auto">
                  If WhatsApp did not open automatically, click the button below to open your pre-filled store introduction and press <strong>SEND</strong>.
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {submittedApp.whatsappUrl && (
                  <a
                    href={submittedApp.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-7 py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl hover:shadow-[0_0_25px_rgba(200,255,0,0.35)] transition-all"
                  >
                    {submittedApp.popupBlocked ? 'Retry: Introduce Your Store on WhatsApp ↗' : 'Introduce Your Store on WhatsApp ↗'}
                  </a>
                )}
                <Link
                  href="/stores"
                  className="px-6 py-3.5 glass border border-white/20 text-white font-bold text-xs uppercase tracking-widest rounded-xl hover:border-neon/40"
                >
                  Explore Verified Stores
                </Link>
                <button
                  type="button"
                  onClick={() => setSubmittedApp(null)}
                  className="px-6 py-3.5 glass border border-white/15 text-xs uppercase tracking-widest text-white/70 hover:text-white rounded-xl"
                >
                  Submit Another Store
                </button>
              </div>

              {submittedApp.messageText && (
                <div className="max-w-lg mx-auto pt-2">
                  <button
                    type="button"
                    onClick={() => setShowWaPreview((v) => !v)}
                    className="text-xs text-white/50 hover:text-white underline"
                  >
                    {showWaPreview ? 'Hide Prepared WhatsApp Introduction' : 'Preview Prepared WhatsApp Introduction'}
                  </button>
                  {showWaPreview && (
                    <pre className="mt-3 text-left whitespace-pre-wrap font-sans text-xs text-white/75 bg-black/50 border border-white/10 rounded-xl p-4 max-h-60 overflow-y-auto">
                      {submittedApp.messageText}
                    </pre>
                  )}
                </div>
              )}
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} className="glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="font-heading text-2xl text-white tracking-wider">Store & Founder Details</h2>
                <p className="text-xs text-white/40 mt-0.5">All fields marked * are required for verification.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Owner / Founder Name *</label>
                  <input
                    type="text"
                    required
                    value={form.owner_name}
                    onChange={(e) => setForm((f) => ({ ...f, owner_name: e.target.value }))}
                    placeholder="Full name"
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Brand / Store Name *</label>
                  <input
                    type="text"
                    required
                    value={form.store_name}
                    onChange={(e) => setForm((f) => ({ ...f, store_name: e.target.value }))}
                    placeholder="e.g. Urban Loom Studio"
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Mobile / WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                    placeholder="10-digit mobile number"
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Business Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="brand@domain.com"
                    className="input-alona mt-1.5"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider">Business / Studio Address *</label>
                <input
                  type="text"
                  required
                  value={form.business_address}
                  onChange={(e) => setForm((f) => ({ ...f, business_address: e.target.value }))}
                  placeholder="Street, industrial hub / studio number, landmark"
                  className="input-alona mt-1.5"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">City *</label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="e.g. Tiruppur, Bengaluru"
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">State *</label>
                  <input
                    type="text"
                    required
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    placeholder="e.g. Tamil Nadu, Karnataka"
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                    placeholder="15-character GSTIN"
                    className="input-alona mt-1.5 uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-white/50 uppercase tracking-wider block mb-2.5">Categories & Capabilities</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((cat) => {
                    const active = form.categories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`px-3.5 py-2 rounded-full text-xs transition-all border ${
                          active
                            ? 'bg-neon/15 border-neon text-neon font-semibold'
                            : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                        }`}
                      >
                        {active ? `✓ ${cat}` : cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Products / GSM / MOQ Overview</label>
                  <textarea
                    rows={3}
                    value={form.products_services}
                    onChange={(e) => setForm((f) => ({ ...f, products_services: e.target.value }))}
                    placeholder="e.g. 240 GSM French Terry hoodies, Puff & DTF printing, MOQ 25 pcs..."
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">About Your Brand</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Tell us about your brand story, craftsmanship, and turnaround times..."
                    className="input-alona mt-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Logo Image URL (Optional)</label>
                  <input
                    type="url"
                    value={form.logo_url}
                    onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))}
                    placeholder="https://..."
                    className="input-alona mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 uppercase tracking-wider">Website / Instagram / Lookbook Links (Optional)</label>
                  <input
                    type="text"
                    value={form.catalogueLinks}
                    onChange={(e) => setForm((f) => ({ ...f, catalogueLinks: e.target.value }))}
                    placeholder="Comma-separated https:// URLs"
                    className="input-alona mt-1.5"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 gradient-neon text-black font-bold text-sm uppercase tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all disabled:opacity-50"
              >
                {submitting ? 'SUBMITTING APPLICATION...' : 'SUBMIT SELLER APPLICATION'}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
