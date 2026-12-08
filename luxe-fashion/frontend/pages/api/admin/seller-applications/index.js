// ============================================
// GET /api/admin/seller-applications
// Admin list & status counts of seller onboarding applications
// ============================================
import { supabaseAdmin, requireAdmin } from '../../../../lib/supabaseAdmin';

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { status = 'all', search = '', page = '1', limit = '25' } = req.query;
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const offset = (pageNum - 1) * limitNum;

    let query = supabaseAdmin
      .from('seller_applications')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    if (search && String(search).trim()) {
      const safe = String(search).replace(/[%_,()]/g, ' ').trim();
      if (safe) {
        query = query.or(
          `store_name.ilike.%${safe}%,owner_name.ilike.%${safe}%,application_ref.ilike.%${safe}%,city.ilike.%${safe}%,state.ilike.%${safe}%,email.ilike.%${safe}%`
        );
      }
    }

    query = query.range(offset, offset + limitNum - 1);

    const [{ data: applications, count, error }, { data: allStatuses }] = await Promise.all([
      query,
      supabaseAdmin.from('seller_applications').select('status'),
    ]);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const storeIds = [...new Set((applications || []).map((a) => a.approved_store_id).filter(Boolean))];
    const storeMap = new Map();
    if (storeIds.length > 0) {
      const { data: stores } = await supabaseAdmin
        .from('stores')
        .select('id, store_code, slug, name, status, is_verified')
        .in('id', storeIds);
      for (const s of stores || []) {
        storeMap.set(s.id, s);
      }
    }

    const summary = {
      all: (allStatuses || []).length,
      pending_verification: 0,
      approved: 0,
      rejected: 0,
      info_required: 0,
    };
    for (const row of allStatuses || []) {
      if (summary[row.status] !== undefined) summary[row.status] += 1;
    }

    return res.status(200).json({
      success: true,
      applications: (applications || []).map((app) => ({
        ...app,
        approved_store: app.approved_store_id ? storeMap.get(app.approved_store_id) || null : null,
      })),
      summary,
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
