import { supabaseAdmin, getAuthenticatedUser } from '../../../../lib/supabaseAdmin';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { productId } = req.query;
  if (!productId || !UUID_RE.test(String(productId))) {
    return res.status(400).json({ error: 'Valid productId is required' });
  }

  const { data: reviews, error } = await supabaseAdmin
    .from('reviews')
    .select('id, user_id, user_name, user_avatar, rating, title, comment, images, is_verified_purchase, created_at, updated_at')
    .eq('product_id', productId)
    .eq('is_approved', true)
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  const currentUser = await getAuthenticatedUser(req);
  let myReview = null;
  if (currentUser?.id) {
    const { data: ownRow } = await supabaseAdmin
      .from('reviews')
      .select('id, user_name, user_avatar, rating, title, comment, images, is_verified_purchase, is_approved, created_at, updated_at')
      .eq('product_id', productId)
      .eq('user_id', currentUser.id)
      .maybeSingle();
    if (ownRow) {
      myReview = ownRow;
    }
  }

  const userIds = [...new Set((reviews || []).map((r) => r.user_id).filter(Boolean))];
  const profileMap = new Map();

  if (userIds.length > 0) {
    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('id, name, avatar')
      .in('id', userIds);

    for (const p of profiles || []) {
      profileMap.set(p.id, p);
    }
  }

  // Never expose user_id publicly
  const sanitized = (reviews || []).map((r) => {
    const profile = r.user_id ? profileMap.get(r.user_id) : null;
    const displayName = r.user_name || profile?.name || (r.is_verified_purchase ? 'Verified Buyer' : 'Customer');
    const displayAvatar = r.user_avatar || profile?.avatar || null;
    return {
      id: r.id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      images: r.images || [],
      is_verified_purchase: Boolean(r.is_verified_purchase),
      user_name: displayName,
      user_avatar: displayAvatar,
      created_at: r.created_at,
      updated_at: r.updated_at,
      profiles: {
        name: displayName,
        avatar: displayAvatar,
      },
    };
  });

  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).json({ success: true, reviews: sanitized, myReview });
}
