import { supabaseAdmin, requireAuth } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAuth(req, res);
  if (!auth) return;
  const { user } = auth;

  if (req.method === 'GET') {
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error || !profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    return res.json({ success: true, user: { ...profile, email: user.email } });
  }

  if (req.method === 'PUT') {
    const { name, gender, dateOfBirth } = req.body || {};

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (gender !== undefined) updates.gender = gender;
    if (dateOfBirth !== undefined) updates.date_of_birth = dateOfBirth;
    updates.updated_at = new Date().toISOString();

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single();

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to update profile' });
    }

    return res.json({ success: true, user: { ...profile, email: user.email } });
  }

  return res.status(405).end();
}
