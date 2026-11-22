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
  if (!user) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const { addressId } = req.query;
  if (!addressId) return res.status(400).json({ success: false, message: 'Address ID is required' });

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
  const addressIndex = addresses.findIndex((addr) => addr.id === addressId);

  if (addressIndex === -1) {
    return res.status(404).json({ success: false, message: 'Address not found' });
  }

  if (req.method === 'PUT') {
    const updates = req.body || {};

    // If this address is being set as default, unset all others first
    if (updates.isDefault) {
      addresses = addresses.map((addr) => ({ ...addr, isDefault: false }));
    }

    // Merge updates into the existing address
    addresses[addressIndex] = {
      ...addresses[addressIndex],
      ...updates,
      id: addressId, // Preserve the original id
    };

    const { data: updatedProfile, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ addresses, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select()
      .single();

    if (updateError) {
      return res.status(500).json({ success: false, message: 'Failed to update address' });
    }

    return res.json({
      success: true,
      addresses: updatedProfile.addresses,
      address: addresses[addressIndex],
    });
  }

  if (req.method === 'DELETE') {
    addresses.splice(addressIndex, 1);

    const { data: updatedProfile, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ addresses, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select()
      .single();

    if (updateError) {
      return res.status(500).json({ success: false, message: 'Failed to delete address' });
    }

    return res.json({
      success: true,
      addresses: updatedProfile.addresses,
      message: 'Address deleted successfully',
    });
  }

  return res.status(405).end();
}
