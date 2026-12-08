// ============================================
// GET /api/stores/[slug] — Public Storefront & Catalogues
// Strictly validates active store + approved seller and published items.
// ============================================
import { supabaseAdmin, getActiveStores, PUBLIC_PRODUCT_COLUMNS } from '../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawSlug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
  if (!rawSlug) {
    return res.status(400).json({ success: false, message: 'Store slug is required.' });
  }

  try {
    const { storeMap, error: activeErr } = await getActiveStores();
    if (activeErr) {
      return res.status(503).json({
        success: false,
        message: 'Store directory is temporarily unavailable.',
      });
    }

    const { data: bySlug } = await supabaseAdmin
      .from('stores')
      .select('*')
      .eq('status', 'active')
      .eq('slug', rawSlug)
      .maybeSingle();

    let storeRow = bySlug;
    if (!storeRow) {
      const { data: byCode } = await supabaseAdmin
        .from('stores')
        .select('*')
        .eq('status', 'active')
        .eq('store_code', rawSlug.toUpperCase())
        .maybeSingle();
      storeRow = byCode;
    }

    if (!storeRow || !storeMap.has(storeRow.id)) {
      return res.status(404).json({ success: false, message: 'Store not found or unavailable.' });
    }

    const publicStore = {
      id: storeRow.id,
      store_code: storeRow.store_code,
      slug: storeRow.slug,
      name: storeRow.name,
      logo_url: storeRow.logo_url || null,
      banner_url: storeRow.banner_url || null,
      website_url: storeRow.website_url || null,
      description: storeRow.description || '',
      city: storeRow.city || '',
      state: storeRow.state || '',
      categories: Array.isArray(storeRow.categories) ? storeRow.categories : [],
      is_alona_official: Boolean(storeRow.is_alona_official),
      is_verified: Boolean(storeRow.is_verified),
      is_featured: Boolean(storeRow.is_featured),
      is_sponsored: Boolean(storeRow.is_sponsored),
      status: storeRow.status,
    };

    const [
      { data: products, error: prodErr },
      { data: wholesale, error: wholesaleErr },
      { data: customizationProducts, error: custProdErr },
      { data: customizationPricing },
      { data: customizationPosts },
    ] = await Promise.all([
      supabaseAdmin
        .from('products')
        .select(PUBLIC_PRODUCT_COLUMNS)
        .eq('store_id', publicStore.id)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('wholesale_products')
        .select('*')
        .eq('store_id', publicStore.id)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('customization_products')
        .select('*')
        .eq('store_id', publicStore.id)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('customization_pricing')
        .select('*')
        .eq('store_id', publicStore.id)
        .eq('is_active', true)
        .order('min_quantity', { ascending: true }),
      supabaseAdmin
        .from('customization_posts')
        .select('*')
        .eq('store_id', publicStore.id)
        .eq('is_published', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false }),
    ]);

    if (prodErr || wholesaleErr || custProdErr) {
      return res.status(500).json({ success: false, message: 'Failed to load store catalogue.' });
    }

    return res.status(200).json({
      success: true,
      store: publicStore,
      products: (products || []).map((p) => ({ ...p, store: publicStore })),
      wholesale: (wholesale || []).map((w) => ({ ...w, store: publicStore })),
      customization: {
        products: (customizationProducts || []).map((c) => ({ ...c, store: publicStore })),
        pricing: customizationPricing || [],
        posts: (customizationPosts || []).map((p) => ({ ...p, store: publicStore })),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
