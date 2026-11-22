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
  if (req.method !== 'POST') return res.status(405).end();

  const user = await getUser(req);
  if (!user) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const newAddress = req.body || {};

  // Fetch current addresses
  const { data: profile, error: fetchError } = await supabaseAdmin
    .from('profiles')
    .select('addresses')
    .eq('id', user.id)
    .single();

  if (fetchError || !profile) {
    return res.status(404).json({ success: false, message: 'Profile not found' });
  }

  let addresses = Array.isArray(profile.addresses) ? profile.addresses : [];

  // If new address is default, unset isDefault for all existing addresses
  if (newAddress.isDefault) {
    addresses = addresses.map((addr) => ({ ...addr, isDefault: false }));
  }

  // Create new address with generated id
  const addressToAdd = {
    ...newAddress,
    id: Date.now().toString(36),
  };

  addresses.push(addressToAdd);

  const { data: updatedProfile, error: updateError } = await supabaseAdmin
    .from('profiles')
    .update({ addresses, updated_at: new Date().toISOString() })
    .eq('id', user.id)
    .select()
    .single();

  if (updateError) {
    return res.status(500).json({ success: false, message: 'Failed to add address' });
  }

  return res.status(201).json({
    success: true,
    addresses: updatedProfile.addresses,
    address: addressToAdd,
  });
}
