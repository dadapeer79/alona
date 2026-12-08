// ============================================
// GET / PATCH /api/admin/seller-applications/[id]
// Review, request info, reject, or approve seller application
// Approval atomically creates private seller + public store + assigns seller-to-store.
// ============================================
import { supabaseAdmin, requireAdmin, generateReferenceCode, recordAdminAuditLog } from '../../../../lib/supabaseAdmin';

const VALID_DECISIONS = new Set(['approve', 'reject', 'request_info', 'pending']);

function slugifyName(value) {
  const base = String(value || 'store')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `store-${Date.now().toString(36)}`;
}

async function resolveUniqueStoreSlug(preferredNameOrSlug) {
  const baseSlug = slugifyName(preferredNameOrSlug);
  const { data: existing } = await supabaseAdmin
    .from('stores')
    .select('slug')
    .ilike('slug', `${baseSlug}%`);

  const used = new Set((existing || []).map((row) => row.slug));
  if (!used.has(baseSlug)) return baseSlug;

  let suffix = 2;
  while (used.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

async function findMatchingLocationId(city, state, explicitLocationId) {
  if (explicitLocationId) return explicitLocationId;
  if (!city || !state) return null;
  const { data } = await supabaseAdmin
    .from('marketplace_locations')
    .select('id')
    .ilike('city', city.trim())
    .ilike('state', state.trim())
    .limit(1)
    .maybeSingle();
  return data?.id || null;
}

export default async function handler(req, res) {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Application ID is required.' });
  }

  const { data: application, error: fetchErr } = await supabaseAdmin
    .from('seller_applications')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !application) {
    return res.status(404).json({ error: 'Seller application not found.' });
  }

  if (req.method === 'GET') {
    const [sellerRes, storeRes] = await Promise.all([
      application.approved_seller_id
        ? supabaseAdmin.from('sellers').select('*').eq('id', application.approved_seller_id).maybeSingle()
        : Promise.resolve({ data: null }),
      application.approved_store_id
        ? supabaseAdmin.from('stores').select('*').eq('id', application.approved_store_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    return res.status(200).json({
      success: true,
      application: {
        ...application,
        approved_seller: sellerRes.data || null,
        approved_store: storeRes.data || null,
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const action = body.action || (
      body.status === 'approved' ? 'approve' :
      body.status === 'rejected' ? 'reject' :
      body.status === 'info_required' ? 'request_info' :
      body.status === 'pending_verification' ? 'pending' : ''
    );

    if (!VALID_DECISIONS.has(action)) {
      return res.status(400).json({
        error: 'Valid action required: approve, reject, request_info, or pending.',
      });
    }

    const now = new Date().toISOString();
    const adminNotes = typeof body.admin_notes === 'string'
      ? body.admin_notes.trim()
      : (application.admin_notes || null);

    if (action === 'reject' || action === 'request_info' || action === 'pending') {
      const nextStatus =
        action === 'reject' ? 'rejected' :
        action === 'request_info' ? 'info_required' :
        'pending_verification';

      if (action === 'reject' && !adminNotes) {
        return res.status(400).json({ error: 'Please provide admin_notes explaining the rejection reason.' });
      }

      const { data: updatedApp, error: updateErr } = await supabaseAdmin
        .from('seller_applications')
        .update({
          status: nextStatus,
          admin_notes: adminNotes,
          reviewed_by: auth.user.id,
          reviewed_at: now,
          updated_at: now,
        })
        .eq('id', application.id)
        .select('*')
        .single();

      if (updateErr) {
        return res.status(500).json({ error: updateErr.message });
      }

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: `seller_application_${action}`,
        entityType: 'seller_application',
        entityId: application.id,
        details: { application_ref: application.application_ref, status: nextStatus, admin_notes: adminNotes },
      });

      return res.status(200).json({
        success: true,
        message: `Application updated to ${nextStatus}.`,
        application: updatedApp,
      });
    }

    // --- APPROVE FLOW: Create Seller + Store + Assign Seller to Store ---
    if (application.status === 'approved' && application.approved_seller_id && application.approved_store_id) {
      return res.status(400).json({
        error: 'Application is already approved and linked to an existing seller and store.',
      });
    }

    let createdSellerId = null;
    let createdStoreId = null;

    try {
      // 1. Create or reuse seller record
      let seller = null;
      if (application.approved_seller_id) {
        const { data: existingSeller } = await supabaseAdmin
          .from('sellers')
          .update({ status: 'approved', updated_at: now })
          .eq('id', application.approved_seller_id)
          .select('*')
          .single();
        seller = existingSeller;
      }

      if (!seller) {
        const seller_code = generateReferenceCode('SLR');
        const { data: newSeller, error: sellerErr } = await supabaseAdmin
          .from('sellers')
          .insert({
            seller_code,
            owner_name: application.owner_name,
            business_name: body.store_name?.trim() || application.store_name,
            phone: application.mobile,
            email: application.email,
            gstin: application.gstin || null,
            business_address: application.business_address,
            city: application.city,
            state: application.state,
            status: 'approved',
            notes: adminNotes || `Approved from application ${application.application_ref}`,
          })
          .select('*')
          .single();

        if (sellerErr || !newSeller) {
          throw new Error(sellerErr?.message || 'Failed to create seller record.');
        }
        seller = newSeller;
        createdSellerId = newSeller.id;
      }

      // 2. Create or reuse linked storefront record
      let store = null;
      if (application.approved_store_id) {
        const { data: existingStore } = await supabaseAdmin
          .from('stores')
          .update({
            seller_id: seller.id,
            status: body.activate_store === false ? 'pending' : 'active',
            updated_at: now,
          })
          .eq('id', application.approved_store_id)
          .select('*')
          .single();
        store = existingStore;
      }

      if (!store) {
        const targetName = body.store_name?.trim() || application.store_name;
        const slug = await resolveUniqueStoreSlug(body.store_slug || targetName);
        const store_code = generateReferenceCode('STR');
        const locationId = await findMatchingLocationId(application.city, application.state, body.location_id);

        const { data: newStore, error: storeErr } = await supabaseAdmin
          .from('stores')
          .insert({
            store_code,
            seller_id: seller.id,
            location_id: locationId,
            slug,
            name: targetName,
            logo_url: body.logo_url ?? application.logo_url ?? null,
            banner_url: body.banner_url ?? null,
            description: body.description ?? application.description ?? application.products_services ?? null,
            city: application.city,
            state: application.state,
            categories: Array.isArray(application.categories) ? application.categories : [],
            is_alona_official: false,
            is_verified: body.is_verified !== undefined ? Boolean(body.is_verified) : true,
            is_featured: Boolean(body.is_featured),
            is_sponsored: Boolean(body.is_sponsored),
            manual_rank: Number.isFinite(Number(body.manual_rank)) ? Number(body.manual_rank) : 100,
            status: body.activate_store === false ? 'pending' : 'active',
          })
          .select('*')
          .single();

        if (storeErr || !newStore) {
          throw new Error(storeErr?.message || 'Failed to create storefront record.');
        }
        store = newStore;
        createdStoreId = newStore.id;
      }

      // 3. Finalize seller application link
      const { data: updatedApp, error: appErr } = await supabaseAdmin
        .from('seller_applications')
        .update({
          status: 'approved',
          admin_notes: adminNotes,
          reviewed_by: auth.user.id,
          reviewed_at: now,
          approved_seller_id: seller.id,
          approved_store_id: store.id,
          updated_at: now,
        })
        .eq('id', application.id)
        .select('*')
        .single();

      if (appErr) {
        throw new Error(appErr.message || 'Failed to finalize application approval.');
      }

      await recordAdminAuditLog({
        adminId: auth.user.id,
        action: 'seller_application_approved',
        entityType: 'seller_application',
        entityId: application.id,
        details: {
          application_ref: application.application_ref,
          seller_id: seller.id,
          seller_code: seller.seller_code,
          store_id: store.id,
          store_code: store.store_code,
          store_slug: store.slug,
        },
      });

      return res.status(200).json({
        success: true,
        message: `Application approved! Seller ${seller.seller_code} and Store ${store.store_code} created.`,
        application: updatedApp,
        seller,
        store,
      });
    } catch (approvalErr) {
      // Best-effort rollback of newly created entities if multi-step write failed mid-way
      if (createdStoreId) {
        await supabaseAdmin.from('stores').delete().eq('id', createdStoreId);
      }
      if (createdSellerId) {
        await supabaseAdmin.from('sellers').delete().eq('id', createdSellerId);
      }
      return res.status(500).json({ error: approvalErr.message || 'Approval workflow failed.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
