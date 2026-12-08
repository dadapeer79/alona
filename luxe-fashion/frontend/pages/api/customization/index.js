// ============================================
// GET /api/customization — Active-Store Customization Services, Slabs & Posts
// ============================================
import { supabaseAdmin, getActiveStores, isMissingSchemaTableError } from '../../../lib/supabaseAdmin';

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
          products: [],
          pricing: [],
          posts: [],
          stores: [],
          schemaPending: true,
        });
      }
      return res.status(503).json({
        success: false,
        products: [],
        pricing: [],
        posts: [],
        stores: [],
        message: 'Customization catalog is temporarily unavailable.',
      });
    }

    if (activeStoreIds.length === 0) {
      return res.status(200).json({
        success: true,
        products: [],
        pricing: [],
        posts: [],
        stores: [],
      });
    }

    const { store_id } = req.query;
    let targetStoreIds = activeStoreIds;
    if (store_id && store_id !== 'all') {
      if (!storeMap.has(store_id)) {
        return res.status(200).json({
          success: true,
          products: [],
          pricing: [],
          posts: [],
          stores: [...storeMap.values()],
        });
      }
      targetStoreIds = [store_id];
    }

    const [
      { data: products, error: prodErr },
      { data: pricing, error: priceErr },
      { data: posts, error: postErr },
    ] = await Promise.all([
      supabaseAdmin
        .from('customization_products')
        .select('*')
        .in('store_id', targetStoreIds)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('customization_pricing')
        .select('*')
        .in('store_id', targetStoreIds)
        .eq('is_active', true)
        .order('min_quantity', { ascending: true }),
      supabaseAdmin
        .from('customization_posts')
        .select('*')
        .in('store_id', targetStoreIds)
        .eq('is_published', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false }),
    ]);

    if (prodErr || priceErr || postErr) {
      return res.status(500).json({
        success: false,
        message: prodErr?.message || priceErr?.message || postErr?.message || 'Failed to load customization data',
      });
    }

    const attachStore = (rows) =>
      (rows || [])
        .filter((r) => r.store_id && storeMap.has(r.store_id))
        .map((r) => ({ ...r, store: storeMap.get(r.store_id) }));

    return res.status(200).json({
      success: true,
      products: attachStore(products),
      pricing: attachStore(pricing),
      posts: attachStore(posts),
      stores: [...storeMap.values()],
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
