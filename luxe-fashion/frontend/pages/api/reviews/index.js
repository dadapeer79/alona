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
  if (req.method === 'POST') {
    const user = await getUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { productId, rating, title, comment, images } = req.body;
    if (!productId || !rating) {
      return res.status(400).json({ error: 'productId and rating are required' });
    }

    // Verify purchase: check if user has a delivered order containing this product
    const { data: orders, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select('id, items')
      .eq('user_id', user.id)
      .eq('order_status', 'delivered');

    if (orderErr) return res.status(500).json({ error: orderErr.message });

    const hasPurchased = orders?.some(order => {
      const items = Array.isArray(order.items) ? order.items : [];
      return items.some(item => item.productId === productId || item.product_id === productId);
    });

    if (!hasPurchased) {
      return res.status(403).json({ error: 'You can only review products you have purchased and received.' });
    }

    // Insert review
    const { data: review, error: insertErr } = await supabaseAdmin
      .from('reviews')
      .insert({
        user_id: user.id,
        product_id: productId,
        rating,
        title: title || '',
        comment: comment || '',
        images: images || [],
        is_approved: false,
      })
      .select()
      .single();

    if (insertErr) {
      // Unique constraint violation (already reviewed)
      if (insertErr.code === '23505') {
        return res.status(400).json({ error: 'You have already reviewed this product.' });
      }
      return res.status(500).json({ error: insertErr.message });
    }

    // Recalculate avg rating and num_reviews for product
    const { data: stats } = await supabaseAdmin
      .from('reviews')
      .select('rating')
      .eq('product_id', productId)
      .eq('is_approved', true);

    if (stats && stats.length > 0) {
      const avg = stats.reduce((sum, r) => sum + r.rating, 0) / stats.length;
      await supabaseAdmin
        .from('products')
        .update({ rating: Math.round(avg * 10) / 10, num_reviews: stats.length })
        .eq('id', productId);
    }

    return res.status(201).json({ success: true, review });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
