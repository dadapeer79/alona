// ============================================
// AUTH CALLBACK - Handle Google OAuth redirect
// ============================================
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuthStore } from '../../lib/store';

export default function AuthCallback() {
  const router = useRouter();
  const { fetchUser } = useAuthStore();

  useEffect(() => {
    const { token } = router.query;
    if (token) {
      // Set token and fetch user data
      useAuthStore.getState().setToken(token);
      fetchUser().then(() => {
        const currentUser = useAuthStore.getState().user;
        const nextPath = currentUser?.role === 'admin' ? '/admin' : '/';
        router.replace(nextPath);
      });
    }
  }, [router.query]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-2 border-neon border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-white/60">Completing login...</p>
      </div>
    </div>
  );
}

AuthCallback.noLayout = true;
