import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

export default function AdminLogin() {
  const router = useRouter();
  const { user, setUser } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Verify live Supabase session + active admin role before auto-redirecting (never trust localStorage alone)
  useEffect(() => {
    let cancelled = false;
    const verifyActiveSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        if (!cancelled && user?.role === 'admin') {
          setUser(null);
        }
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, email, role, is_active')
        .eq('id', session.user.id)
        .single();

      if (cancelled) return;
      if (profile?.role === 'admin' && profile?.is_active !== false) {
        setUser({
          id: session.user.id,
          email: session.user.email,
          role: 'admin',
          name: session.user.user_metadata?.name || 'Administrator',
        });
        router.replace('/admin/stores');
      }
    };

    verifyActiveSession().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please enter email and password.');
      return;
    }
    setLoading(true);

    try {
      // 1. Sign in with Supabase Auth (real auth — no bypass)
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) throw authError;

      // 2. Verify active admin role in profiles table
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, email, role, is_active')
        .eq('id', authData.user.id)
        .single();

      if (profileError || profile?.role !== 'admin' || profile?.is_active === false) {
        await supabase.auth.signOut();
        throw new Error('Access denied. You are not an authorized administrator.');
      }

      // 3. Store user info in zustand
      setUser({
        id: authData.user.id,
        email: authData.user.email,
        role: profile.role,
        name: authData.user.user_metadata?.name || 'Administrator',
      });

      toast.success('Welcome back, Admin!');
      router.replace('/admin/stores');
    } catch (error) {
      toast.error(error.message || 'Invalid credentials or unauthorized access.');
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 gradient-neon rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(200,255,0,0.3)]">
            <span className="text-black font-bold text-2xl">A</span>
          </div>
          <h1 className="text-3xl font-heading font-bold text-white tracking-[0.2em]">ALONA ADMIN</h1>
          <p className="text-white/30 mt-2 text-sm">Secure access via Supabase Auth</p>
        </div>

        <form onSubmit={handleLogin} className="glass border border-white/10 rounded-3xl p-8 space-y-6">
          <div>
            <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-2">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:outline-none focus:border-neon/60 transition-colors"
              placeholder="Enter admin email"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-2">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/20 focus:outline-none focus:border-neon/60 transition-colors"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 gradient-neon rounded-xl text-black font-bold tracking-widest uppercase hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
                Authenticating...
              </span>
            ) : 'Secure Login'}
          </button>

          <p className="text-center text-xs text-white/20">
            Powered by Supabase Auth · ALONA LABEL Admin System
          </p>
        </form>
      </div>
    </div>
  );
}

AdminLogin.noLayout = true;
