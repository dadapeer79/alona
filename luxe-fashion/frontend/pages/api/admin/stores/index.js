// ============================================
// GET / POST /api/admin/stores
// Admin store directory with linked seller info (admin-only), listing counts, & manual creation
// ============================================
import { supabaseAdmin, requireAdmin, generateReferenceCode, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';
import { normalizeWebsiteUrl } from '../../../../lib/marketplaceRanking';

const VALID_STATUSES = new Set(['pending', 'active', 'suspended', 'rejected']);

function slugifyName(value) {
  const base = String(value || 'store')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `store-${Date.now().toString(36)}`;
}

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    try {
      const { status = 'all', search = '', city = 'all', featured, verified } = req.query;

      let query = supabaseAdmin
        .from('stores')
        .select('*')
        .order('is_alona_official', { ascending: false })
        .order('manual_rank', { ascending: true })
        .order('created_at', { ascending: false });

      if (status && status !== 'all') query = query.eq('status', status);
      if (city && city !== 'all') query = query.ilike('city', city);
      if (featured === 'true') query = query.eq('is_featured', true);
      if (verified === 'true') query = query.eq('is_verified', true);

      const [{ data: stores, error }, { data: sellers }, { data: locations }] = await Promise.all([
        query,
        supabaseAdmin.from('sellers').select('id, seller_code, owner_name, business_name, phone, email, city, state, status').order('created_at', { ascending: false }),
        supabaseAdmin.from('marketplace_locations').select('*').order('display_order', { ascending: true }),
      ]);

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      const sellerMap = new Map((sellers || []).map((s) => [s.id, s]));
      const storeIds = (stores || []).map((s) => s.id);

      const productCountMap = new Map();
      const wholesaleCountMap = new Map();
      const custCountMap = new Map();
      const orderCountMap = new Map();

      if (storeIds.length > 0) {
        const [{ data: prodRows }, { data: wholesaleRows }, { data: custRows }, { data: orderRows }] = await Promise.all([
          supabaseAdmin.from('products').select('store_id').in('store_id', storeIds),
          supabaseAdmin.from('wholesale_products').select('store_id').in('store_id', storeIds),
          supabaseAdmin.from('customization_products').select('store_id').in('store_id', storeIds),
          supabaseAdmin.from('orders').select('store_id').in('store_id', storeIds),
        ]);
        for (const r of prodRows || []) productCountMap.set(r.store_id, (productCountMap.get(r.store_id) || 0) + 1);
        for (const r of wholesaleRows || []) wholesaleCountMap.set(r.store_id, (wholesaleCountMap.get(r.store_id) || 0) + 1);
        for (const r of custRows || []) custCountMap.set(r.store_id, (custCountMap.get(r.store_id) || 0) + 1);
        for (const r of orderRows || []) orderCountMap.set(r.store_id, (orderCountMap.get(r.store_id) || 0) + 1);
      }

      let enriched = (stores || []).map((store) => ({
        ...store,
        seller: store.seller_id ? sellerMap.get(store.seller_id) || null : null,
        counts: {
          products: productCountMap.get(store.id) || 0,
          wholesale: wholesaleCountMap.get(store.id) || 0,
          customization: custCountMap.get(store.id) || 0,
          orders: orderCountMap.get(store.id) || 0,
        },
      }));

      if (search && String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        enriched = enriched.filter((s) =>
          s.name?.toLowerCase().includes(q) ||
          s.store_code?.toLowerCase().includes(q) ||
          s.slug?.toLowerCase().includes(q) ||
          s.city?.toLowerCase().includes(q) ||
          s.seller?.owner_name?.toLowerCase().includes(q) ||
          s.seller?.seller_code?.toLowerCase().includes(q)
        );
      }

      return res.status(200).json({
        success: true,
        stores: enriched,
        sellers: sellers || [],
        locations: locations || [],
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Store name is required.' });
    }

    const status = VALID_STATUSES.has(body.status) ? body.status : 'active';
    const baseSlug = slugifyName(body.slug || name);

    const { data: slugCollision } = await supabaseAdmin
      .from('stores')
      .select('id')
      .eq('slug', baseSlug)
      .maybeSingle();

    if (slugCollision) {
      return res.status(400).json({ error: `Slug "${baseSlug}" is already taken.` });
    }

    let resolvedSellerId = body.seller_id || null;
    let createdSeller = null;

    try {
      if (!resolvedSellerId) {
        const ownerName = typeof body.owner_name === 'string' ? body.owner_name.trim() : '';
        if (!ownerName) {
          return res.status(400).json({ error: 'Select an existing seller_id or provide owner_name to create a seller.' });
        }
        const { data: newSeller, error: sellerErr } = await supabaseAdmin
          .from('sellers')
          .insert({
            seller_code: generateReferenceCode('SLR'),
            owner_name: ownerName,
            business_name: body.business_name?.trim() || name,
            phone: body.seller_phone?.trim() || null,
            email: body.seller_email?.trim().toLowerCase() || null,
            gstin: body.gstin?.trim().toUpperCase() || null,
            business_address: body.business_address?.trim() || null,
            city: body.city?.trim() || null,
            state: body.state?.trim() || null,
            status: status === 'suspended' ? 'suspended' : status === 'rejected' ? 'rejected' : 'approved',
          })
          .select('*')
          .single();

        if (sellerErr || !newSeller) {
          throw new Error(sellerErr?.message || 'Failed to create seller record.');
        }
        resolvedSellerId = newSeller.id;
        createdSeller = newSeller;
      } else {
        const { data: existingSeller, error: sErr } = await supabaseAdmin
          .from('sellers')
          .select('id')
          .eq('id', resolvedSellerId)
          .single();
        if (sErr || !existingSeller) {
          return res.status(404).json({ error: 'Assigned seller_id not found.' });
        }
      }

      const categories = Array.isArray(body.categories)
        ? body.categories.map((c) => String(c).trim()).filter(Boolean)
        : typeof body.categories === 'string'
          ? body.categories.split(',').map((c) => c.trim()).filter(Boolean)
          : [];

      const { value: websiteUrl, error: urlErr } = normalizeWebsiteUrl(body.website_url);
      if (urlErr) {
        return res.status(400).json({ error: urlErr });
      }

      const requestedRank = Number.isFinite(Number(body.manual_rank)) ? Math.floor(Number(body.manual_rank)) : 2;
      if (requestedRank < 2) {
        return res.status(400).json({
          error: 'Priority 1 is reserved for ALONA LABEL. Please assign Priority 2 or higher for partner stores.',
        });
      }

      const store_code = generateReferenceCode('STR');
      const { data: store, error: storeErr } = await supabaseAdmin
        .from('stores')
        .insert({
          store_code,
          seller_id: resolvedSellerId,
          location_id: body.location_id || null,
          slug: baseSlug,
          name,
          logo_url: body.logo_url || null,
          banner_url: body.banner_url || null,
          ...(websiteUrl !== undefined && websiteUrl !== null ? { website_url: websiteUrl } : {}),
          description: body.description || null,
          city: body.city?.trim() || null,
          state: body.state?.trim() || null,
          categories,
          is_alona_official: false,
          is_verified: Boolean(body.is_verified),
          is_featured: Boolean(body.is_featured),
          is_sponsored: Boolean(body.is_sponsored),
          manual_rank: requestedRank,
          rank_score: Number.isFinite(Number(body.rank_score)) ? Number(body.rank_score) : 0,
          status,
        })
        .select('*')
        .single();

      if (storeErr || !store) {
        throw new Error(storeErr?.message || 'Failed to create store.');
      }

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'store_created',
        entityType: 'store',
        entityId: store.id,
        details: { store_code: store.store_code, slug: store.slug, seller_id: resolvedSellerId, status: store.status },
      });

      return res.status(201).json({ success: true, store, seller: createdSeller });
    } catch (err) {
      if (createdSeller?.id) {
        await supabaseAdmin.from('sellers').delete().eq('id', createdSeller.id);
      }
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
