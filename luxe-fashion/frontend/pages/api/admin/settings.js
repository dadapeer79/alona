import { createClient } from '@supabase/supabase-js';
import { SETTINGS_ROW_ID, validateAndNormalizeWhatsAppNumber } from '../../../lib/whatsappValidation';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ADMIN_SETTINGS_FIELDS =
  'id, whatsapp_number, contact_email, store_address, shipping_flat_rate, free_shipping_threshold, updated_at';

async function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) return null;

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

async function isAuthorizedAdmin(user) {
  if (!user?.id) return false;
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (error || !profile) return false;
  return profile.role === 'admin';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'GET' && req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Require real Supabase auth + admin profile role for both GET and PUT
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  if (!(await isAuthorizedAdmin(user))) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  if (req.method === 'GET') {
    const { data: existing, error } = await supabaseAdmin
      .from('settings')
      .select(ADMIN_SETTINGS_FIELDS)
      .eq('id', SETTINGS_ROW_ID)
      .single();

    if (error && error.code !== 'PGRST116') {
      return res.status(500).json({ error: error.message });
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Website settings not found' });
    }

    return res.status(200).json({ success: true, settings: existing });
  }

  // PUT /api/admin/settings
  const body = req.body || {};
  const { data: current } = await supabaseAdmin
    .from('settings')
    .select(ADMIN_SETTINGS_FIELDS)
    .eq('id', SETTINGS_ROW_ID)
    .single();

  const updates = {
    ...(current || {}),
    id: SETTINGS_ROW_ID,
    updated_at: new Date().toISOString(),
  };

  if (body.whatsapp_number !== undefined) {
    const validation = validateAndNormalizeWhatsAppNumber(body.whatsapp_number);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    updates.whatsapp_number = validation.number;
  }

  if (body.contact_email !== undefined) {
    const email = String(body.contact_email).trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid contact email address.' });
    }
    updates.contact_email = email;
  }

  if (body.store_address !== undefined) {
    updates.store_address = String(body.store_address).trim();
  }

  if (body.shipping_flat_rate !== undefined) {
    const flatRate = Number(body.shipping_flat_rate);
    if (Number.isNaN(flatRate) || flatRate < 0) {
      return res.status(400).json({ error: 'Shipping flat rate must be 0 or greater.' });
    }
    updates.shipping_flat_rate = flatRate;
  }

  if (body.free_shipping_threshold !== undefined) {
    const threshold = Number(body.free_shipping_threshold);
    if (Number.isNaN(threshold) || threshold < 0) {
      return res.status(400).json({ error: 'Free shipping threshold must be 0 or greater.' });
    }
    updates.free_shipping_threshold = threshold;
  }

  const { data: settings, error } = await supabaseAdmin
    .from('settings')
    .upsert(updates, { onConflict: 'id' })
    .select(ADMIN_SETTINGS_FIELDS)
    .single();

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ success: true, settings });
}
