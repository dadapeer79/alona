// ============================================
// GET / POST /api/admin/products
// Admin-only full retail catalog view & store-validated creation
// ============================================
import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages } from '../../../../lib/supabaseAdmin';

const VALID_PUB_STATUS = new Set(['draft', 'pending_review', 'published', 'archived']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    try {
      const { store_id = 'all', publication_status = 'all', is_active = 'all', search = '', category = 'all', page = '1', limit = '50' } = req.query;
      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
      const offset = (pageNum - 1) * limitNum;

      let query = supabaseAdmin
        .from('products')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (store_id && store_id !== 'all') query = query.eq('store_id', store_id);
      if (publication_status && publication_status !== 'all') query = query.eq('publication_status', publication_status);
      if (is_active === 'true') query = query.eq('is_active', true);
      if (is_active === 'false') query = query.eq('is_active', false);
      if (category && category !== 'all') query = query.eq('category', category);
      if (search && String(search).trim()) {
        const safe = String(search).replace(/[%_,()]/g, ' ').trim();
        if (safe) {
          query = query.or(`name.ilike.%${safe}%,slug.ilike.%${safe}%,brand.ilike.%${safe}%,fabric.ilike.%${safe}%`);
        }
      }

      query = query.range(offset, offset + limitNum - 1);

      const [{ data: products, count, error }, { data: stores }] = await Promise.all([
        query,
        supabaseAdmin.from('stores').select('id, store_code, slug, name, status, is_alona_official, is_verified'),
      ]);

      if (error) return res.status(500).json({ error: error.message });
      const storeMap = new Map((stores || []).map((s) => [s.id, s]));

      return res.status(200).json({
        success: true,
        products: (products || []).map((p) => ({
          ...p,
          store: p.store_id ? storeMap.get(p.store_id) || null : null,
        })),
        stores: stores || [],
        pagination: {
          total: count || 0,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil((count || 0) / limitNum) || 1,
        },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    if (!body.name || body.price === undefined) {
      return res.status(400).json({ error: 'Product name and price are required.' });
    }

    const resolvedBrand = body.brand || 'ALONA';
    const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
      storeId: body.store_id ?? body.storeId,
      brand: resolvedBrand,
      allowOfficialDefault: true,
    });
    if (storeErr || !storeId) {
      return res.status(400).json({ error: storeErr || 'Valid store_id is required.' });
    }

    const slug = body.slug?.trim() || `${String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}-${Date.now()}`;
    const price = Number(body.price);
    const salePrice = body.salePrice !== undefined ? Number(body.salePrice) : (body.sale_price ? Number(body.sale_price) : null);
    const pubStatus = VALID_PUB_STATUS.has(body.publication_status) ? body.publication_status : 'published';
    const sizes = body.sizes || body.size_stock || [];
    const sizeStockSum = Array.isArray(sizes) ? sizes.reduce((t, s) => t + (Number(s?.stock) || 0), 0) : 0;
    const stockNum = body.stock !== undefined && body.stock !== ''
      ? Math.max(parseInt(body.stock, 10) || 0, 0)
      : sizeStockSum;
    const stockStatus = body.stock_status === 'out_of_stock' || (body.stock !== undefined && stockNum === 0)
      ? 'out_of_stock'
      : 'in_stock';

    const payload = {
      store_id: storeId,
      category_id: body.category_id || null,
      name: String(body.name).trim(),
      slug,
      description: body.description || '',
      short_description: body.shortDescription ?? body.short_description ?? null,
      price,
      sale_price: salePrice && salePrice > 0 ? salePrice : null,
      cost_price: body.costPrice ? Number(body.costPrice) : null,
      price_unit: body.price_unit || 'piece',
      fabric: body.fabric || null,
      gsm: body.gsm ? parseInt(body.gsm, 10) : null,
      moq: body.moq ? Math.max(parseInt(body.moq, 10) || 1, 1) : 1,
      is_customizable: Boolean(body.is_customizable),
      customization_options: Array.isArray(body.customization_options) ? body.customization_options : [],
      publication_status: pubStatus,
      images: sanitizeProductImages(body.images),
      model3d_url: body.model3dUrl || body.model3d_url || null,
      video_url: body.videoUrl || body.video_url || null,
      category: body.category || 'tops',
      collection: body.collection || 'tops',
      sub_category: body.subCategory || body.sub_category || null,
      tags: body.tags || [],
      brand: resolvedBrand,
      colors: body.colors || [],
      sizes,
      size_stock: sizes,
      stock: stockNum,
      total_stock: stockNum,
      stock_status: stockStatus,
      is_bestseller: Boolean(body.isBestseller ?? body.is_bestseller),
      is_new_arrival: Boolean(body.isNewArrival ?? body.is_new_arrival),
      is_trending: Boolean(body.isTrending ?? body.is_trending),
      is_on_sale: Boolean(body.isOnSale ?? body.is_on_sale ?? (salePrice && salePrice > 0 && salePrice < price)),
      is_featured: Boolean(body.isFeatured ?? body.is_featured),
      is_sponsored: Boolean(body.is_sponsored),
      is_active: body.isActive ?? body.is_active ?? true,
      material: body.material || null,
      care_instructions: body.careInstructions || body.care_instructions || null,
      fit: body.fit || null,
      occasion: body.occasion || [],
    };

    const { data, error } = await supabaseAdmin.from('products').insert(payload).select('*').single();
    if (error) return res.status(400).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'product_created',
      entityType: 'product',
      entityId: data.id,
      details: { store_id: storeId, name: data.name, publication_status: data.publication_status },
    });

    return res.status(201).json({ success: true, product: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
