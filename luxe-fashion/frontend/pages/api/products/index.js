import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Helper: get authenticated user from Authorization header
async function getUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  return user;
}

// Helper: check if user is admin
async function isAdmin(user) {
  if (!user) return false;
  const { data } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
  return data?.role === 'admin';
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    // List products with filtering, sorting, pagination
    const { category, collection, sub_category, minPrice, maxPrice,
            is_bestseller, is_new_arrival, is_trending, is_on_sale, is_featured,
            search, sort, page = 1, limit = 12 } = req.query;

    let query = supabaseAdmin.from('products').select('*', { count: 'exact' }).eq('is_active', true);

    if (category) query = query.eq('category', category);
    if (collection) query = query.eq('collection', collection);
    if (sub_category) query = query.ilike('sub_category', `%${sub_category}%`);
    if (is_bestseller === 'true') query = query.eq('is_bestseller', true);
    if (is_new_arrival === 'true') query = query.eq('is_new_arrival', true);
    if (is_trending === 'true') query = query.eq('is_trending', true);
    if (is_on_sale === 'true') query = query.eq('is_on_sale', true);
    if (is_featured === 'true') query = query.eq('is_featured', true);
    if (minPrice) query = query.gte('price', Number(minPrice));
    if (maxPrice) query = query.lte('price', Number(maxPrice));
    if (search) query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);

    // Sort
    if (sort === 'price-asc') query = query.order('price', { ascending: true });
    else if (sort === 'price-desc') query = query.order('price', { ascending: false });
    else if (sort === 'rating') query = query.order('rating', { ascending: false });
    else if (sort === 'popular') query = query.order('sold_count', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const from = (pageNum - 1) * limitNum;
    query = query.range(from, from + limitNum - 1);

    try {
      const { data: products, count, error } = await query;
      if (error) {
        console.warn('Supabase products query error:', error.message);
        return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0, warning: error.message });
      }

      // Normalize isOnSale
      const normalized = (products || []).map(p => ({
        ...p,
        is_on_sale: Boolean(p.is_on_sale || (p.sale_price && p.sale_price > 0 && p.sale_price < p.price)),
        // legacy field aliases for frontend compatibility
        isOnSale: Boolean(p.is_on_sale || (p.sale_price && p.sale_price > 0 && p.sale_price < p.price)),
        isNewArrival: p.is_new_arrival,
        isBestseller: p.is_bestseller,
        isTrending: p.is_trending,
        isFeatured: p.is_featured,
        isActive: p.is_active,
        salePrice: p.sale_price,
        numReviews: p.num_reviews,
      }));

      return res.json({ success: true, products: normalized, total: count || 0, page: pageNum, totalPages: Math.ceil((count || 0) / limitNum) });
    } catch (err) {
      console.warn('Supabase connection exception:', err.message);
      return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0, warning: err.message });
    }
  }

  if (req.method === 'POST') {
    const user = await getUser(req);
    if (!await isAdmin(user)) return res.status(403).json({ success: false, message: 'Admin access required.' });

    const body = req.body;
    const slug = (body.slug || body.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + '-' + Date.now());
    const salePrice = body.salePrice !== undefined ? Number(body.salePrice) : (body.sale_price ? Number(body.sale_price) : null);
    const price = Number(body.price);
    const isOnSale = body.isOnSale ?? (salePrice && salePrice > 0 && salePrice < price);

    const payload = {
      name: body.name,
      slug,
      description: body.description,
      short_description: body.shortDescription || body.short_description,
      price,
      sale_price: (salePrice && salePrice > 0) ? salePrice : null,
      cost_price: body.costPrice ? Number(body.costPrice) : null,
      images: body.images || [],
      model3d_url: body.model3dUrl || body.model3d_url,
      video_url: body.videoUrl || body.video_url,
      category: body.category,
      collection: body.collection || 'tops',
      sub_category: body.subCategory || body.sub_category,
      tags: body.tags || [],
      brand: body.brand || 'ALONA',
      colors: body.colors || [],
      size_stock: body.sizes || body.size_stock || [],
      total_stock: (body.sizes || []).reduce((t, s) => t + (s.stock || 0), 0),
      is_bestseller: body.isBestseller ?? false,
      is_new_arrival: body.isNewArrival ?? false,
      is_trending: body.isTrending ?? false,
      is_on_sale: isOnSale ?? false,
      is_featured: body.isFeatured ?? false,
      is_active: body.isActive ?? true,
      meta_title: body.metaTitle,
      meta_description: body.metaDescription,
      material: body.material,
      care_instructions: body.careInstructions,
      fit: body.fit,
      occasion: body.occasion || [],
    };

    const { data, error } = await supabaseAdmin.from('products').insert(payload).select().single();
    if (error) return res.status(400).json({ success: false, message: error.message });
    return res.status(201).json({ success: true, product: data });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  res.status(405).end();
}
