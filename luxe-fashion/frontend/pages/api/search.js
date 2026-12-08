// ============================================
// GET /api/search — Nationwide Multi-Store Universal Search
// Searches active approved stores, products, wholesale, customization, & cities.
// ============================================
import { supabaseAdmin, getActiveStores, isMissingSchemaTableError } from '../../lib/supabaseAdmin';
import { compareStoresByRank, sortProductsByStoreRank } from '../../lib/marketplaceRanking';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { storeMap, activeStoreIds, error: activeErr } = await getActiveStores();
    if (activeErr) {
      if (isMissingSchemaTableError(activeErr)) {
        return res.status(200).json({
          success: true,
          query: typeof req.query.q === 'string' ? req.query.q.trim() : '',
          products: [],
          stores: [],
          wholesale: [],
          customization: [],
          locations: [],
          schemaPending: true,
        });
      }
      return res.status(503).json({
        success: false,
        products: [],
        stores: [],
        wholesale: [],
        customization: [],
        locations: [],
        message: 'Search index is temporarily unavailable.',
      });
    }

    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const storeId = typeof req.query.store_id === 'string' ? req.query.store_id.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 30);

    if (activeStoreIds.length === 0) {
      return res.status(200).json({
        success: true,
        query: rawQ,
        products: [],
        stores: [],
        wholesale: [],
        customization: [],
        locations: [],
      });
    }

    // Load safe public store details for location filtering & ranking enrichment
    const { data: storeRows } = await supabaseAdmin
      .from('stores')
      .select('*')
      .in('id', activeStoreIds)
      .eq('status', 'active');

    const fullStoreMap = new Map();
    for (const s of storeRows || []) {
      if (!storeMap.has(s.id)) continue;
      fullStoreMap.set(s.id, {
        id: s.id,
        store_code: s.store_code,
        slug: s.slug,
        name: s.name,
        logo_url: s.logo_url || null,
        website_url: s.website_url || null,
        city: s.city || '',
        state: s.state || '',
        description: s.description || '',
        categories: Array.isArray(s.categories) ? s.categories : [],
        is_alona_official: Boolean(s.is_alona_official),
        is_verified: Boolean(s.is_verified),
        is_featured: Boolean(s.is_featured),
        is_sponsored: Boolean(s.is_sponsored),
        manual_rank: Number.isFinite(Number(s.manual_rank)) ? Number(s.manual_rank) : 100,
        rank_score: Number.isFinite(Number(s.rank_score)) ? Number(s.rank_score) : 0,
        status: s.status,
      });
    }

    let scopedStores = [...fullStoreMap.values()];
    if (storeId && storeId !== 'all') {
      scopedStores = scopedStores.filter((s) => s.id === storeId);
    }
    if (city && city !== 'all') {
      const cityLower = city.toLowerCase();
      scopedStores = scopedStores.filter((s) => s.city.toLowerCase() === cityLower);
    }
    if (state && state !== 'all') {
      const stateLower = state.toLowerCase();
      scopedStores = scopedStores.filter((s) => s.state.toLowerCase() === stateLower);
    }

    const scopedStoreIds = scopedStores.map((s) => s.id);
    if (scopedStoreIds.length === 0) {
      return res.status(200).json({
        success: true,
        query: rawQ,
        products: [],
        stores: [],
        wholesale: [],
        customization: [],
        locations: [],
      });
    }

    const qLower = rawQ.toLowerCase();
    const safePattern = rawQ.replace(/[%_,()]/g, ' ').trim();

    // Matching stores
    let matchedStores = scopedStores;
    if (qLower) {
      matchedStores = scopedStores.filter((s) =>
        s.name.toLowerCase().includes(qLower) ||
        s.city.toLowerCase().includes(qLower) ||
        s.state.toLowerCase().includes(qLower) ||
        s.store_code.toLowerCase().includes(qLower) ||
        s.description.toLowerCase().includes(qLower) ||
        s.categories.some((c) => String(c).toLowerCase().includes(qLower))
      );
    }
    matchedStores.sort(compareStoresByRank);

    // Query products scoped to active approved stores (wider candidate window before manual_rank sorting)
    let prodQuery = supabaseAdmin
      .from('products')
      .select('id, name, slug, price, sale_price, images, category, sub_category, brand, fabric, gsm, moq, store_id, rating, num_reviews, is_bestseller, is_new_arrival, is_trending, is_featured, created_at')
      .eq('is_active', true)
      .eq('publication_status', 'published')
      .in('store_id', scopedStoreIds);

    if (category && category !== 'all') {
      prodQuery = prodQuery.ilike('category', `%${category}%`);
    }
    if (safePattern) {
      prodQuery = prodQuery.or(
        `name.ilike.%${safePattern}%,description.ilike.%${safePattern}%,category.ilike.%${safePattern}%,sub_category.ilike.%${safePattern}%,brand.ilike.%${safePattern}%,fabric.ilike.%${safePattern}%`
      );
    }
    prodQuery = prodQuery.order('is_featured', { ascending: false }).order('created_at', { ascending: false }).limit(Math.min(limit * 5, 100));

    // Query wholesale & customization matches when query text is present
    let wholesalePromise = Promise.resolve({ data: [] });
    let custPromise = Promise.resolve({ data: [] });

    if (safePattern) {
      wholesalePromise = supabaseAdmin
        .from('wholesale_products')
        .select('id, name, brand, fabric, gsm, wholesale_price, moq, images, store_id')
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .in('store_id', scopedStoreIds)
        .or(`name.ilike.%${safePattern}%,brand.ilike.%${safePattern}%,fabric.ilike.%${safePattern}%,description.ilike.%${safePattern}%`)
        .limit(6);

      custPromise = supabaseAdmin
        .from('customization_products')
        .select('*')
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .in('store_id', scopedStoreIds)
        .or(`name.ilike.%${safePattern}%,fabric.ilike.%${safePattern}%,print_type.ilike.%${safePattern}%,description.ilike.%${safePattern}%`)
        .limit(6);
    }

    const locPromise = supabaseAdmin
      .from('marketplace_locations')
      .select('id, city, state, slug')
      .eq('is_serviceable', true)
      .order('display_order', { ascending: true });

    const [
      { data: products },
      { data: wholesale },
      { data: customization },
      { data: locations },
    ] = await Promise.all([prodQuery, wholesalePromise, custPromise, locPromise]);

    const matchedLocations = (locations || []).filter((loc) =>
      !qLower || loc.city.toLowerCase().includes(qLower) || loc.state.toLowerCase().includes(qLower)
    );

    const enrichStore = (row) => ({
      ...row,
      store: fullStoreMap.get(row.store_id) || null,
    });

    const enrichedProducts = sortProductsByStoreRank((products || []).map(enrichStore), fullStoreMap).slice(0, limit);
    const enrichedWholesale = sortProductsByStoreRank((wholesale || []).map(enrichStore), fullStoreMap);
    const enrichedCustomization = sortProductsByStoreRank((customization || []).map(enrichStore), fullStoreMap);

    return res.status(200).json({
      success: true,
      query: rawQ,
      products: enrichedProducts,
      stores: matchedStores.slice(0, 8),
      wholesale: enrichedWholesale,
      customization: enrichedCustomization,
      locations: matchedLocations.slice(0, 8),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
