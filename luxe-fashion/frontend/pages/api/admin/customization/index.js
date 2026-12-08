// ============================================
// GET / POST /api/admin/customization
// Manage store-assigned customization_products, customization_pricing, customization_posts
// ============================================
import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages } from '../../../../lib/supabaseAdmin';

const VALID_PUB_STATUS = new Set(['draft', 'pending_review', 'published', 'archived']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { store_id = 'all' } = req.query;

    let prodQuery = supabaseAdmin.from('customization_products').select('*').order('created_at', { ascending: false });
    let priceQuery = supabaseAdmin.from('customization_pricing').select('*').order('min_quantity', { ascending: true });
    let postQuery = supabaseAdmin.from('customization_posts').select('*').order('created_at', { ascending: false });

    if (store_id && store_id !== 'all') {
      prodQuery = prodQuery.eq('store_id', store_id);
      priceQuery = priceQuery.eq('store_id', store_id);
      postQuery = postQuery.eq('store_id', store_id);
    }

    const [
      { data: products, error: prodErr },
      { data: pricing, error: priceErr },
      { data: posts, error: postErr },
      { data: stores },
    ] = await Promise.all([
      prodQuery,
      priceQuery,
      postQuery,
      supabaseAdmin.from('stores').select('id, store_code, slug, name, status, is_alona_official'),
    ]);

    if (prodErr || priceErr || postErr) {
      return res.status(500).json({
        error: prodErr?.message || priceErr?.message || postErr?.message || 'Failed to load customization items',
      });
    }

    const storeMap = new Map((stores || []).map((s) => [s.id, s]));
    const attach = (rows) => (rows || []).map((r) => ({ ...r, store: r.store_id ? storeMap.get(r.store_id) || null : null }));

    return res.status(200).json({
      success: true,
      products: attach(products),
      pricing: attach(pricing),
      posts: attach(posts),
      stores: stores || [],
    });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const entity = body.entity || 'product';

    const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
      storeId: body.store_id ?? body.storeId,
      brand: body.brand || (body.is_alona_official ? 'ALONA' : undefined),
      allowOfficialDefault: Boolean(body.brand),
    });
    if (storeErr || !storeId) {
      return res.status(400).json({ error: storeErr || 'Valid store_id is required.' });
    }

    const pubStatus = VALID_PUB_STATUS.has(body.publication_status) ? body.publication_status : 'published';

    if (entity === 'product') {
      if (!body.name?.trim()) return res.status(400).json({ error: 'Product name is required.' });
      const { data, error } = await supabaseAdmin
        .from('customization_products')
        .insert({
          store_id: storeId,
          category_id: body.category_id || null,
          name: body.name.trim(),
          description: body.description || '',
          base_price: body.base_price !== undefined && body.base_price !== '' ? Number(body.base_price) : null,
          images: sanitizeProductImages(body.images),
          available_sizes: Array.isArray(body.available_sizes) ? body.available_sizes : [],
          available_colors: Array.isArray(body.available_colors) ? body.available_colors : [],
          fabric: body.fabric || null,
          gsm: body.gsm ? parseInt(body.gsm, 10) : null,
          print_type: body.print_type || null,
          moq: body.moq ? Math.max(parseInt(body.moq, 10) || 1, 1) : 1,
          publication_status: pubStatus,
          is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
        })
        .select('*')
        .single();

      if (error) return res.status(400).json({ error: error.message });
      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'customization_product_created',
        entityType: 'customization_product',
        entityId: data.id,
        details: { store_id: storeId, name: data.name },
      });
      return res.status(201).json({ success: true, item: data, entity });
    }

    if (entity === 'pricing') {
      const minQty = parseInt(body.min_quantity, 10);
      const maxQty = body.max_quantity !== undefined && body.max_quantity !== '' && body.max_quantity !== null
        ? parseInt(body.max_quantity, 10)
        : null;
      const pricePerUnit = parseFloat(body.price_per_unit);

      if (!Number.isInteger(minQty) || minQty < 1 || !Number.isFinite(pricePerUnit) || pricePerUnit < 0) {
        return res.status(400).json({ error: 'Valid min_quantity and price_per_unit are required.' });
      }
      if (maxQty !== null && maxQty < minQty) {
        return res.status(400).json({ error: 'max_quantity must be greater than or equal to min_quantity.' });
      }

      const { data, error } = await supabaseAdmin
        .from('customization_pricing')
        .insert({
          store_id: storeId,
          min_quantity: minQty,
          max_quantity: maxQty,
          price_per_unit: pricePerUnit,
          is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
        })
        .select('*')
        .single();

      if (error) return res.status(400).json({ error: error.message });
      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'customization_pricing_created',
        entityType: 'customization_pricing',
        entityId: data.id,
        details: { store_id: storeId, min_quantity: minQty, price_per_unit: pricePerUnit },
      });
      return res.status(201).json({ success: true, item: data, entity });
    }

    if (entity === 'post') {
      if (!body.title?.trim()) return res.status(400).json({ error: 'Post title is required.' });
      const { data, error } = await supabaseAdmin
        .from('customization_posts')
        .insert({
          store_id: storeId,
          title: body.title.trim(),
          description: body.description || '',
          price: body.price ? parseFloat(body.price) : null,
          category: body.category || null,
          print_type: body.print_type || null,
          image_url: body.image_url || null,
          publication_status: pubStatus,
          is_published: body.is_published !== undefined ? Boolean(body.is_published) : true,
        })
        .select('*')
        .single();

      if (error) return res.status(400).json({ error: error.message });
      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'customization_post_created',
        entityType: 'customization_post',
        entityId: data.id,
        details: { store_id: storeId, title: data.title },
      });
      return res.status(201).json({ success: true, item: data, entity });
    }

    return res.status(400).json({ error: 'Invalid entity. Must be product, pricing, or post.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
