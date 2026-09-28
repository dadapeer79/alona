import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuthStore } from '../../lib/store';

// /admin → redirect to products if logged in, login if not
export default function AdminIndex() {
  const router = useRouter();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user?.role === 'admin') router.replace('/admin/products');
    else router.replace('/admin/login');
  }, [user]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505]">
      <div className="animate-spin w-8 h-8 border-2 border-neon border-t-transparent rounded-full" />
    </div>
  );
}

AdminIndex.noLayout = true;
