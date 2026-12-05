import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../lib/store';
import { useWhatsAppStore, validateAndNormalizeWhatsAppNumber } from '../../lib/whatsapp';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';

export default function AdminProfile() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Settings
  const [whatsapp, setWhatsapp] = useState('');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Load settings on mount from protected admin API (single source of truth: id = 'global')
  useEffect(() => {
    if (user?.role !== 'admin') return;
    let active = true;
    const loadSettings = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          if (active) setSettingsLoaded(true);
          return;
        }

        const res = await fetch('/api/admin/settings', {
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        const json = await res.json();
        if (!active) return;
        if (res.ok && json?.settings) {
          setWhatsapp(json.settings.whatsapp_number || '');
        } else if (res.status !== 404) {
          toast.error(json?.error || 'Failed to load website settings');
        }
      } catch (err) {
        if (active) toast.error('Failed to load website settings');
      } finally {
        if (active) setSettingsLoaded(true);
      }
    };
    loadSettings();
    return () => { active = false; };
  }, [user]);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success('Password updated successfully!');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      toast.error(error.message || 'Error updating password');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const validation = validateAndNormalizeWhatsAppNumber(whatsapp);
    if (!validation.valid) {
      toast.error(validation.error);
      return;
    }

    setSavingSettings(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error('Admin session expired. Please log in again.');
        return;
      }

      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ whatsapp_number: validation.number }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to save settings');
        return;
      }

      const savedNumber = data.settings?.whatsapp_number || validation.number;
      setWhatsapp(savedNumber);
      useWhatsAppStore.getState().setWhatsAppNumber(savedNumber);
      toast.success('Settings saved!');
    } catch (err) {
      toast.error('Save failed: ' + (err.message || 'Network error'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/admin/login');
  };

  return (
    <AdminLayout>
      <div className="p-6 md:p-8 max-w-2xl space-y-8">
        <h1 className="text-2xl font-heading font-bold tracking-widest uppercase text-white">Profile & Settings</h1>

        {/* Account Info */}
        <div className="glass border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">👤 Account</h2>
          <div className="flex items-center gap-4 bg-white/5 p-4 rounded-xl">
            <div className="w-14 h-14 rounded-full gradient-neon flex items-center justify-center text-black font-bold text-xl flex-shrink-0">
              {user?.email?.[0]?.toUpperCase() || 'A'}
            </div>
            <div>
              <p className="font-bold text-white">{user?.name || 'Administrator'}</p>
              <p className="text-white/50 text-sm">{user?.email}</p>
              <span className="text-xs text-neon font-bold uppercase tracking-widest mt-1 block">Admin</span>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="glass border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">🔑 Change Password</h2>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="label-alona">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="input-alona mt-1"
              />
            </div>
            <div>
              <label className="label-alona">Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="input-alona mt-1"
              />
            </div>
            <button type="submit" disabled={loading || !newPassword}
              className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Settings */}
        <div className="glass border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">⚙️ Website Settings</h2>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="label-alona">WhatsApp Business Number (with country code)</label>
              <input
                value={whatsapp}
                onChange={e => setWhatsapp(e.target.value)}
                className="input-alona mt-1 font-mono"
                placeholder="919876543210"
              />
              <p className="text-white/30 text-xs mt-1">
                Country code + digits only, without + or spaces (e.g. 919876543210). Used for all WhatsApp order and enquiry links.
              </p>
            </div>
            <button type="submit" disabled={savingSettings}
              className="px-8 py-2.5 gradient-neon text-black font-bold rounded-xl disabled:opacity-50 text-sm">
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        </div>

        {/* Logout */}
        <div className="glass border border-red-500/10 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-3">🚪 Logout</h2>
          <p className="text-white/40 text-sm mb-4">You will be redirected to the login page.</p>
          <button onClick={handleLogout}
            className="px-8 py-2.5 bg-red-500/15 text-red-400 font-bold rounded-xl hover:bg-red-500/25 text-sm transition-colors">
            Logout from Admin
          </button>
        </div>
      </div>
    </AdminLayout>
  );
}

AdminProfile.isAdminPage = true;
