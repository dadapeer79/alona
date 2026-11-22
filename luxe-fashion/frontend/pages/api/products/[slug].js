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
  const { slug } = req.query;

  if (req.method === 'GET') {
    // Try by slug first, then by id
    let { data: product, error } = await supabaseAdmin
      .from('products').select('*').eq('slug', slug).eq('is_active', true).single();

    if (!product) {
      ({ data: product, error } = await supabaseAdmin
        .from('products').select('*').eq('id', slug).eq('is_active', true).single());
    }

    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    // Increment view count (non-blocking)
    supabaseAdmin.from('products').update({ view_count: (product.view_count || 0) + 1 }).eq('id', product.id).then(() => {});

    const normalized = {
      ...product,
      is_on_sale: Boolean(product.is_on_sale || (product.sale_price && product.sale_price > 0 && product.sale_price < product.price)),
      isOnSale: Boolean(product.is_on_sale || (product.sale_price && product.sale_price > 0 && product.sale_price < product.price)),
      isNewArrival: product.is_new_arrival,
      isBestseller: product.is_bestseller,
      salePrice: product.sale_price,
      numReviews: product.num_reviews,
    };

    return res.json({ success: true, product: normalized });
  }

  if (req.method === 'PUT') {
    const user = await getUser(req);
    if (!await isAdmin(user)) return res.status(403).json({ success: false, message: 'Admin access required.' });

    const body = req.body;
    const salePrice = body.salePrice !== undefined ? Number(body.salePrice) : (body.sale_price !== undefined ? Number(body.sale_price) : undefined);
    const price = body.price !== undefined ? Number(body.price) : undefined;
    const isOnSale = body.isOnSale ?? (salePrice && price && salePrice > 0 && salePrice < price);

    const payload = {
      ...(body.name && { name: body.name }),
      ...(body.slug && { slug: body.slug }),
      ...(body.description && { description: body.description }),
      ...(body.shortDescription !== undefined && { short_description: body.shortDescription }),
      ...(price !== undefined && { price }),
      ...(salePrice !== undefined && { sale_price: salePrice > 0 ? salePrice : null }),
      ...(body.images !== undefined && { images: body.images }),
      ...(body.category && { category: body.category }),
      ...(body.collection && { collection: body.collection }),
      ...(body.subCategory !== undefined && { sub_category: body.subCategory }),
      ...(body.tags !== undefined && { tags: body.tags }),
      ...(body.brand !== undefined && { brand: body.brand }),
      ...(body.colors !== undefined && { colors: body.colors }),
      ...(body.sizes !== undefined && { size_stock: body.sizes, total_stock: body.sizes.reduce((t, s) => t + (s.stock || 0), 0) }),
      ...(isOnSale !== undefined && { is_on_sale: Boolean(isOnSale) }),
      ...(body.isNewArrival !== undefined && { is_new_arrival: body.isNewArrival }),
      ...(body.isBestseller !== undefined && { is_bestseller: body.isBestseller }),
      ...(body.isTrending !== undefined && { is_trending: body.isTrending }),
      ...(body.isFeatured !== undefined && { is_featured: body.isFeatured }),
      ...(body.material !== undefined && { material: body.material }),
      ...(body.fit !== undefined && { fit: body.fit }),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin.from('products').update(payload).eq('id', slug).select().single();
    if (error) return res.status(400).json({ success: false, message: error.message });
    if (!data) return res.status(404).json({ success: false, message: 'Product not found' });
    return res.json({ success: true, product: data });
  }

  if (req.method === 'DELETE') {
    const user = await getUser(req);
    if (!await isAdmin(user)) return res.status(403).json({ success: false, message: 'Admin access required.' });

    const { error } = await supabaseAdmin.from('products').update({ is_active: false }).eq('id', slug);
    if (error) return res.status(500).json({ success: false, message: error.message });
    return res.json({ success: true, message: 'Product deleted' });
  }

  if (req.method === 'PATCH') {
    // Update flags: isBestseller, isNewArrival, isTrending, isOnSale, isFeatured
    const user = await getUser(req);
    if (!await isAdmin(user)) return res.status(403).json({ success: false, message: 'Admin access required.' });

    const { isBestseller, isNewArrival, isTrending, isOnSale, isFeatured } = req.body;
    const update = {};
    if (isBestseller !== undefined) update.is_bestseller = isBestseller;
    if (isNewArrival !== undefined) update.is_new_arrival = isNewArrival;
    if (isTrending !== undefined) update.is_trending = isTrending;
    if (isOnSale !== undefined) update.is_on_sale = isOnSale;
    if (isFeatured !== undefined) update.is_featured = isFeatured;

    const { data, error } = await supabaseAdmin.from('products').update(update).eq('id', slug).select().single();
    if (error) return res.status(500).json({ success: false, message: error.message });
    return res.json({ success: true, product: data });
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE', 'PATCH']);
  res.status(405).end();
}
