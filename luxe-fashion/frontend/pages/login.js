// ============================================
// CUSTOMER LOGIN & REGISTRATION (/login)
// Reuses existing /api/auth/login-password & /api/auth/register + Supabase Auth session
// ============================================
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import toast from 'react-hot-toast';
import { authAPI } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../lib/store';
import { resolveSafeRedirect } from '../lib/authRedirect';

export default function CustomerLoginPage() {
  const router = useRouter();
  const { user, setUser } = useAuthStore();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);

  const targetRedirect = resolveSafeRedirect(router.query.redirect, '/profile');

  // If already signed in with an active Supabase session, return to target redirect
  useEffect(() => {
    if (!router.isReady || !user) return;
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active && session?.access_token) {
        router.replace(targetRedirect);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [router.isReady, user, targetRedirect, router]);

  const syncSupabaseSession = async (resData, fallbackEmail, rawPassword) => {
    if (resData?.token && resData?.refresh_token) {
      await supabase.auth.setSession({
        access_token: resData.token,
        refresh_token: resData.refresh_token,
      });
    } else if (fallbackEmail && rawPassword) {
      await supabase.auth.signInWithPassword({
        email: fallbackEmail,
        password: rawPassword,
      });
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error('Please enter your email or phone number and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await authAPI.loginWithPassword(identifier.trim(), password);
      const data = res.data;
      if (!data?.success || !data?.user) {
        throw new Error(data?.message || 'Invalid credentials');
      }

      await syncSupabaseSession(data, data.user.email, password);
      setUser(data.user);
      toast.success(`Welcome back, ${data.user.name || 'Customer'}!`);
      router.replace(targetRedirect);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regForm.name.trim() || !regForm.email.trim() || !regForm.phone.trim() || !regForm.password) {
      toast.error('Please fill all required registration fields.');
      return;
    }

    setLoading(true);
    try {
      const res = await authAPI.register({
        name: regForm.name.trim(),
        email: regForm.email.trim(),
        phone: regForm.phone.trim(),
        password: regForm.password,
      });
      const data = res.data;
      if (!data?.success || !data?.user) {
        throw new Error(data?.message || 'Registration failed');
      }

      await syncSupabaseSession(data, regForm.email.trim(), regForm.password);
      setUser(data.user);
      toast.success('Account created! Welcome to ALONA LABEL.');
      router.replace(targetRedirect);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <NextSeo title="Sign In — ALONA LABEL" />
      <div className="pt-28 pb-20 min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-md glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="text-center">
            <p className="text-[11px] font-mono text-neon tracking-[0.25em] uppercase mb-2">ALONA LABEL Account</p>
            <h1 className="font-heading text-3xl font-bold text-white">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </h1>
            <p className="text-xs text-white/45 mt-1">
              {mode === 'login'
                ? 'Access your orders, saved addresses, and wishlist.'
                : 'Register once for faster checkout and live order tracking.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'login' ? 'gradient-neon text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'register' ? 'gradient-neon text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="label-alona">Email or 10-Digit Mobile *</label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="input-alona mt-1"
                  placeholder="you@example.com or 9876543210"
                />
              </div>
              <div>
                <label className="label-alona">Password *</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-alona mt-1"
                  placeholder="••••••••"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl hover:shadow-[0_0_20px_rgba(200,255,0,0.3)] transition-all disabled:opacity-50"
              >
                {loading ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="label-alona">Full Name *</label>
                <input
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="Your Name"
                />
              </div>
              <div>
                <label className="label-alona">Email Address *</label>
                <input
                  required
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="label-alona">10-Digit Indian Mobile *</label>
                <input
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="9876543210"
                />
              </div>
              <div>
                <label className="label-alona">Password (min 8 characters) *</label>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={regForm.password}
                  onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                  className="input-alona mt-1"
                  placeholder="At least 8 characters"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl hover:shadow-[0_0_20px_rgba(200,255,0,0.3)] transition-all disabled:opacity-50"
              >
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          <div className="text-center pt-2 border-t border-white/10">
            <Link href="/shop" className="text-xs text-white/45 hover:text-neon transition-colors">
              ← Back to Marketplace
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
