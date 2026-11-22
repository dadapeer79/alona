import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Valid email is required' });
  }

  // Check if exists
  const { data: existing } = await supabaseAdmin
    .from('newsletter_subscribers')
    .select('id, is_active')
    .eq('email', email.toLowerCase().trim())
    .single();

  if (existing) {
    if (existing.is_active) {
      return res.status(200).json({ success: true, message: 'You are already subscribed!' });
    }
    // Re-subscribe
    const { error } = await supabaseAdmin
      .from('newsletter_subscribers')
      .update({ is_active: true, subscribed_at: new Date().toISOString() })
      .eq('id', existing.id);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, message: 'You have been re-subscribed!' });
  }

  // New subscriber
  const { error } = await supabaseAdmin
    .from('newsletter_subscribers')
    .insert({ email: email.toLowerCase().trim(), is_active: true, subscribed_at: new Date().toISOString() });

  if (error) {
    if (error.code === '23505') {
      return res.status(200).json({ success: true, message: 'You are already subscribed!' });
    }
    return res.status(500).json({ error: error.message });
  }

  return res.status(201).json({ success: true, message: 'Successfully subscribed to newsletter!' });
}
