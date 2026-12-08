import { supabaseAdmin, requireAuth, requireAdmin, recordAdminAuditLog } from '../../../lib/supabaseAdmin';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function recalculateProductRating(productId) {
  if (!productId) return;
  const { data: stats } = await supabaseAdmin
    .from('reviews')
    .select('rating')
    .eq('product_id', productId)
    .eq('is_approved', true);

  const count = (stats || []).length;
  const avg = count > 0
    ? Math.round(((stats.reduce((sum, r) => sum + Number(r.rating || 0), 0)) / count) * 10) / 10
    : 0;

  await supabaseAdmin
    .from('products')
    .update({ rating: avg, num_reviews: count })
    .eq('id', productId);
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const { data: reviews, error } = await supabaseAdmin
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    const productIds = [...new Set((reviews || []).map((r) => r.product_id).filter(Boolean))];
    const userIds = [...new Set((reviews || []).map((r) => r.user_id).filter(Boolean))];

    const [prodRes, profRes] = await Promise.all([
      productIds.length > 0
        ? supabaseAdmin.from('products').select('id, name, slug').in('id', productIds)
        : Promise.resolve({ data: [] }),
      userIds.length > 0
        ? supabaseAdmin.from('profiles').select('id, name, email').in('id', userIds)
        : Promise.resolve({ data: [] }),
    ]);

    const prodMap = new Map((prodRes.data || []).map((p) => [p.id, p]));
    const profMap = new Map((profRes.data || []).map((p) => [p.id, p]));

    const enriched = (reviews || []).map((r) => {
      const prof = r.user_id ? profMap.get(r.user_id) : null;
      return {
        ...r,
        user_name: r.user_name || prof?.name || prof?.email?.split('@')[0] || 'Customer',
        product: r.product_id ? prodMap.get(r.product_id) || null : null,
      };
    });

    return res.status(200).json({ success: true, reviews: enriched });
  }

  if (req.method === 'POST') {
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const { user, profile } = auth;

    const { productId, rating, title, comment, images } = req.body || {};
    if (!productId || !UUID_RE.test(String(productId))) {
      return res.status(400).json({ error: 'Valid productId is required' });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
    }

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanComment = typeof comment === 'string' ? comment.trim() : '';
    if (!cleanTitle || !cleanComment) {
      return res.status(400).json({ error: 'Review title and comment are required' });
    }

    const { data: productRow } = await supabaseAdmin
      .from('products')
      .select('id, name, store_id')
      .eq('id', productId)
      .maybeSingle();

    if (!productRow) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Verify purchase: check if user has a delivered order containing this product
    const { data: orders, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select('id, items')
      .eq('user_id', user.id)
      .eq('order_status', 'delivered');

    if (orderErr) return res.status(500).json({ error: orderErr.message });

    const hasPurchased = (orders || []).some((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      return items.some((item) => item.productId === productId || item.product_id === productId);
    });

    if (!hasPurchased) {
      return res.status(403).json({ error: 'You can only review products you have purchased and received.' });
    }

    const safeImages = Array.isArray(images)
      ? images.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)).slice(0, 5)
      : [];

    const reviewerName = profile?.name || user.user_metadata?.name || user.email?.split('@')[0] || 'Verified Buyer';

    // Always force is_approved: false so admin controls review approval
    const { data: review, error: insertErr } = await supabaseAdmin
      .from('reviews')
      .insert({
        user_id: user.id,
        user_name: reviewerName,
        product_id: productId,
        rating: numericRating,
        title: cleanTitle,
        comment: cleanComment,
        images: safeImages,
        is_verified_purchase: true,
        is_approved: false,
      })
      .select('id, product_id, user_name, rating, title, comment, images, is_verified_purchase, is_approved, created_at')
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        return res.status(400).json({ error: 'You have already reviewed this product.' });
      }
      return res.status(500).json({ error: insertErr.message });
    }

    await recalculateProductRating(productId);

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your review has been submitted for admin approval.',
      review,
    });
  }

  if (req.method === 'PATCH') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const { id, is_approved } = req.body || {};
    if (!id || !UUID_RE.test(String(id)) || typeof is_approved !== 'boolean') {
      return res.status(400).json({ error: 'Valid review id and boolean is_approved are required' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('reviews')
      .update({ is_approved, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) {
      return res.status(404).json({ error: error?.message || 'Review not found' });
    }

    await recalculateProductRating(updated.product_id);
    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: is_approved ? 'review_approved' : 'review_hidden',
      entityType: 'review',
      entityId: id,
      details: { product_id: updated.product_id, is_approved },
    });

    return res.status(200).json({ success: true, review: updated });
  }

  if (req.method === 'DELETE') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const id = req.query.id || req.body?.id;
    if (!id || !UUID_RE.test(String(id))) {
      return res.status(400).json({ error: 'Valid review id is required' });
    }

    const { data: existing } = await supabaseAdmin
      .from('reviews')
      .select('id, product_id')
      .eq('id', id)
      .maybeSingle();

    const { error } = await supabaseAdmin.from('reviews').delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });

    if (existing?.product_id) {
      await recalculateProductRating(existing.product_id);
    }

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'review_deleted',
      entityType: 'review',
      entityId: id,
      details: { product_id: existing?.product_id || null },
    });

    return res.status(200).json({ success: true, message: 'Review deleted' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
