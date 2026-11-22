import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

export default function AdminBanners() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: '', subtitle: '', button_text: 'Shop Now', button_link: '/shop', image_url: '', is_active: true, display_order: 0 });
  const [editingId, setEditingId] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.role !== 'admin') { router.push('/admin/login'); return; }
    fetchBanners();
  }, [user]);

  const fetchBanners = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('hero_banners').select('*').order('display_order');
    if (error) toast.error('Failed to load banners');
    else setBanners(data || []);
    setLoading(false);
  };

  const handleImageUpload = async () => {
    if (!imageFile) return null;
    const ext = imageFile.name.split('.').pop();
    const filename = `banners/${Date.now()}.${ext}`;
    const { data, error } = await supabase.storage.from('media').upload(filename, imageFile, { upsert: true });
    if (error) { toast.error('Image upload failed: ' + error.message); return null; }
    const { data: urlData } = supabase.storage.from('media').getPublicUrl(data.path);
    return urlData.publicUrl;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let imageUrl = form.image_url;
      if (imageFile) {
        const url = await handleImageUpload();
        if (url) imageUrl = url;
      }

      const payload = { ...form, image_url: imageUrl };

      if (editingId) {
        const { error } = await supabase.from('hero_banners').update(payload).eq('id', editingId);
        if (error) throw error;
        toast.success('Banner updated!');
      } else {
        const { error } = await supabase.from('hero_banners').insert(payload);
        if (error) throw error;
        toast.success('Banner created!');
      }
      resetForm();
      fetchBanners();
    } catch (err) {
      toast.error(err.message || 'Save failed');
    }
    setSaving(false);
  };

  const resetForm = () => {
    setForm({ title: '', subtitle: '', button_text: 'Shop Now', button_link: '/shop', image_url: '', is_active: true, display_order: 0 });
    setEditingId(null);
    setImageFile(null);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this banner?')) return;
    const { error } = await supabase.from('hero_banners').delete().eq('id', id);
    if (error) toast.error('Delete failed');
    else { toast.success('Banner deleted'); fetchBanners(); }
  };

  const handleToggle = async (b) => {
    const { error } = await supabase.from('hero_banners').update({ is_active: !b.is_active }).eq('id', b.id);
    if (error) toast.error('Update failed');
    else { toast.success('Updated'); fetchBanners(); }
  };

  return (
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-7xl mx-auto w-full">
        <h1 className="text-3xl font-heading font-bold tracking-widest uppercase text-white mb-8">Hero Banners</h1>

      <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 mb-8 space-y-4">
        <h2 className="text-xl font-bold">{editingId ? 'Edit Banner' : 'Add New Banner'}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-white/50 uppercase tracking-wider">Title</label>
            <input value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))} className="input-alona mt-1" placeholder="New Arrivals Drop" />
          </div>
          <div>
            <label className="text-xs text-white/50 uppercase tracking-wider">Subtitle</label>
            <input value={form.subtitle} onChange={e => setForm(f => ({...f, subtitle: e.target.value}))} className="input-alona mt-1" placeholder="Premium streetwear" />
          </div>
          <div>
            <label className="text-xs text-white/50 uppercase tracking-wider">Button Text</label>
            <input value={form.button_text} onChange={e => setForm(f => ({...f, button_text: e.target.value}))} className="input-alona mt-1" placeholder="Shop Now" />
          </div>
          <div>
            <label className="text-xs text-white/50 uppercase tracking-wider">Button Link</label>
            <input value={form.button_link} onChange={e => setForm(f => ({...f, button_link: e.target.value}))} className="input-alona mt-1" placeholder="/shop" />
          </div>
        </div>

        <div>
          <label className="text-xs text-white/50 uppercase tracking-wider">Banner Image</label>
          <input type="file" accept="image/*" onChange={e => setImageFile(e.target.files[0])} className="block mt-2 text-sm text-white/60" />
          {form.image_url && <img src={form.image_url} alt="" className="mt-2 h-24 rounded-lg object-cover" />}
        </div>

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({...f, is_active: e.target.checked}))} className="accent-neon w-4 h-4" />
          Active (show on homepage)
        </label>

        <div className="flex gap-4">
          <button type="submit" disabled={saving} className="px-8 py-3 gradient-neon text-black font-bold rounded-xl disabled:opacity-50">
            {saving ? 'Saving...' : (editingId ? 'Update Banner' : 'Save Banner')}
          </button>
          {editingId && <button type="button" onClick={resetForm} className="px-8 py-3 glass text-white/60 rounded-xl">Cancel</button>}
        </div>
      </form>

      {/* BANNERS LIST */}
      {loading ? (
        <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
      ) : banners.length === 0 ? (
        <p className="text-center py-10 text-white/30">No banners found. Create one.</p>
      ) : (
        <div className="space-y-3">
          {banners.map(b => (
            <div key={b.id} className={`glass border rounded-xl p-4 flex items-center gap-4 ${b.is_active ? 'border-white/10' : 'border-white/5 opacity-50'}`}>
              {b.image_url ? (
                <img src={b.image_url} alt={b.title} className="w-20 h-12 object-cover rounded-lg flex-shrink-0" />
              ) : (
                <div className="w-20 h-12 bg-white/5 rounded-lg flex-shrink-0 flex items-center justify-center text-white/20 text-xs">No img</div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-white truncate">{b.title || '(No title)'}</p>
                <p className="text-xs text-white/40">{b.subtitle} · → {b.button_link}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleToggle(b)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${b.is_active ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white/40'}`}>
                  {b.is_active ? 'Live' : 'Hidden'}
                </button>
                <button onClick={() => { setForm(b); setEditingId(b.id); }} className="px-3 py-1.5 bg-blue-500/20 text-blue-400 rounded-lg text-xs">Edit</button>
                <button onClick={() => handleDelete(b.id)} className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg text-xs">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </AdminLayout>
  );
}

AdminBanners.adminLayout = true;
