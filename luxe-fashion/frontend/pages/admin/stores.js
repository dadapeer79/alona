// ============================================
// ADMIN STORE MANAGER (/admin/stores)
// Focused workspace: Manage Stores, Store Ranking, Store Categories, & Open Store Products
// ============================================
import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreCatalogueManager, { UnifiedProductComposer } from '../../components/admin/StoreCatalogueManager';
import { adminMarketplaceAPI } from '../../lib/api';
import { uploadAdminMediaFile } from '../../lib/mediaUpload';
import toast from 'react-hot-toast';

const DEFAULT_STORE_CATEGORIES = [
  "Men's Tops",
  "Women's Tops",
  'Bottoms',
  'Outerwear',
  'Accessories',
  'Tops',
  'Wholesale',
  'Custom Printing',
];

const emptyForm = {
  name: '',
  slug: '',
  description: '',
  logo_url: '',
  banner_url: '',
  website_url: '',
  city: '',
  state: '',
  location_id: '',
  seller_id: '',
  owner_name: '',
  seller_phone: '',
  seller_email: '',
  categories: ["Men's Tops", 'Bottoms'],
  manual_rank: 100,
  status: 'active',
  is_verified: true,
  is_featured: false,
};

export default function AdminStoreManagerPage() {
  const router = useRouter();
  const [stores, setStores] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Selected store + active catalogue tab (?storeId=...&tab=regular|wholesale|customization)
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [activeTab, setActiveTab] = useState('regular');
  const [globalComposerOpen, setGlobalComposerOpen] = useState(false);

  // Create / Edit drawer form
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingIsOfficial, setEditingIsOfficial] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [customCategory, setCustomCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Inline ranking editor map: { [storeId]: number }
  const [rankDrafts, setRankDrafts] = useState({});
  const [savingRankId, setSavingRankId] = useState(null);
  const [savingAllRanks, setSavingAllRanks] = useState(false);

  const fetchStores = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminMarketplaceAPI.getStores({
        status: statusFilter,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const list = res.data?.stores || [];
      setStores(list);
      setSellers(res.data?.sellers || []);
      setLocations(res.data?.locations || []);

      const nextDrafts = {};
      for (const s of list) {
        nextDrafts[s.id] = s.is_alona_official
          ? 1
          : Number.isFinite(Number(s.manual_rank))
            ? Math.max(Number(s.manual_rank), 2)
            : 100;
      }
      setRankDrafts(nextDrafts);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load stores');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  useEffect(() => {
    if (!router.isReady) return;
    const qStore = typeof router.query.storeId === 'string' ? router.query.storeId : '';
    const qTab = typeof router.query.tab === 'string' && ['regular', 'wholesale', 'customization'].includes(router.query.tab)
      ? router.query.tab
      : 'regular';
    setSelectedStoreId(qStore);
    setActiveTab(qTab);
  }, [router.isReady, router.query.storeId, router.query.tab]);

  const handleOpenStore = (storeId, tab = 'regular') => {
    setGlobalComposerOpen(false);
    setShowForm(false);
    setSelectedStoreId(storeId);
    setActiveTab(tab);
    router.replace(
      { pathname: '/admin/stores', query: { storeId, tab } },
      undefined,
      { shallow: true }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseStore = () => {
    setSelectedStoreId('');
    setActiveTab('regular');
    router.replace({ pathname: '/admin/stores' }, undefined, { shallow: true });
  };

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    if (selectedStoreId) {
      router.replace(
        { pathname: '/admin/stores', query: { storeId: selectedStoreId, tab: nextTab } },
        undefined,
        { shallow: true }
      );
    }
  };

  const uploadStoreMedia = async (file, folder, setBusy) => {
    if (!file) return;
    setBusy(true);
    try {
      const { publicUrl } = await uploadAdminMediaFile(file, `stores/${folder}`);
      return publicUrl;
    } catch (err) {
      toast.error(err.message || 'Image upload failed');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setEditingIsOfficial(false);
    setCustomCategory('');
    setShowForm(false);
  };

  const handleOpenCreate = () => {
    setForm(emptyForm);
    setEditingId(null);
    setEditingIsOfficial(false);
    setCustomCategory('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditStore = (store) => {
    setForm({
      name: store.name || '',
      slug: store.slug || '',
      description: store.description || '',
      logo_url: store.logo_url || '',
      banner_url: store.banner_url || '',
      website_url: store.website_url || '',
      city: store.city || '',
      state: store.state || '',
      location_id: store.location_id || '',
      seller_id: store.seller_id || '',
      owner_name: store.seller?.owner_name || '',
      seller_phone: store.seller?.phone || '',
      seller_email: store.seller?.email || '',
      categories: Array.isArray(store.categories) ? store.categories : [],
      manual_rank: Number.isFinite(Number(store.manual_rank)) ? Number(store.manual_rank) : 100,
      status: store.status || 'active',
      is_verified: Boolean(store.is_verified),
      is_featured: Boolean(store.is_featured),
    });
    setEditingId(store.id);
    setEditingIsOfficial(Boolean(store.is_alona_official));
    setCustomCategory('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleCategory = (cat) => {
    setForm((prev) => {
      const exists = prev.categories.includes(cat);
      return {
        ...prev,
        categories: exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat],
      };
    });
  };

  const handleAddCustomCategory = () => {
    const clean = customCategory.trim();
    if (!clean) return;
    if (!form.categories.includes(clean)) {
      setForm((prev) => ({ ...prev, categories: [...prev.categories, clean] }));
    }
    setCustomCategory('');
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Store name is required');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        description: form.description || null,
        logo_url: form.logo_url.trim() || null,
        banner_url: form.banner_url.trim() || null,
        website_url: form.website_url.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        location_id: form.location_id || null,
        categories: form.categories,
        manual_rank: editingIsOfficial
          ? 1
          : Number.isFinite(parseInt(form.manual_rank, 10))
            ? Math.max(parseInt(form.manual_rank, 10), 2)
            : 100,
        status: form.status,
        is_verified: Boolean(form.is_verified),
        is_featured: Boolean(form.is_featured),
      };

      if (editingId) {
        if (form.seller_id) payload.seller_id = form.seller_id;
        await adminMarketplaceAPI.updateStore(editingId, {
          ...payload,
          ...(editingIsOfficial && form.status !== 'active' ? { confirm_official_status_change: true } : {}),
        });
        toast.success('Store updated!');
      } else {
        if (form.seller_id) {
          payload.seller_id = form.seller_id;
        } else {
          payload.owner_name = form.owner_name.trim() || form.name.trim();
          if (form.seller_phone.trim()) payload.seller_phone = form.seller_phone.trim();
          if (form.seller_email.trim()) payload.seller_email = form.seller_email.trim();
        }
        await adminMarketplaceAPI.createStore(payload);
        toast.success('Store created!');
      }

      resetForm();
      await fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save store');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStoreStatus = async (store) => {
    if (store.is_alona_official) {
      toast.error('Official ALONA store should remain active.');
      return;
    }
    const nextStatus = store.status === 'active' ? 'suspended' : 'active';
    try {
      await adminMarketplaceAPI.updateStore(store.id, {
        status: nextStatus,
        sync_seller_status: true,
      });
      toast.success(nextStatus === 'active' ? `${store.name} activated!` : `${store.name} deactivated`);
      await fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update store status');
    }
  };

  const handleSaveSingleRank = async (store) => {
    if (store.is_alona_official) {
      toast.error('ALONA LABEL always remains Priority #1.');
      return;
    }
    const parsed = parseInt(rankDrafts[store.id], 10);
    const nextRank = Number.isFinite(parsed) ? Math.max(parsed, 2) : 100;
    setSavingRankId(store.id);
    try {
      await adminMarketplaceAPI.updateStore(store.id, { manual_rank: nextRank });
      toast.success(`${store.name} priority saved (#${nextRank})`);
      await fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update priority');
    } finally {
      setSavingRankId(null);
    }
  };

  const dirtyRankStores = stores.filter(
    (s) => !s.is_alona_official && Number(rankDrafts[s.id]) !== Number(s.manual_rank)
  );

  const handleSaveAllRanks = async () => {
    if (dirtyRankStores.length === 0) return;
    setSavingAllRanks(true);
    try {
      await Promise.all(
        dirtyRankStores.map((s) =>
          adminMarketplaceAPI.updateStore(s.id, {
            manual_rank: Number.isFinite(parseInt(rankDrafts[s.id], 10)) ? Math.max(parseInt(rankDrafts[s.id], 10), 2) : 100,
          })
        )
      );
      toast.success(`Saved priorities for ${dirtyRankStores.length} store(s)!`);
      await fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save priorities');
    } finally {
      setSavingAllRanks(false);
    }
  };

  const nudgeRank = (store, delta) => {
    if (store.is_alona_official) return;
    setRankDrafts((prev) => {
      const parsed = parseInt(prev[store.id], 10);
      const current = Number.isFinite(parsed) ? parsed : 100;
      return {
        ...prev,
        [store.id]: Math.max(current + delta, 2),
      };
    });
  };

  const categoryChoices = [...new Set([...DEFAULT_STORE_CATEGORIES, ...(form.categories || [])])];
  const selectedStore = stores.find((s) => s.id === selectedStoreId) || null;

  return (
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-6xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            {selectedStore ? (
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleCloseStore}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-white/80 rounded-xl text-xs font-semibold transition-all"
                >
                  ← All Stores
                </button>
                <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">
                  {selectedStore.name}
                </h1>
                <span className="text-[11px] font-mono text-white/40">{selectedStore.store_code}</span>
                {selectedStore.is_alona_official ? (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-neon/20 text-neon font-bold">
                    Priority #1 · ALONA Official
                  </span>
                ) : (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white/75 font-mono">
                    Priority #{selectedStore.manual_rank}
                  </span>
                )}
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">Store Manager</h1>
                <p className="text-white/40 text-sm mt-1">
                  Manage stores, priorities (ALONA LABEL locked #1; partner stores ordered by priority 2+), &amp; store catalogues.
                </p>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!selectedStore && dirtyRankStores.length > 0 && (
              <button
                type="button"
                disabled={savingAllRanks}
                onClick={handleSaveAllRanks}
                className="px-4 py-2.5 bg-neon/15 border border-neon/40 text-neon font-bold rounded-xl text-xs uppercase tracking-wider hover:bg-neon/25 transition-all disabled:opacity-50"
              >
                {savingAllRanks ? 'Saving...' : `Save All Priorities (${dirtyRankStores.length})`}
              </button>
            )}
            {selectedStore && (
              <>
                <Link
                  href={`/stores/${selectedStore.slug}`}
                  target="_blank"
                  className="px-4 py-2.5 bg-white/10 hover:bg-white/15 text-white/80 rounded-xl text-xs font-semibold transition-colors"
                >
                  Storefront ↗
                </Link>
                <button
                  type="button"
                  onClick={() => handleEditStore(selectedStore)}
                  className="px-4 py-2.5 bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 rounded-xl text-xs font-semibold transition-colors"
                >
                  Edit Store
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setGlobalComposerOpen((v) => !v);
              }}
              className={`px-4 py-2.5 font-bold rounded-xl text-xs uppercase tracking-wider transition-all ${
                globalComposerOpen
                  ? 'bg-white/10 text-white hover:bg-white/15'
                  : 'bg-neon/15 border border-neon/40 text-neon hover:bg-neon/25'
              }`}
            >
              {globalComposerOpen ? '✕ Close Product Form' : '+ Add Product'}
            </button>
            <button
              type="button"
              onClick={() => {
                setGlobalComposerOpen(false);
                if (showForm) resetForm();
                else handleOpenCreate();
              }}
              className={`px-5 py-2.5 font-bold rounded-xl text-sm transition-all ${
                showForm
                  ? 'bg-white/10 text-white hover:bg-white/15'
                  : 'gradient-neon text-black hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]'
              }`}
            >
              {showForm ? '✕ Cancel' : '+ Create Store'}
            </button>
          </div>
        </div>

        {/* Global "+ Add Product" Composer (Select Store -> Select Product Type) */}
        {globalComposerOpen && (
          <div className="mb-8">
            <UnifiedProductComposer
              stores={stores}
              initialStoreId={selectedStore?.id || stores.find((s) => s.is_alona_official)?.id || stores[0]?.id || ''}
              lockStoreSelection={false}
              initialType={activeTab || 'regular'}
              onCancel={() => setGlobalComposerOpen(false)}
              onSaved={async () => {
                setGlobalComposerOpen(false);
                await fetchStores();
              }}
            />
          </div>
        )}

        {/* Create / Edit Store Form */}
        {showForm && (
          <form onSubmit={handleSaveStore} className="glass border border-white/15 rounded-2xl p-6 mb-8 space-y-5">
            <h2 className="text-lg font-bold text-white">
              {editingId ? `Edit Store — ${form.name}` : 'Create New Store'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-alona">Store Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="e.g. Urban Loom Studio"
                />
              </div>

              <div>
                <label className="label-alona">Storefront Slug (auto-generated if blank)</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="urban-loom-studio"
                />
              </div>

              <div>
                <label className="label-alona">Website URL (optional)</label>
                <input
                  type="text"
                  value={form.website_url}
                  onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="https://brandwebsite.com"
                />
              </div>

              <div>
                <label className="label-alona">
                  {editingIsOfficial
                    ? 'Store Priority (ALONA Official Locked)'
                    : 'Store Priority (Partner stores: 2 = Highest Partner Priority)'}
                </label>
                {editingIsOfficial ? (
                  <div className="input-alona mt-1 bg-neon/10 border-neon/30 text-neon font-bold flex items-center justify-between">
                    <span>Priority #1 — Always First</span>
                    <span className="text-[10px] uppercase tracking-wider">Locked</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    min="2"
                    value={form.manual_rank}
                    onChange={(e) => setForm((f) => ({ ...f, manual_rank: e.target.value }))}
                    className="input-alona mt-1"
                    placeholder="2"
                  />
                )}
              </div>

              <div>
                <label className="label-alona">City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="e.g. Bengaluru, Mumbai, Tiruppur"
                />
              </div>

              <div>
                <label className="label-alona">State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="e.g. Karnataka"
                />
              </div>

              {locations.length > 0 && (
                <div>
                  <label className="label-alona">Marketplace Hub (optional)</label>
                  <select
                    value={form.location_id || ''}
                    onChange={(e) => {
                      const locId = e.target.value;
                      const matched = locations.find((l) => l.id === locId);
                      setForm((f) => ({
                        ...f,
                        location_id: locId,
                        ...(matched && !f.city ? { city: matched.city } : {}),
                        ...(matched && !f.state ? { state: matched.state } : {}),
                      }));
                    }}
                    className="input-alona mt-1 bg-[#1a1a1a]"
                  >
                    <option value="">— No Specific Hub —</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.city}, {loc.state}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="label-alona">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className="input-alona mt-1 bg-[#1a1a1a]"
                >
                  <option value="active">Active (Visible on Marketplace)</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Deactivated / Suspended</option>
                </select>
              </div>
            </div>

            {/* Seller Owner Assignment */}
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label-alona">Assigned Seller Record</label>
                  <select
                    value={form.seller_id || ''}
                    onChange={(e) => setForm((f) => ({ ...f, seller_id: e.target.value }))}
                    className="input-alona mt-1 bg-[#1a1a1a]"
                  >
                    <option value="">
                      {editingId ? 'Keep / Unlinked (ALONA Official)' : '+ Create New Seller Owner Below'}
                    </option>
                    {sellers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.owner_name} — {s.business_name} ({s.seller_code})
                      </option>
                    ))}
                  </select>
                </div>

                {!editingId && !form.seller_id && (
                  <div>
                    <label className="label-alona">Owner Name (for new seller record)</label>
                    <input
                      value={form.owner_name}
                      onChange={(e) => setForm((f) => ({ ...f, owner_name: e.target.value }))}
                      className="input-alona mt-1"
                      placeholder="Defaults to store name if left blank"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Logo & Banner URLs + Upload */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-alona">Store Logo URL or Upload</label>
                <input
                  type="text"
                  value={form.logo_url}
                  onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="https://..."
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const url = await uploadStoreMedia(e.target.files?.[0], 'logo', setUploadingLogo);
                    if (url) setForm((f) => ({ ...f, logo_url: url }));
                  }}
                  className="block mt-2 text-xs text-white/60 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-white/10 file:text-white file:text-xs"
                />
                {uploadingLogo && <p className="text-xs text-neon mt-1">Uploading logo...</p>}
              </div>

              <div>
                <label className="label-alona">Store Banner URL or Upload</label>
                <input
                  type="text"
                  value={form.banner_url}
                  onChange={(e) => setForm((f) => ({ ...f, banner_url: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="https://..."
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const url = await uploadStoreMedia(e.target.files?.[0], 'banner', setUploadingBanner);
                    if (url) setForm((f) => ({ ...f, banner_url: url }));
                  }}
                  className="block mt-2 text-xs text-white/60 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-white/10 file:text-white file:text-xs"
                />
                {uploadingBanner && <p className="text-xs text-neon mt-1">Uploading banner...</p>}
              </div>
            </div>

            <div>
              <label className="label-alona">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="input-alona mt-1 resize-none"
                placeholder="Store overview, specialty fabrics, and delivery turnaround..."
              />
            </div>

            {/* Store Categories */}
            <div>
              <label className="label-alona block mb-2">Store Categories</label>
              <div className="flex flex-wrap gap-2 mb-3">
                {categoryChoices.map((cat) => {
                  const active = form.categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs border transition-all ${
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
              <div className="flex gap-2 max-w-sm">
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomCategory();
                    }
                  }}
                  placeholder="Add custom category..."
                  className="input-alona text-xs flex-1"
                />
                <button
                  type="button"
                  onClick={handleAddCustomCategory}
                  className="px-4 py-2 bg-white/10 hover:bg-white/15 text-xs rounded-xl text-white"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Flags */}
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_verified)}
                  onChange={(e) => setForm((f) => ({ ...f, is_verified: e.target.checked }))}
                  className="accent-neon w-4 h-4"
                />
                <span className="text-white/80">Verified Store Badge</span>
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_featured)}
                  onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                  className="accent-neon w-4 h-4"
                />
                <span className="text-white/80">Featured on Homepage</span>
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || uploadingLogo || uploadingBanner}
                className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl text-sm disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Update Store' : 'Create Store'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2.5 bg-white/10 text-white/70 rounded-xl text-sm hover:bg-white/15"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Store Detail View (3 Catalogue Tabs: Regular / Wholesale / Customization) */}
        {selectedStore ? (
          <StoreCatalogueManager
            store={selectedStore}
            stores={stores}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onStoreCountsChanged={fetchStores}
          />
        ) : (
          <>
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search store name, code or city..."
                className="input-alona text-sm flex-1 min-w-[220px] max-w-sm"
              />
              <div className="flex gap-2 flex-wrap">
                {['all', 'active', 'pending', 'suspended'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider transition-all ${
                      statusFilter === st ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Store List */}
            {loading ? (
              <div className="flex justify-center py-20">
                <div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" />
              </div>
            ) : stores.length === 0 ? (
              <div className="glass rounded-2xl p-12 text-center border border-white/10 text-white/40">
                <p className="text-3xl mb-3">🏪</p>
                No stores found matching this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {stores.map((store) => {
                  const currentRank = rankDrafts[store.id] ?? store.manual_rank ?? 100;
                  const rankDirty = !store.is_alona_official && Number(currentRank) !== Number(store.manual_rank);

                  return (
                    <div
                      key={store.id}
                      className={`glass border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-4 transition-all ${
                        store.status === 'active' ? 'border-white/10' : 'border-white/5 opacity-70'
                      }`}
                    >
                      {/* Priority Control (ALONA Official locked at #1; Partner stores >= 2) */}
                      {store.is_alona_official ? (
                        <div className="flex items-center gap-2 bg-neon/10 border border-neon/35 rounded-xl px-3.5 py-2 flex-shrink-0 w-fit">
                          <div>
                            <p className="text-[9px] uppercase tracking-wider text-neon/75">Priority</p>
                            <p className="text-neon font-mono font-bold text-sm">#1 Locked</p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-xl px-3 py-2 flex-shrink-0 w-fit">
                          <div className="flex flex-col">
                            <button
                              type="button"
                              onClick={() => nudgeRank(store, -1)}
                              className="text-[10px] leading-none text-white/50 hover:text-neon px-1"
                              title="Increase priority (lower number = higher priority, min 2)"
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              onClick={() => nudgeRank(store, 1)}
                              className="text-[10px] leading-none text-white/50 hover:text-neon px-1 mt-1"
                              title="Decrease priority"
                            >
                              ▼
                            </button>
                          </div>
                          <div>
                            <p className="text-[9px] uppercase tracking-wider text-white/40">Priority</p>
                            <input
                              type="number"
                              min="2"
                              value={currentRank}
                              onChange={(e) => setRankDrafts((prev) => ({ ...prev, [store.id]: e.target.value }))}
                              className="w-14 bg-transparent text-neon font-mono font-bold text-sm outline-none border-b border-white/15 focus:border-neon"
                            />
                          </div>
                          {rankDirty && (
                            <button
                              type="button"
                              disabled={savingRankId === store.id}
                              onClick={() => handleSaveSingleRank(store)}
                              className="px-2.5 py-1 bg-neon text-black font-bold text-[10px] uppercase rounded-lg"
                            >
                              {savingRankId === store.id ? '...' : 'Save'}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Logo + Info */}
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-14 h-14 rounded-xl bg-black border border-white/15 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {store.logo_url ? (
                            <img src={store.logo_url} alt={store.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="font-heading text-lg text-neon">{store.name?.slice(0, 2)}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-white text-base truncate">{store.name}</h3>
                            <span className="text-[10px] font-mono text-white/40">{store.store_code}</span>
                            {store.is_alona_official && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-neon/20 text-neon font-semibold">Official</span>
                            )}
                            {store.is_featured && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300">Featured</span>
                            )}
                          </div>

                          <p className="text-xs text-white/45 mt-0.5 truncate">
                            {[store.city, store.state].filter(Boolean).join(', ') || 'No location'} • /{store.slug}
                            {store.website_url && (
                              <>
                                {' • '}
                                <a href={store.website_url} target="_blank" rel="noreferrer" className="text-neon hover:underline">
                                  {store.website_url.replace(/^https?:\/\//, '')} ↗
                                </a>
                              </>
                            )}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/70 border border-white/10">
                              Regular ({store.counts?.products || 0})
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/70 border border-white/10">
                              Wholesale ({store.counts?.wholesale || 0})
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/70 border border-white/10">
                              Customization ({store.counts?.customization || 0})
                            </span>
                            {store.categories?.map((cat) => (
                              <span key={cat} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/50 border border-white/5">
                                {cat}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenStore(store.id, 'regular')}
                          className="px-3.5 py-1.5 bg-neon/15 border border-neon/35 text-neon rounded-lg text-xs font-bold hover:bg-neon/25 transition-colors"
                        >
                          Open Store →
                        </button>

                        <Link
                          href={`/stores/${store.slug}`}
                          target="_blank"
                          className="px-3 py-1.5 bg-white/5 text-white/60 hover:text-white rounded-lg text-xs transition-colors"
                        >
                          Storefront ↗
                        </Link>

                        <button
                          type="button"
                          onClick={() => handleToggleStoreStatus(store)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            store.status === 'active'
                              ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25'
                              : 'bg-red-500/15 text-red-400 hover:bg-red-500/25'
                          }`}
                        >
                          {store.status === 'active' ? '● Active' : '○ Inactive'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditStore(store)}
                          className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs hover:bg-blue-500/25"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}

AdminStoreManagerPage.isAdminPage = true;
