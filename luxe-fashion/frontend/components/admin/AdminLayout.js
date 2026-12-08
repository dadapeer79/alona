// ============================================
// ADMIN LAYOUT — Core Store, Reviews, Content & Settings Sidebar
// ============================================
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuthStore } from '../../lib/store';
import { supabase } from '../../lib/supabase';

const NAV = [
  { icon: '🏪', label: 'Store Manager',     href: '/admin/stores' },
  { icon: '⭐', label: 'Reviews',            href: '/admin/reviews' },
  { icon: '🌐', label: 'Website Content',    href: '/admin/content' },
  { icon: '👤', label: 'Profile & Settings', href: '/admin/profile' },
];

export default function AdminLayout({ children }) {
  const router = useRouter();
  const { user, setUser, logout } = useAuthStore();
  const [verifiedAdmin, setVerifiedAdmin] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Sync Supabase session & verify active admin role strictly against Supabase (never trust localStorage alone)
  useEffect(() => {
    let cancelled = false;

    const syncSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const { data: profile, error: profileErr } = await supabase
            .from('profiles')
            .select('id, role, is_active')
            .eq('id', session.user.id)
            .single();

          if (cancelled) return;

          if (!profileErr && profile?.id === session.user.id && profile?.role === 'admin' && profile?.is_active !== false) {
            setUser({
              id: session.user.id,
              email: session.user.email,
              role: 'admin',
              name: session.user.user_metadata?.name || 'Administrator',
            });
            setVerifiedAdmin(true);
            return;
          }

          // Authenticated non-admin or suspended account — deny access cleanly
          setVerifiedAdmin(false);
          await supabase.auth.signOut();
          setUser(null);
          router.replace('/admin/login');
          return;
        }
      } catch {
        // Fall through to fail-closed redirect
      }

      if (cancelled) return;
      setVerifiedAdmin(false);
      setUser(null);
      router.replace('/admin/login');
    };

    syncSession();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setVerifiedAdmin(false);
        setUser(null);
        router.replace('/admin/login');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        syncSession();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  // Block rendering children until real Supabase session & DB admin role are verified
  if (!verifiedAdmin || !user || user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="animate-spin w-8 h-8 border-2 border-neon border-t-transparent rounded-full" />
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  return (
    <div className="min-h-screen bg-[#050505] flex flex-col lg:flex-row">
      {/* ── Mobile / Tablet Top Header ── */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 h-14 px-4 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            aria-label="Toggle admin menu"
            className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/5"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-heading text-sm font-bold tracking-widest text-white">ALONA ADMIN</span>
        </div>
        <Link href="/" target="_blank" className="text-xs text-neon hover:underline">
          View Site ↗
        </Link>
      </div>

      {/* ── Mobile Drawer Backdrop ── */}
      {mobileNavOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/70 backdrop-blur-sm"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={`w-60 fixed left-0 top-0 bottom-0 z-40 bg-[#0a0a0a] border-r border-white/5 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo */}
        <div className="flex items-center justify-between gap-3 px-5 py-5 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 gradient-neon rounded-lg flex items-center justify-center flex-shrink-0">
              <span className="text-black font-bold text-sm">A</span>
            </div>
            <div>
              <p className="font-heading text-sm font-bold tracking-widest text-white">ALONA</p>
              <p className="text-[10px] text-white/30">Admin Panel</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden text-white/40 hover:text-white text-sm p-1"
            aria-label="Close admin menu"
          >
            ✕
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV.map(item => {
            const active = router.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all ${
                  active
                    ? 'bg-neon/10 text-neon border border-neon/20 font-semibold'
                    : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="text-base flex-shrink-0">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom */}
        <div className="p-3 border-t border-white/5 space-y-1">
          <div className="px-4 py-2 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full gradient-neon flex items-center justify-center text-black font-bold text-sm flex-shrink-0">
              {user?.email?.[0]?.toUpperCase() || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-white truncate">{user?.name || 'Administrator'}</p>
              <p className="text-[10px] text-white/30 truncate">{user?.email}</p>
            </div>
          </div>
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-3 px-4 py-2.5 text-white/30 hover:text-white text-xs transition-colors rounded-xl hover:bg-white/5"
          >
            <span className="text-base">🌐</span>
            View Site
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 text-red-400/60 hover:text-red-400 text-xs transition-colors w-full rounded-xl hover:bg-red-500/5"
          >
            <span className="text-base">🚪</span>
            Logout
          </button>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="flex-1 ml-0 lg:ml-60 pt-14 lg:pt-0 min-h-screen overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
