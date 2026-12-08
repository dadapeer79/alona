// ============================================
// GET /api/wholesale — Active-Store Wholesale Catalog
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
        return res.status(200).json({ success: true, products: [], stores: [], schemaPending: true });
      }
      return res.status(503).json({
        success: false,
        products: [],
        stores: [],
        message: 'Wholesale catalog is temporarily unavailable.',
      });
    }

    if (activeStoreIds.length === 0) {
      return res.status(200).json({ success: true, products: [], stores: [] });
    }

    const { store_id, category, search } = req.query;
    let targetStoreIds = activeStoreIds;
    if (store_id && store_id !== 'all') {
      if (!storeMap.has(store_id)) {
        return res.status(200).json({ success: true, products: [], stores: [...storeMap.values()] });
      }
      targetStoreIds = [store_id];
    }

    let query = supabaseAdmin
      .from('wholesale_products')
      .select('*')
      .in('store_id', targetStoreIds)
      .eq('is_active', true)
      .eq('publication_status', 'published')
      .order('created_at', { ascending: false });

    if (category && category !== 'all') {
      const safeCat = String(category).replace(/[%_,()]/g, ' ').trim();
      if (safeCat) {
        query = query.or(`brand.ilike.%${safeCat}%,fabric.ilike.%${safeCat}%,name.ilike.%${safeCat}%`);
      }
    }

    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) {
        query = query.or(`name.ilike.%${safe}%,brand.ilike.%${safe}%,fabric.ilike.%${safe}%,description.ilike.%${safe}%`);
      }
    }

    const { data, error } = await query;
    if (error) {
      return res.status(500).json({ success: false, products: [], message: error.message });
    }

    const products = (data || [])
      .filter((row) => row.store_id && storeMap.has(row.store_id))
      .map((row) => ({ ...row, store: storeMap.get(row.store_id) }));

    return res.status(200).json({
      success: true,
      products,
      stores: [...storeMap.values()],
    });
  } catch (err) {
    return res.status(500).json({ success: false, products: [], message: err.message });
  }
}
