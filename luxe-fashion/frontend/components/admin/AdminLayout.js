// ============================================
// ADMIN LAYOUT — Simplified 4-Section Sidebar
// ============================================
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuthStore } from '../../lib/store';
import { supabase } from '../../lib/supabase';

const NAV = [
  { icon: '🛍️', label: 'ALONA Products',         href: '/admin/products' },
  { icon: '📦', label: 'Wholesale / Multi-Brand', href: '/admin/wholesale' },
  { icon: '🎨', label: 'Customization',            href: '/admin/customization' },
  { icon: '⭐', label: 'Reviews',                  href: '/admin/reviews' },
  { icon: '🌐', label: 'Website Content',          href: '/admin/content' },
  { icon: '👤', label: 'Profile & Settings',       href: '/admin/profile' },
];

export default function AdminLayout({ children }) {
  const router = useRouter();
  const { user, setUser, logout } = useAuthStore();

  // Sync Supabase session → zustand on mount (handles page refresh)
  useEffect(() => {
    const syncSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        // Fetch role
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .single();

        if (profile?.role === 'admin') {
          setUser({
            id: session.user.id,
            email: session.user.email,
            role: 'admin',
            name: session.user.user_metadata?.name || 'Administrator',
          });
        } else {
          // Not admin — force logout
          await supabase.auth.signOut();
          setUser(null);
          router.replace('/admin/login');
        }
      } else if (!user) {
        router.replace('/admin/login');
      }
    };

    syncSession();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setUser(null);
        router.replace('/admin/login');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Redirect unauthenticated
  if (!user || user.role !== 'admin') {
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
    <div className="min-h-screen bg-[#050505] flex">
      {/* ── Sidebar ── */}
      <aside className="w-60 fixed left-0 top-0 bottom-0 z-30 bg-[#0a0a0a] border-r border-white/5 flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/5">
          <div className="w-8 h-8 gradient-neon rounded-lg flex items-center justify-center flex-shrink-0">
            <span className="text-black font-bold text-sm">A</span>
          </div>
          <div>
            <p className="font-heading text-sm font-bold tracking-widest text-white">ALONA</p>
            <p className="text-[10px] text-white/30">Admin Panel</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV.map(item => {
            const active = router.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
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
      <main className="flex-1 ml-60 min-h-screen overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
