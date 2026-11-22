import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  return user;
}

async function isAdmin(user) {
  if (!user) return false;
  const { data } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
  return data?.role === 'admin';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const user = await getUser(req);
  if (!user) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !profile) return res.status(404).json({ success: false, message: 'Profile not found' });

  return res.json({ success: true, user: { ...profile, email: user.email } });
}
