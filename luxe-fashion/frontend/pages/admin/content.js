import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import StoreSelectField, { useAdminStores } from '../../components/admin/StoreSelectField';
import { supabase } from '../../lib/supabase';
import { couponAPI } from '../../lib/api';
import { uploadAdminMediaFile } from '../../lib/mediaUpload';
import toast from 'react-hot-toast';

// ── Tab IDs ──────────────────────────────────────────────────────────────
const TABS = [
  { id: 'hero', label: '🖼️ Hero Banner' },
  { id: 'announcement', label: '📢 Announcement' },
  { id: 'coupons', label: '🏷️ Coupons' },
  { id: 'text', label: '📝 Page Text' },
];

export default function AdminContent() {
  const [activeTab, setActiveTab] = useState('hero');
  return (
    <AdminLayout>
      <div className="p-6 md:p-8">
        <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white mb-6">Website Content</h1>

        {/* Tab Bar */}
        <div className="flex gap-2 flex-wrap mb-8 border-b border-white/10 pb-0">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-2.5 text-sm font-medium rounded-t-xl border-b-2 transition-all -mb-px ${
                activeTab === tab.id
                  ? 'border-neon text-neon bg-neon/5'
                  : 'border-transparent text-white/40 hover:text-white'
              }`}>
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'hero' && <HeroBannerTab />}
        {activeTab === 'announcement' && <AnnouncementTab />}
        {activeTab === 'coupons' && <CouponsTab />}
        {activeTab === 'text' && <PageTextTab />}
      </div>
    </AdminLayout>
  );
}

// ══════════════════════════════════════════════════════════════
// HERO BANNER TAB
// ══════════════════════════════════════════════════════════════
function HeroBannerTab() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: '', subtitle: '', button_text: 'Shop Now', button_link: '/shop', is_active: true, image_url: '', display_order: 0 });
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchBanners(); }, []);

  const fetchBanners = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('hero_banners').select('*').order('display_order');
    if (error) toast.error('Failed to load banners: ' + error.message);
    else setBanners(data || []);
    setLoading(false);
  };

  const uploadImage = async () => {
    if (!imageFile) return form.image_url || null;
    try {
      const { publicUrl } = await uploadAdminMediaFile(imageFile, 'banners');
      return publicUrl;
    } catch (err) {
      toast.error(err.message || 'Image upload failed');
      return null;
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const imageUrl = await uploadImage();

      const payload = {
        title: form.title,
        subtitle: form.subtitle,
        button_text: form.button_text,
        button_link: form.button_link,
        is_active: form.is_active,
        display_order: parseInt(form.display_order) || 0,
        image_url: imageUrl,
      };

      if (editingId) {
        const { error } = await supabase.from('hero_banners').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Banner updated!');
      } else {
        payload.created_at = new Date().toISOString();
        const { error } = await supabase.from('hero_banners').insert(payload);
        if (error) throw error;
        toast.success('Banner created! It will appear on the homepage.');
      }

      resetForm(); fetchBanners();
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (b) => {
    setForm({ ...b });
    setEditingId(b.id);
    setImageFile(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this banner?')) return;
    const { error } = await supabase.from('hero_banners').delete().eq('id', id);
    if (error) toast.error('Delete failed');
    else { toast.success('Banner deleted'); fetchBanners(); }
  };

  const handleToggle = async (b) => {
    const { error } = await supabase.from('hero_banners').update({ is_active: !b.is_active }).eq('id', b.id);
    if (error) toast.error('Failed to update');
    else { toast.success(b.is_active ? 'Banner disabled' : 'Banner enabled on homepage'); fetchBanners(); }
  };

  const resetForm = () => {
    setForm({ title: '', subtitle: '', button_text: 'Shop Now', button_link: '/shop', is_active: true, image_url: '', display_order: 0 });
    setEditingId(null); setShowForm(false); setImageFile(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-white/50 text-sm">Hero banners appear at the top of your homepage.</p>
        <button onClick={() => { resetForm(); setShowForm(s => !s); }}
          className={`px-5 py-2.5 font-bold rounded-xl text-sm ${showForm && !editingId ? 'bg-white/10 text-white' : 'gradient-neon text-black'}`}>
          {showForm && !editingId ? '✕ Cancel' : '+ Add Banner'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-white">{editingId ? 'Edit Banner' : 'Add New Hero Banner'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label-alona">Title</label>
              <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                className="input-alona mt-1" placeholder="FRESH DROP 2026" />
            </div>
            <div>
              <label className="label-alona">Subtitle</label>
              <input value={form.subtitle} onChange={e => setForm(f => ({ ...f, subtitle: e.target.value }))}
                className="input-alona mt-1" placeholder="Premium streetwear. No rules." />
            </div>
            <div>
              <label className="label-alona">Button Text</label>
              <input value={form.button_text} onChange={e => setForm(f => ({ ...f, button_text: e.target.value }))}
                className="input-alona mt-1" placeholder="Shop Now" />
            </div>
            <div>
              <label className="label-alona">Button Link</label>
              <input value={form.button_link} onChange={e => setForm(f => ({ ...f, button_link: e.target.value }))}
                className="input-alona mt-1" placeholder="/shop" />
            </div>
            <div>
              <label className="label-alona">Display Order (lower = first)</label>
              <input type="number" value={form.display_order} onChange={e => setForm(f => ({ ...f, display_order: e.target.value }))}
                className="input-alona mt-1" />
            </div>
          </div>

          <div>
            <label className="label-alona">Banner Image</label>
            <input type="file" accept="image/*" onChange={e => setImageFile(e.target.files[0])}
              className="block mt-2 text-sm text-white/60 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-white/10 file:text-white file:text-xs file:cursor-pointer hover:file:bg-white/20" />
            {imageFile && <p className="text-xs text-neon mt-1">Selected: {imageFile.name}</p>}
            {form.image_url && !imageFile && (
              <div className="mt-2">
                <img src={form.image_url} alt="current" className="h-24 rounded-lg object-cover border border-white/10" />
                <p className="text-xs text-white/30 mt-1">Current banner image</p>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
              className="accent-neon w-4 h-4" />
            <span className="text-white/70">Active — show on homepage</span>
          </label>

          <div className="flex gap-3">
            <button type="submit" disabled={saving}
              className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
              {saving ? 'Saving...' : 'Save Banner'}
            </button>
            <button type="button" onClick={resetForm}
              className="px-8 py-2.5 bg-white/10 text-white/70 rounded-xl text-sm hover:bg-white/15">Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
      ) : banners.length === 0 ? (
        <div className="text-center py-16 text-white/30">No banners yet. Add one to make it appear on the homepage.</div>
      ) : (
        <div className="space-y-4">
          {banners.map(b => (
            <div key={b.id} className={`glass border rounded-xl p-4 flex items-center gap-4 ${b.is_active ? 'border-white/10' : 'border-white/5 opacity-60'}`}>
              {b.image_url ? (
                <img src={b.image_url} alt={b.title} className="w-20 h-12 object-cover rounded-lg border border-white/10 flex-shrink-0" />
              ) : (
                <div className="w-20 h-12 bg-white/5 rounded-lg flex-shrink-0 flex items-center justify-center text-white/20">🖼️</div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-white">{b.title || '(No title)'}</p>
                <p className="text-xs text-white/40">{b.subtitle} · {b.button_text} → {b.button_link}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleToggle(b)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${b.is_active ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/40'}`}>
                  {b.is_active ? '🟢 Active' : '⚫ Off'}
                </button>
                <button onClick={() => handleEdit(b)} className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs">Edit</button>
                <button onClick={() => handleDelete(b.id)} className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ANNOUNCEMENT TAB
// ══════════════════════════════════════════════════════════════
function AnnouncementTab() {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from('site_content').select('text_content').eq('section_key', 'announcement_bar').single()
      .then(({ data }) => { if (data) setText(data.text_content || ''); });
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('site_content').upsert({
      section_key: 'announcement_bar',
      title: 'Announcement Bar',
      text_content: text,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'section_key' });
    if (error) toast.error('Save failed: ' + error.message);
    else toast.success('Announcement updated! Reload the site to see changes.');
    setSaving(false);
  };

  return (
    <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 space-y-4 max-w-2xl">
      <h3 className="font-bold text-white">📢 Announcement Bar</h3>
      <p className="text-white/40 text-sm">This text scrolls across the top announcement bar on the customer site.</p>
      <div>
        <label className="label-alona">Announcement Text</label>
        <textarea value={text} onChange={e => setText(e.target.value)}
          rows={3} className="input-alona mt-1 resize-none"
          placeholder="Free shipping on orders above ₹999 • New drops every Friday • Use ALONA10 for 10% off" />
      </div>
      <button type="submit" disabled={saving}
        className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
        {saving ? 'Saving...' : 'Save Announcement'}
      </button>
    </form>
  );
}

// ══════════════════════════════════════════════════════════════
// COUPONS TAB
// ══════════════════════════════════════════════════════════════
function CouponsTab() {
  const { stores, storeMap } = useAdminStores();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ code: '', discount_type: 'percentage', discount_value: '', min_order_amount: 0, is_active: true, usage_limit: '', store_id: '' });

  useEffect(() => { fetchCoupons(); }, []);

  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const res = await couponAPI.getAll();
      setCoupons(res.data?.coupons || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load coupons');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingId && !form.store_id) {
      toast.error('Please select the approved store for this coupon');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        discount_type: form.discount_type,
        discount_value: parseFloat(form.discount_value) || 0,
        min_order_amount: parseFloat(form.min_order_amount) || 0,
        is_active: form.is_active,
        usage_limit: form.usage_limit ? parseInt(form.usage_limit, 10) : null,
        ...(form.store_id ? { store_id: form.store_id } : {}),
      };

      if (editingId) {
        await couponAPI.update(editingId, payload);
        toast.success('Coupon updated!');
      } else {
        await couponAPI.create(payload);
        toast.success('Coupon created!');
      }

      setShowForm(false); setEditingId(null);
      setForm({ code: '', discount_type: 'percentage', discount_value: '', min_order_amount: 0, is_active: true, usage_limit: '', store_id: '' });
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (c) => {
    setForm({ ...c, store_id: c.store_id || '', discount_value: String(c.discount_value), usage_limit: c.usage_limit ? String(c.usage_limit) : '' });
    setEditingId(c.id); setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this coupon?')) return;
    try {
      await couponAPI.delete(id);
      toast.success('Coupon deleted');
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const handleToggle = async (c) => {
    try {
      await couponAPI.update(c.id, { is_active: !c.is_active });
      toast.success(c.is_active ? 'Coupon deactivated' : 'Coupon activated');
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-white/50 text-sm">Manage discount coupon codes for your customers.</p>
        <button onClick={() => { setShowForm(s => !s); setEditingId(null); }}
          className={`px-5 py-2.5 font-bold rounded-xl text-sm ${showForm && !editingId ? 'bg-white/10 text-white' : 'gradient-neon text-black'}`}>
          {showForm && !editingId ? '✕ Cancel' : '+ Add Coupon'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-white">{editingId ? 'Edit Coupon' : 'Add Coupon'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label-alona">Coupon Code *</label>
              <input required value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="input-alona mt-1 font-mono uppercase" placeholder="ALONA10" />
            </div>
            <div>
              <label className="label-alona">Discount Type</label>
              <select value={form.discount_type} onChange={e => setForm(f => ({ ...f, discount_type: e.target.value }))}
                className="input-alona mt-1 bg-[#1a1a1a]">
                <option value="percentage">Percentage (e.g. 10%)</option>
                <option value="fixed">Fixed Amount (e.g. ₹500)</option>
              </select>
            </div>
            <div>
              <label className="label-alona">Discount Value *</label>
              <input type="number" required min="0" value={form.discount_value} onChange={e => setForm(f => ({ ...f, discount_value: e.target.value }))}
                className="input-alona mt-1" placeholder={form.discount_type === 'percentage' ? '10 (= 10%)' : '500 (= ₹500 off)'} />
            </div>
            <div>
              <label className="label-alona">Minimum Order Amount (₹)</label>
              <input type="number" min="0" value={form.min_order_amount} onChange={e => setForm(f => ({ ...f, min_order_amount: e.target.value }))}
                className="input-alona mt-1" placeholder="0 (no minimum)" />
            </div>
            <div>
              <label className="label-alona">Usage Limit (optional)</label>
              <input type="number" min="1" value={form.usage_limit} onChange={e => setForm(f => ({ ...f, usage_limit: e.target.value }))}
                className="input-alona mt-1" placeholder="Leave empty = unlimited" />
            </div>
            <StoreSelectField
              label="Store Assignment *"
              stores={stores}
              value={form.store_id}
              onChange={(storeId) => setForm((f) => ({ ...f, store_id: storeId }))}
              isEditing={Boolean(editingId)}
              className="md:col-span-2"
            />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
              className="accent-neon w-4 h-4" />
            <span className="text-white/70">Active (customers can use this coupon)</span>
          </label>
          <div className="flex gap-3">
            <button type="submit" disabled={saving}
              className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
              {saving ? 'Saving...' : 'Save Coupon'}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }}
              className="px-8 py-2.5 bg-white/10 text-white/70 rounded-xl text-sm hover:bg-white/15">Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
      ) : coupons.length === 0 ? (
        <div className="text-center py-16 text-white/30">No coupons yet.</div>
      ) : (
        <div className="space-y-3">
          {coupons.map(c => (
            <div key={c.id} className={`glass border rounded-xl p-4 flex items-center gap-4 ${c.is_active ? 'border-white/10' : 'border-white/5 opacity-60'}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <code className="text-neon font-bold font-mono text-base">{c.code}</code>
                  <span className="text-xs bg-neon/10 text-neon px-2 py-0.5 rounded">
                    {c.discount_type === 'percentage' ? `${c.discount_value}% OFF` : `₹${c.discount_value} OFF`}
                  </span>
                  {c.min_order_amount > 0 && (
                    <span className="text-xs text-white/40">Min order ₹{c.min_order_amount}</span>
                  )}
                  {c.store_id && storeMap[c.store_id] ? (
                    <span className="text-xs text-white/50">{storeMap[c.store_id].name}</span>
                  ) : (
                    <span className="text-xs text-amber-400">Unassigned</span>
                  )}
                </div>
                <p className="text-xs text-white/30 mt-1">
                  Used {c.used_count ?? c.usage_count ?? 0} times {c.usage_limit ? `/ ${c.usage_limit}` : '(unlimited)'}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleToggle(c)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${c.is_active ? 'bg-green-500/15 text-green-400' : 'bg-white/10 text-white/40'}`}>
                  {c.is_active ? '🟢 Active' : '⚫ Off'}
                </button>
                <button onClick={() => handleEdit(c)} className="px-3 py-1.5 bg-blue-500/15 text-blue-400 rounded-lg text-xs">Edit</button>
                <button onClick={() => handleDelete(c.id)} className="px-3 py-1.5 bg-red-500/15 text-red-400 rounded-lg text-xs">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// PAGE TEXT TAB
// ══════════════════════════════════════════════════════════════
function PageTextTab() {
  const SECTIONS = [
    { key: 'homepage_tagline', label: 'Homepage Tagline', placeholder: 'Fresh Fit — Served Hot' },
    { key: 'homepage_description', label: 'Homepage Description', placeholder: 'Premium men\'s streetwear. No rules. No limits. Just heat.' },
    { key: 'about_text', label: 'About / Brand Story', placeholder: 'ALONA LABEL is...' },
    { key: 'wholesale_intro', label: 'Wholesale Page Intro', placeholder: 'Partner with us for premium wholesale...' },
    { key: 'customization_intro', label: 'Customization Page Intro', placeholder: 'Design your own custom T-shirts...' },
  ];

  const [contents, setContents] = useState({});
  const [saving, setSaving] = useState({});

  useEffect(() => {
    supabase.from('site_content').select('section_key, text_content')
      .in('section_key', SECTIONS.map(s => s.key))
      .then(({ data }) => {
        const map = {};
        (data || []).forEach(d => { map[d.section_key] = d.text_content; });
        setContents(map);
      });
  }, []);

  const handleSave = async (key) => {
    setSaving(s => ({ ...s, [key]: true }));
    const { error } = await supabase.from('site_content').upsert({
      section_key: key,
      text_content: contents[key] || '',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'section_key' });
    if (error) toast.error('Save failed: ' + error.message);
    else toast.success('Saved!');
    setSaving(s => ({ ...s, [key]: false }));
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {SECTIONS.map(section => (
        <div key={section.key} className="glass border border-white/10 rounded-xl p-5 space-y-3">
          <label className="block text-sm font-bold text-white">{section.label}</label>
          <textarea
            rows={3}
            value={contents[section.key] || ''}
            onChange={e => setContents(c => ({ ...c, [section.key]: e.target.value }))}
            className="input-alona resize-none w-full"
            placeholder={section.placeholder}
          />
          <button onClick={() => handleSave(section.key)} disabled={saving[section.key]}
            className="px-6 py-2 gradient-neon text-black font-bold rounded-lg text-sm disabled:opacity-50">
            {saving[section.key] ? 'Saving...' : 'Save'}
          </button>
        </div>
      ))}
    </div>
  );
}

AdminContent.isAdminPage = true;
