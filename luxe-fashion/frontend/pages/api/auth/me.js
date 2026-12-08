import { supabaseAdmin, requireAuth } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const auth = await requireAuth(req, res);
  if (!auth) return;
  const { user } = auth;

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !profile) return res.status(404).json({ success: false, message: 'Profile not found' });

  return res.json({ success: true, user: { ...profile, email: user.email } });
}
