import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';

// /admin → verify live Supabase session & active admin role before routing
export default function AdminIndex() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        if (!cancelled) router.replace('/admin/login');
        return;
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', session.user.id)
        .single();
      if (cancelled) return;
      if (profile?.role === 'admin' && profile?.is_active !== false) {
        router.replace('/admin/stores');
      } else {
        router.replace('/admin/login');
      }
    };
    check().catch(() => {
      if (!cancelled) router.replace('/admin/login');
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505]">
      <div className="animate-spin w-8 h-8 border-2 border-neon border-t-transparent rounded-full" />
    </div>
  );
}

AdminIndex.noLayout = true;
