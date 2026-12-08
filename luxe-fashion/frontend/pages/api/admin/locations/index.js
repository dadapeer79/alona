// ============================================
// GET / POST / PATCH / DELETE /api/admin/locations
// Manage serviceable marketplace_locations hubs across India
// ============================================
import { supabaseAdmin, requireAdmin, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';

function slugifyLoc(city, state) {
  return `${city}-${state}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { data, error } = await supabaseAdmin
      .from('marketplace_locations')
      .select('*')
      .order('display_order', { ascending: true })
      .order('city', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true, locations: data || [] });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const country = typeof body.country === 'string' && body.country.trim() ? body.country.trim() : 'India';

    if (!city || !state) {
      return res.status(400).json({ error: 'City and state are required.' });
    }

    const slug = body.slug ? slugifyLoc(body.slug, '') : slugifyLoc(city, state);
    const { data, error } = await supabaseAdmin
      .from('marketplace_locations')
      .insert({
        city,
        state,
        country,
        slug,
        is_serviceable: body.is_serviceable !== undefined ? Boolean(body.is_serviceable) : true,
        is_featured: Boolean(body.is_featured),
        display_order: Number.isFinite(Number(body.display_order)) ? Number(body.display_order) : 0,
      })
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });

    await recordAdminAuditLog({
      adminId: auth.user.id,
      action: 'location_created',
      entityType: 'marketplace_location',
      entityId: data.id,
      details: { city, state },
    });

    return res.status(201).json({ success: true, location: data });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    if (!body.id) return res.status(400).json({ error: 'Location id is required.' });

    const updates = { updated_at: new Date().toISOString() };
    if (body.city !== undefined) updates.city = String(body.city).trim();
    if (body.state !== undefined) updates.state = String(body.state).trim();
    if (body.is_serviceable !== undefined) updates.is_serviceable = Boolean(body.is_serviceable);
    if (body.is_featured !== undefined) updates.is_featured = Boolean(body.is_featured);
    if (body.display_order !== undefined) updates.display_order = Number(body.display_order) || 0;

    const { data, error } = await supabaseAdmin
      .from('marketplace_locations')
      .update(updates)
      .eq('id', body.id)
      .select('*')
      .single();
    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json({ success: true, location: data });
  }

  if (req.method === 'DELETE') {
    const id = req.query.id || req.body?.id;
    if (!id) return res.status(400).json({ error: 'Location id is required.' });
    const { error } = await supabaseAdmin.from('marketplace_locations').delete().eq('id', id);
    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ success: true, message: 'Location removed.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
