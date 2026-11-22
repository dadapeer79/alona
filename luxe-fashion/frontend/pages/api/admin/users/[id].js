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
  const user = await getUser(req);
  if (!(await isAdmin(user))) return res.status(403).json({ error: 'Admin access required' });

  if (req.method === 'PATCH') {
    const { id } = req.query;

    // Fetch current status
    const { data: profile, error: fetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id, is_active')
      .eq('id', id)
      .single();

    if (fetchErr || !profile) return res.status(404).json({ error: 'User not found' });

    const { data: updated, error } = await supabaseAdmin
      .from('profiles')
      .update({ is_active: !profile.is_active })
      .eq('id', id)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, user: updated });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
