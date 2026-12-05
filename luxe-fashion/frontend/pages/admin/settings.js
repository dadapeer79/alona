import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import { useWhatsAppStore, validateAndNormalizeWhatsAppNumber } from '../../lib/whatsapp';
import toast from 'react-hot-toast';

export default function AdminSettings() {
  const [loading, setLoading] = useState(false);
  
  // Settings State
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [shippingFlatRate, setShippingFlatRate] = useState('');
  const [freeShippingThreshold, setFreeShippingThreshold] = useState('');

  useEffect(() => {
    let active = true;
    const fetchSettings = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        const res = await fetch('/api/admin/settings', {
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        const json = await res.json();
        if (!active) return;
        if (res.ok && json?.settings) {
          const data = json.settings;
          setWhatsappNumber(data.whatsapp_number || '');
          setContactEmail(data.contact_email || '');
          setStoreAddress(data.store_address || '');
          setShippingFlatRate(data.shipping_flat_rate ?? '');
          setFreeShippingThreshold(data.free_shipping_threshold ?? '');
        } else if (res.status !== 404) {
          throw new Error(json?.error || 'Failed to load settings');
        }
      } catch (error) {
        if (active) toast.error('Failed to load settings');
      }
    };
    fetchSettings();
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validateAndNormalizeWhatsAppNumber(whatsappNumber);
    if (!validation.valid) {
      toast.error(validation.error);
      return;
    }

    setLoading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error('Admin session expired. Please log in again.');
        return;
      }

      const payload = {
        whatsapp_number: validation.number,
        contact_email: contactEmail,
        store_address: storeAddress,
        shipping_flat_rate: parseFloat(shippingFlatRate) || 0,
        free_shipping_threshold: parseFloat(freeShippingThreshold) || 0,
      };

      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save settings');

      const savedNumber = data.settings?.whatsapp_number || validation.number;
      setWhatsappNumber(savedNumber);
      useWhatsAppStore.getState().setWhatsAppNumber(savedNumber);
      toast.success('Settings updated successfully');
    } catch (error) {
      toast.error('Error saving settings: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="p-8 max-w-4xl">
        <h1 className="text-3xl font-heading font-bold mb-8">Site Settings</h1>
        
        <form onSubmit={handleSubmit} className="space-y-6 glass p-8 rounded-2xl border border-white/5">
          <div>
            <h2 className="text-xl font-bold mb-4">Contact & Social</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-white/60 uppercase mb-2">WhatsApp Business Number (with country code)</label>
                <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="e.g. 919876543210" className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white" />
              </div>
              <div>
                <label className="block text-xs text-white/60 uppercase mb-2">Contact Email</label>
                <input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white" />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/5">
            <h2 className="text-xl font-bold mb-4">Store Info</h2>
            <div>
              <label className="block text-xs text-white/60 uppercase mb-2">Store Address</label>
              <textarea rows="3" value={storeAddress} onChange={(e) => setStoreAddress(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white" />
            </div>
          </div>

          <div className="pt-6 border-t border-white/5">
            <h2 className="text-xl font-bold mb-4">Shipping Config</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-white/60 uppercase mb-2">Flat Rate Shipping (₹)</label>
                <input type="number" value={shippingFlatRate} onChange={(e) => setShippingFlatRate(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white" />
              </div>
              <div>
                <label className="block text-xs text-white/60 uppercase mb-2">Free Shipping Threshold (₹)</label>
                <input type="number" value={freeShippingThreshold} onChange={(e) => setFreeShippingThreshold(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white" />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/5 flex justify-end">
            <button type="submit" disabled={loading} className="px-8 bg-neon text-black font-bold py-3 rounded-lg hover:bg-[#b0933c] transition-colors">
              {loading ? 'Saving...' : 'Save All Settings'}
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}

AdminSettings.isAdminPage = true;
