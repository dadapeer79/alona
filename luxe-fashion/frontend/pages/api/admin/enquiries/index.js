// ============================================
// GET /api/admin/enquiries
// Admin centralized inbox for marketplace customer enquiries
// ============================================
import { supabaseAdmin, requireAdmin } from '../../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      status = 'all',
      enquiry_type = 'all',
      store_id = 'all',
      channel = 'all',
      search = '',
      page = '1',
      limit = '25',
    } = req.query;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from('customer_enquiries')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (status && status !== 'all') query = query.eq('status', status);
    if (enquiry_type && enquiry_type !== 'all') query = query.eq('enquiry_type', enquiry_type);
    if (store_id && store_id !== 'all') query = query.eq('store_id', store_id);
    if (channel && channel !== 'all') query = query.eq('channel', channel);
    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) {
        query = query.or(
          `enquiry_ref.ilike.%${safe}%,customer_name.ilike.%${safe}%,customer_phone.ilike.%${safe}%,customer_email.ilike.%${safe}%,message.ilike.%${safe}%`
        );
      }
    }

    query = query.range(offset, offset + limitNum - 1);

    const [{ data: enquiries, count, error }, { data: allStatuses }, { data: stores }] = await Promise.all([
      query,
      supabaseAdmin.from('customer_enquiries').select('status'),
      supabaseAdmin.from('stores').select('id, store_code, slug, name, is_alona_official'),
    ]);

    if (error) return res.status(500).json({ error: error.message });

    const storeMap = new Map((stores || []).map((s) => [s.id, s]));
    const summary = { all: (allStatuses || []).length, new: 0, in_review: 0, quoted: 0, converted: 0, closed: 0 };
    for (const row of allStatuses || []) {
      if (summary[row.status] !== undefined) summary[row.status] += 1;
    }

    return res.status(200).json({
      success: true,
      enquiries: (enquiries || []).map((enq) => ({
        ...enq,
        store: enq.store_id ? storeMap.get(enq.store_id) || null : null,
      })),
      summary,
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
