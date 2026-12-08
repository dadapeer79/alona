import { supabaseAdmin, requireAdmin, getActiveStores, resolveAdminWriteStoreId, PUBLIC_PRODUCT_COLUMNS } from '../../../lib/supabaseAdmin';
import { sortProductsByStoreRank } from '../../../lib/marketplaceRanking';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    // List active, published products assigned to active stores only (never bypass RLS exposure rules)
    const { category, collection, sub_category, minPrice, maxPrice,
            is_bestseller, is_new_arrival, is_trending, is_on_sale, is_featured,
            store_id, search, sort, page = 1, limit = 12 } = req.query;

    const pageNum = Math.max(Number(page) || 1, 1);
    const limitNum = Math.min(Math.max(Number(limit) || 12, 1), 100);

    const { storeMap, activeStoreIds, error: storeErr } = await getActiveStores();
    if (storeErr || activeStoreIds.length === 0) {
      return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0 });
    }

    if (store_id && !storeMap.has(store_id)) {
      return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0 });
    }

    let query = supabaseAdmin
      .from('products')
      .select(PUBLIC_PRODUCT_COLUMNS, { count: 'exact' })
      .eq('is_active', true)
      .eq('publication_status', 'published')
      .in('store_id', store_id ? [store_id] : activeStoreIds);

    if (category) {
      const safeCat = String(category).replace(/[%_,()]/g, ' ').trim();
      if (safeCat) {
        // Broad umbrella 'tops' matches tops + Men's Tops + Women's Tops; specific categories match exact value so 'Men's Tops' never substring-matches 'Women's Tops'
        const pattern = safeCat.toLowerCase() === 'tops' ? `%${safeCat}%` : safeCat;
        query = query.or(`category.ilike.${pattern},collection.ilike.${pattern},sub_category.ilike.${pattern}`);
      }
    }
    if (collection) query = query.ilike('collection', `%${String(collection).trim()}%`);
    if (sub_category) query = query.ilike('sub_category', `%${sub_category}%`);
    if (is_bestseller === 'true') query = query.eq('is_bestseller', true);
    if (is_new_arrival === 'true') query = query.eq('is_new_arrival', true);
    if (is_trending === 'true') query = query.eq('is_trending', true);
    if (is_on_sale === 'true') query = query.eq('is_on_sale', true);
    if (is_featured === 'true') query = query.eq('is_featured', true);
    if (minPrice) query = query.gte('price', Number(minPrice));
    if (maxPrice) query = query.lte('price', Number(maxPrice));
    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) {
        query = query.or(
          `name.ilike.%${safe}%,description.ilike.%${safe}%,category.ilike.%${safe}%,sub_category.ilike.%${safe}%,brand.ilike.%${safe}%,fabric.ilike.%${safe}%`
        );
      }
    }

    // Store-rank prioritization applies by default (!sort) as well as 'featured'/'relevance'
    const useStoreRankSort = !sort || sort === 'featured' || sort === 'relevance';

    // Sort
    if (sort === 'price-asc') query = query.order('price', { ascending: true });
    else if (sort === 'price-desc') query = query.order('price', { ascending: false });
    else if (sort === 'rating') query = query.order('rating', { ascending: false });
    else if (sort === 'popular') query = query.order('sold_count', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    const from = (pageNum - 1) * limitNum;
    if (!useStoreRankSort) {
      query = query.range(from, from + limitNum - 1);
    } else {
      query = query.limit(200);
    }

    try {
      const { data: products, count, error } = await query;
      if (error) {
        console.warn('Supabase products query error:', error.message);
        return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0 });
      }

      // Filter defense-in-depth and attach only public store summary (never seller details)
      let normalized = (products || [])
        .filter((p) => p.is_active && (p.publication_status ?? 'published') === 'published' && p.store_id && storeMap.has(p.store_id))
        .map((p) => ({
          ...p,
          store: storeMap.get(p.store_id) || null,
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

      let totalCount = count || 0;
      if (useStoreRankSort) {
        normalized = sortProductsByStoreRank(normalized, storeMap);
        totalCount = normalized.length;
        normalized = normalized.slice(from, from + limitNum);
      }

      return res.json({ success: true, products: normalized, total: totalCount, page: pageNum, totalPages: Math.ceil(totalCount / limitNum) });
    } catch (err) {
      console.warn('Supabase connection exception:', err.message);
      return res.json({ success: true, products: [], total: 0, page: pageNum, totalPages: 0 });
    }
  }

  if (req.method === 'POST') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const body = req.body;
    const slug = (body.slug || body.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + '-' + Date.now());
    const salePrice = body.salePrice !== undefined ? Number(body.salePrice) : (body.sale_price ? Number(body.sale_price) : null);
    const price = Number(body.price);
    const isOnSale = body.isOnSale ?? (salePrice && salePrice > 0 && salePrice < price);

    const resolvedBrand = body.brand || 'ALONA';
    const { storeId, error: storeResolveError } = await resolveAdminWriteStoreId({
      storeId: body.store_id ?? body.storeId,
      brand: resolvedBrand,
      allowOfficialDefault: true,
    });
    if (storeResolveError || !storeId) {
      return res.status(400).json({ success: false, message: storeResolveError || 'Valid store_id is required.' });
    }

    const payload = {
      store_id: storeId,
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
      brand: resolvedBrand,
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
