import { supabaseAdmin, requireAdmin } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { data: subscribers, error } = await supabaseAdmin
    .from('newsletter_subscribers')
    .select('id, email, subscribed_at, is_active')
    .eq('is_active', true)
    .order('subscribed_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  return res.status(200).json({ success: true, subscribers: subscribers || [] });
}
