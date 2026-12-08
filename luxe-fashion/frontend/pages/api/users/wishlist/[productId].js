import { supabaseAdmin, requireAuth } from '../../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const auth = await requireAuth(req, res);
  if (!auth) return;
  const { user } = auth;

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
