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

  const { productId } = req.query;
  if (!productId) return res.status(400).json({ success: false, message: 'Product ID is required' });

  // Get current wishlist
  const { data: profile, error: fetchError } = await supabaseAdmin
    .from('profiles')
    .select('wishlist')
    .eq('id', user.id)
    .single();

  if (fetchError || !profile) {
    return res.status(404).json({ success: false, message: 'Profile not found' });
  }

  const currentWishlist = Array.isArray(profile.wishlist) ? profile.wishlist : [];
  const isInWishlist = currentWishlist.includes(productId);

  let updatedWishlist;
  if (isInWishlist) {
    // Remove from wishlist
    updatedWishlist = currentWishlist.filter((id) => id !== productId);
  } else {
    // Add to wishlist
    updatedWishlist = [...currentWishlist, productId];
  }

  const { error: updateError } = await supabaseAdmin
    .from('profiles')
    .update({ wishlist: updatedWishlist, updated_at: new Date().toISOString() })
    .eq('id', user.id);

  if (updateError) {
    return res.status(500).json({ success: false, message: 'Failed to update wishlist' });
  }

  return res.json({
    success: true,
    wishlist: updatedWishlist,
    added: !isInWishlist,
  });
}
