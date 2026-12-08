// ============================================
// GET / POST /api/admin/wholesale
// Admin management of store-attributed wholesale products
// ============================================
import { supabaseAdmin, requireAdmin, resolveAdminWriteStoreId, recordAdminAuditLog, sanitizeProductImages } from '../../../../lib/supabaseAdmin';

const VALID_PUB_STATUS = new Set(['draft', 'pending_review', 'published', 'archived']);

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { store_id = 'all', publication_status = 'all', search = '' } = req.query;

    let query = supabaseAdmin
      .from('wholesale_products')
      .select('*')
      .order('created_at', { ascending: false });

    if (store_id && store_id !== 'all') query = query.eq('store_id', store_id);
    if (publication_status && publication_status !== 'all') query = query.eq('publication_status', publication_status);
    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) query = query.or(`name.ilike.%${safe}%,brand.ilike.%${safe}%,fabric.ilike.%${safe}%`);
    }

    const [{ data, error }, { data: stores }] = await Promise.all([
      query,
      supabaseAdmin.from('stores').select('id, store_code, slug, name, status, is_alona_official'),
    ]);

    if (error) return res.status(500).json({ error: error.message });
    const storeMap = new Map((stores || []).map((s) => [s.id, s]));

    return res.status(200).json({
      success: true,
      products: (data || []).map((w) => ({
        ...w,
        store: w.store_id ? storeMap.get(w.store_id) || null : null,
      })),
      stores: stores || [],
    });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
    if (!name || !brand) {
      return res.status(400).json({ error: 'Wholesale product name and brand are required.' });
    }

    const { storeId, error: storeErr } = await resolveAdminWriteStoreId({
      storeId: body.store_id ?? body.storeId,
      brand,
      allowOfficialDefault: true,
    });
    if (storeErr || !storeId) {
      return res.status(400).json({ error: storeErr || 'Valid store_id is required.' });
    }

    const pubStatus = VALID_PUB_STATUS.has(body.publication_status) ? body.publication_status : 'published';

    const payload = {
      store_id: storeId,
      category_id: body.category_id || null,
      brand,
      name,
      description: body.description || '',
      wholesale_price: parseFloat(body.wholesale_price) || 0,
      moq: Math.max(parseInt(body.moq, 10) || 1, 1),
      stock: parseInt(body.stock, 10) || 0,
      sizes: Array.isArray(body.sizes) ? body.sizes : [],
      colors: Array.isArray(body.colors) ? body.colors : [],
      images: sanitizeProductImages(body.images),
      fabric: body.fabric || null,
      gsm: body.gsm ? parseInt(body.gsm, 10) : null,
      price_tiers: Array.isArray(body.price_tiers) ? body.price_tiers : [],
      sample_work_urls: Array.isArray(body.sample_work_urls) ? body.sample_work_urls : [],
      publication_status: pubStatus,
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
    };

    const { data, error } = await supabaseAdmin.from('wholesale_products').insert(payload).select('*').single();
    if (error) return res.status(400).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'wholesale_product_created',
      entityType: 'wholesale_product',
      entityId: data.id,
      details: { store_id: storeId, name: data.name, brand: data.brand },
    });

    return res.status(201).json({ success: true, product: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
