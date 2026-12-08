import { supabaseAdmin, requireAdmin } from '../../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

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
