// ============================================
// GET /api/stores — Public Active Marketplace Stores & Serviceable Hubs
// Never exposes seller PII or suspended/unapproved/pending stores.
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
          stores: [],
          total: 0,
          locations: [],
          cities: [],
          schemaPending: true,
        });
      }
      return res.status(503).json({
        success: false,
        stores: [],
        locations: [],
        cities: [],
        message: 'Store directory is temporarily unavailable.',
      });
    }

    const { search, city, state, category, featured, official, sort = 'featured' } = req.query;

    let stores = [];
    if (activeStoreIds.length > 0) {
      const { data: storeRows, error: storeErr } = await supabaseAdmin
        .from('stores')
        .select('*')
        .in('id', activeStoreIds)
        .eq('status', 'active');

      if (storeErr) {
        return res.status(500).json({ success: false, stores: [], message: storeErr.message });
      }

      // Count published active products per store without loading full rows
      const [{ data: productRows }, { data: wholesaleRows }, { data: custRows }] = await Promise.all([
        supabaseAdmin
          .from('products')
          .select('store_id')
          .in('store_id', activeStoreIds)
          .eq('is_active', true)
          .eq('publication_status', 'published'),
        supabaseAdmin
          .from('wholesale_products')
          .select('store_id')
          .in('store_id', activeStoreIds)
          .eq('is_active', true)
          .eq('publication_status', 'published'),
        supabaseAdmin
          .from('customization_products')
          .select('store_id')
          .in('store_id', activeStoreIds)
          .eq('is_active', true)
          .eq('publication_status', 'published'),
      ]);

      const productCounts = new Map();
      const wholesaleCounts = new Map();
      const customizationCounts = new Map();

      for (const row of productRows || []) {
        productCounts.set(row.store_id, (productCounts.get(row.store_id) || 0) + 1);
      }
      for (const row of wholesaleRows || []) {
        wholesaleCounts.set(row.store_id, (wholesaleCounts.get(row.store_id) || 0) + 1);
      }
      for (const row of custRows || []) {
        customizationCounts.set(row.store_id, (customizationCounts.get(row.store_id) || 0) + 1);
      }

      stores = (storeRows || [])
        .filter((s) => storeMap.has(s.id))
        .map((s) => ({
          id: s.id,
          store_code: s.store_code,
          slug: s.slug,
          name: s.name,
          logo_url: s.logo_url || null,
          banner_url: s.banner_url || null,
          website_url: s.website_url || null,
          description: s.description || '',
          city: s.city || '',
          state: s.state || '',
          categories: Array.isArray(s.categories) ? s.categories : [],
          is_alona_official: Boolean(s.is_alona_official),
          is_verified: Boolean(s.is_verified),
          is_featured: Boolean(s.is_featured),
          is_sponsored: Boolean(s.is_sponsored),
          manual_rank: Number(s.manual_rank ?? 100),
          rank_score: Number(s.rank_score ?? 0),
          status: s.status,
          product_count: productCounts.get(s.id) || 0,
          wholesale_count: wholesaleCounts.get(s.id) || 0,
          customization_count: customizationCounts.get(s.id) || 0,
        }));
    }

    // Fetch serviceable hubs/locations
    const { data: locations } = await supabaseAdmin
      .from('marketplace_locations')
      .select('id, city, state, country, slug, is_featured, display_order')
      .eq('is_serviceable', true)
      .order('display_order', { ascending: true })
      .order('city', { ascending: true });

    // Apply query filters
    let filtered = [...stores];

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q) ||
        s.store_code.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.categories.some((c) => String(c).toLowerCase().includes(q))
      );
    }

    if (city && city !== 'all') {
      const cityNorm = String(city).trim().toLowerCase();
      filtered = filtered.filter((s) => s.city.toLowerCase() === cityNorm);
    }

    if (state && state !== 'all') {
      const stateNorm = String(state).trim().toLowerCase();
      filtered = filtered.filter((s) => s.state.toLowerCase() === stateNorm);
    }

    if (category && category !== 'all') {
      const catNorm = String(category).trim().toLowerCase();
      filtered = filtered.filter((s) =>
        s.categories.some((c) => String(c).toLowerCase().includes(catNorm))
      );
    }

    if (featured === 'true') {
      filtered = filtered.filter((s) => s.is_featured || s.is_alona_official);
    }

    if (official === 'true') {
      filtered = filtered.filter((s) => s.is_alona_official);
    }

    // Sort stores cleanly
    filtered.sort((a, b) => {
      if (sort === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sort === 'products') {
        return b.product_count - a.product_count || Number(b.is_alona_official) - Number(a.is_alona_official);
      }
      // Default marketplace ranking respects manual_rank ASC first so ranked stores surface consistently
      if (a.manual_rank !== b.manual_rank) return a.manual_rank - b.manual_rank;
      if (a.is_alona_official !== b.is_alona_official) return b.is_alona_official ? 1 : -1;
      if (a.is_sponsored !== b.is_sponsored) return b.is_sponsored ? 1 : -1;
      if (a.is_featured !== b.is_featured) return b.is_featured ? 1 : -1;
      if (a.rank_score !== b.rank_score) return b.rank_score - a.rank_score;
      return a.name.localeCompare(b.name);
    });

    const cities = [...new Set(stores.map((s) => s.city).filter(Boolean))].sort();

    return res.status(200).json({
      success: true,
      stores: filtered,
      total: filtered.length,
      locations: locations || [],
      cities,
    });
  } catch (err) {
    return res.status(500).json({ success: false, stores: [], message: err.message });
  }
}
