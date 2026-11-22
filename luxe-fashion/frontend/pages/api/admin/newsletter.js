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
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const user = await getUser(req);
  if (!(await isAdmin(user))) return res.status(403).json({ error: 'Admin access required' });

  const { data: subscribers, error } = await supabaseAdmin
    .from('newsletter_subscribers')
    .select('id, email, subscribed_at, is_active')
    .eq('is_active', true)
    .order('subscribed_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  return res.status(200).json({ success: true, subscribers: subscribers || [] });
}
