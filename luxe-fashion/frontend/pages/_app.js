// ============================================
// _app.js - Next.js App Root
// ============================================
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from '../lib/store';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import CartDrawer from '../components/cart/CartDrawer';
import CustomCursor from '../components/ui/CustomCursor';
import AnnouncementBar from '../components/ui/AnnouncementBar';
import { trackPageView } from '../lib/analytics';
import { checkSupabaseHealth } from '../lib/supabaseHealth';
import { useWhatsAppStore } from '../lib/whatsapp';
import '../styles/globals.css';

// Google Fonts loaded via _document.js
export default function App({ Component, pageProps }) {
  const router = useRouter();

  useEffect(() => {
    const onRouteChangeComplete = (url) => {
      trackPageView(url);
    };

    trackPageView(router.asPath);
    router.events.on('routeChangeComplete', onRouteChangeComplete);

    // Initial Supabase health check & WhatsApp settings load on app load
    checkSupabaseHealth(true);
    useWhatsAppStore.getState().fetchWhatsAppNumber(true);

    // Smart visibility check - verify DB & refresh settings if user returns after inactivity
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkSupabaseHealth(false);
        useWhatsAppStore.getState().fetchWhatsAppNumber(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      router.events.off('routeChangeComplete', onRouteChangeComplete);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [router]);

  // Check if page uses a custom layout (admin pages)
  // Support both .isAdminPage and .adminLayout flags for backward compat
  const isAdmin = Component.isAdminPage || Component.adminLayout;
  const noLayout = Component.noLayout;

  if (noLayout) {
    return (
      <>
        <Toaster position="top-right" toastOptions={{
          style: { background: '#1a1a1a', color: '#fafafa', border: '1px solid rgba(255,255,255,0.1)' },
        }} />
        <Component {...pageProps} />
      </>
    );
  }

  if (isAdmin) {
    return (
      <>
        <CustomCursor />
        <Toaster position="top-right" toastOptions={{
          style: { background: '#1a1a1a', color: '#fafafa', border: '1px solid rgba(201, 168, 76, 0.3)' },
        }} />
        <Component {...pageProps} />
      </>
    );
  }

  return (
    <>
      {/* Custom cursor (hidden on mobile) */}
      <CustomCursor />

      {/* Toast notifications */}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: '#1a1a1a',
            color: '#fafafa',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '12px',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: '#c9a84c', secondary: '#0a0a0a' } },
        }}
      />

      {/* Fixed Header Stack: Announcement Bar + Navigation */}
      <header className="fixed top-0 left-0 right-0 z-50">
        <AnnouncementBar />
        <Navbar />
      </header>

      {/* Cart Drawer */}
      <CartDrawer />

      {/* Page Content */}
      <main>
        <Component {...pageProps} />
      </main>

      {/* Footer */}
      <Footer />
    </>
  );
}
