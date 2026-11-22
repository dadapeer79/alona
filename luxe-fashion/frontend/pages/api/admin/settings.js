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

const DEFAULT_SETTINGS = {
  id: 'main',
  store_name: 'ALONA',
  store_email: '',
  store_phone: '',
  store_address: '',
  currency: 'INR',
  free_shipping_threshold: 999,
  shipping_charge: 99,
  maintenance_mode: false,
  allow_guest_checkout: false,
  meta_title: 'ALONA - Fashion Store',
  meta_description: 'Premium fashion for everyone.',
  social_links: {},
};

export default async function handler(req, res) {
  if (req.method === 'GET') {
    // Upsert id='main' if not exists
    const { data: existing } = await supabaseAdmin
      .from('settings')
      .select('*')
      .eq('id', 'main')
      .single();

    if (existing) {
      return res.status(200).json({ success: true, settings: existing });
    }

    // Insert defaults
    const { data: created, error } = await supabaseAdmin
      .from('settings')
      .upsert({ ...DEFAULT_SETTINGS })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, settings: created });
  }

  if (req.method === 'PUT') {
    const user = await getUser(req);
    if (!(await isAdmin(user))) return res.status(403).json({ error: 'Admin access required' });

    const updates = { ...req.body };
    delete updates.id; // prevent id from being changed

    const { data: settings, error } = await supabaseAdmin
      .from('settings')
      .update(updates)
      .eq('id', 'main')
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, settings });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
