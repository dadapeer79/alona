// ============================================
// SERVER-ONLY SUPABASE ADMIN & AUTH HELPERS
// Never import this file in client-side components.
// ============================================
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

let cachedAdminClient = null;

/**
 * Returns a server-only Supabase client using the service_role key.
 * Throws if invoked accidentally in a browser environment or missing credentials.
 */
export function getSupabaseAdmin() {
  if (typeof window !== 'undefined') {
    throw new Error('supabaseAdmin cannot be used in browser code.');
  }

  if (cachedAdminClient) return cachedAdminClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  }

  cachedAdminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAdminClient;
}

export const supabaseAdmin = getSupabaseAdmin();

/**
 * Extracts and verifies a Supabase Bearer JWT from the incoming request.
 * Returns the authenticated Supabase User or null.
 */
export async function getAuthenticatedUser(req) {
  const authHeader = req?.headers?.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) return null;

  const client = getSupabaseAdmin();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

/**
 * Fetches the authoritative profile record for a verified user ID from public.profiles.
 */
export async function getUserProfile(userId) {
  if (!userId) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('profiles')
    .select('id, email, role, name, phone, is_active')
    .eq('id', userId)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * Checks whether an authenticated user holds an active admin role in public.profiles.
 */
export async function isAuthorizedAdmin(user) {
  if (!user?.id) return false;
  const profile = await getUserProfile(user.id);
  return Boolean(profile && profile.role === 'admin' && profile.is_active !== false);
}

/**
 * Verifies authentication on an API route.
 * Sends 401/403 and returns null if unauthorized.
 */
export async function requireAuth(req, res) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }

  const profile = await getUserProfile(user.id);
  if (profile && profile.is_active === false) {
    res.status(403).json({ error: 'Account is suspended' });
    return null;
  }

  return { user, profile };
}

/**
 * Verifies both Supabase authentication and server-side admin role.
 * Never trusts client-supplied role claims.
 */
export async function requireAdmin(req, res) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }

  const profile = await getUserProfile(user.id);
  if (!profile || profile.role !== 'admin' || profile.is_active === false) {
    res.status(403).json({ error: 'Admin access required' });
    return null;
  }

  return { user, profile };
}

export const PUBLIC_PRODUCT_COLUMNS = [
  'id',
  'store_id',
  'category_id',
  'name',
  'slug',
  'description',
  'short_description',
  'price',
  'sale_price',
  'price_unit',
  'category',
  'collection',
  'sub_category',
  'stock',
  'total_stock',
  'stock_status',
  'sku',
  'brand',
  'fabric',
  'gsm',
  'moq',
  'is_customizable',
  'customization_options',
  'publication_status',
  'is_new_arrival',
  'is_on_sale',
  'is_trending',
  'is_bestseller',
  'is_featured',
  'is_sponsored',
  'is_active',
  'images',
  'sizes',
  'size_stock',
  'colors',
  'tags',
  'model3d_url',
  'video_url',
  'rating',
  'num_reviews',
  'view_count',
  'sold_count',
  'material',
  'care_instructions',
  'fit',
  'occasion',
  'meta_title',
  'meta_description',
  'rank_score',
  'created_at',
  'updated_at',
].join(', ');

export function isMissingSchemaTableError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(msg);
}

/**
 * Fetches public metadata for active stores (status = 'active') whose linked
 * seller (if present) is 'approved'. Never returns seller_id or private seller PII.
 * Fails closed on error so inactive/unapproved/unassigned items are never exposed.
 */
export async function getActiveStores() {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('stores')
    .select('id, store_code, slug, name, logo_url, is_alona_official, is_verified, is_featured, is_sponsored, manual_rank, rank_score, status, seller_id')
    .eq('status', 'active');

  if (error) {
    console.error('Failed to load active stores:', error.message);
    return { stores: [], storeMap: new Map(), activeStoreIds: [], error };
  }

  const sellerIds = [...new Set((data || []).map((s) => s.seller_id).filter(Boolean))];
  const sellerStatusMap = new Map();

  if (sellerIds.length > 0) {
    const { data: sellers, error: sellerErr } = await client
      .from('sellers')
      .select('id, status')
      .in('id', sellerIds);

    if (sellerErr) {
      console.error('Failed to verify seller approval status:', sellerErr.message);
      return { stores: [], storeMap: new Map(), activeStoreIds: [], error: sellerErr };
    }
    for (const seller of sellers || []) {
      sellerStatusMap.set(seller.id, seller.status);
    }
  }

  const approvedActiveStores = [];
  const storeMap = new Map();
  for (const s of data || []) {
    if (s.seller_id && sellerStatusMap.get(s.seller_id) !== 'approved') {
      continue;
    }
    const safeStore = {
      id: s.id,
      store_code: s.store_code,
      slug: s.slug,
      name: s.name,
      logo_url: s.logo_url || null,
      is_alona_official: Boolean(s.is_alona_official),
      is_verified: Boolean(s.is_verified),
      is_featured: Boolean(s.is_featured),
      is_sponsored: Boolean(s.is_sponsored),
      manual_rank: Number.isFinite(Number(s.manual_rank)) ? Number(s.manual_rank) : 100,
      rank_score: Number.isFinite(Number(s.rank_score)) ? Number(s.rank_score) : 0,
      status: s.status,
    };
    approvedActiveStores.push(safeStore);
    storeMap.set(s.id, safeStore);
  }

  approvedActiveStores.sort((a, b) => {
    if (a.is_alona_official !== b.is_alona_official) return b.is_alona_official ? 1 : -1;
    if (a.manual_rank !== b.manual_rank) return a.manual_rank - b.manual_rank;
    if (a.is_featured !== b.is_featured) return b.is_featured ? 1 : -1;
    if (a.rank_score !== b.rank_score) return b.rank_score - a.rank_score;
    return a.name.localeCompare(b.name);
  });

  return {
    stores: approvedActiveStores,
    storeMap,
    activeStoreIds: approvedActiveStores.map((s) => s.id),
    error: null,
  };
}

export const getVerifiedActiveStoresForOrder = getActiveStores;

/**
 * Resolves and validates a target store_id for admin write APIs.
 * - Preserves official ALONA assignment for ALONA-branded items when explicitly omitted.
 * - Rejects silent assignment to ALONA for non-ALONA partner brands.
 */
export async function resolveAdminWriteStoreId({ storeId, brand, allowOfficialDefault = false }) {
  const client = getSupabaseAdmin();

  if (storeId !== undefined) {
    const trimmed = typeof storeId === 'string' ? storeId.trim() : '';
    if (!trimmed) {
      return { storeId: null, error: 'store_id cannot be empty.' };
    }
    const { data: store, error } = await client
      .from('stores')
      .select('id, status, is_alona_official')
      .eq('id', trimmed)
      .single();

    if (error || !store) {
      return { storeId: null, error: 'Selected store not found.' };
    }
    return { storeId: store.id, error: null };
  }

  const normalizedBrand = String(brand || '').trim().toUpperCase();
  const isAlonaBrand = allowOfficialDefault && (normalizedBrand === 'ALONA' || normalizedBrand === 'ALONA LABEL');
  if (!isAlonaBrand) {
    return { storeId: null, error: 'store_id is required for non-ALONA partner listings and coupons.' };
  }

  const { data: officialStore, error } = await client
    .from('stores')
    .select('id')
    .eq('is_alona_official', true)
    .eq('status', 'active')
    .limit(1)
    .single();

  if (error || !officialStore) {
    return { storeId: null, error: 'Official ALONA LABEL store not found. Run Phase 1 migration first.' };
  }

  return { storeId: officialStore.id, error: null };
}

/**
 * Sanitizes and deduplicates product image arrays server-side.
 * Accepts string URLs or objects containing `.url` / `.publicUrl`, keeps valid HTTPS URLs only,
 * and rejects blob:, data:, or insecure strings.
 */
export function sanitizeProductImages(inputList) {
  if (!Array.isArray(inputList)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of inputList) {
    const raw =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
          ? item.url || item.publicUrl || ''
          : '';
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    if (/^(blob:|data:|javascript:|http:\/\/)/i.test(trimmed)) continue;
    if (!/^https:\/\//i.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
  }
  return clean;
}

/**
 * Converts a product name or requested slug into a clean, ASCII URL-safe segment.
 */
export function slugifyProductSegment(value, { fallback = 'product', maxLength = 80 } = {}) {
  const cleaned = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return cleaned || fallback;
}

/**
 * Resolves an unambiguous, globally unique slug for public.products (`products_slug_key`),
 * so `/product/[slug]` URLs always map uniquely to one product.
 * - Across stores: if another store owns `<base>`, disambiguates with `-<storeSlug>` (then `-2`, `-3`...).
 * - Same store: disambiguates duplicates with `-2`, `-3`, etc.
 * - Intentional edit (`autoDisambiguate: false`): reports `conflict: true` instead of silently altering slug.
 */
export async function resolveUniqueProductSlug({
  desiredSlug = '',
  productName = '',
  storeId = null,
  excludeProductId = null,
  autoDisambiguate = true,
} = {}) {
  const client = getSupabaseAdmin();
  const rawSource = typeof desiredSlug === 'string' && desiredSlug.trim() ? desiredSlug.trim() : productName;
  const baseSlug = slugifyProductSegment(rawSource);

  const { data: existingRows, error } = await client
    .from('products')
    .select('id, slug, store_id')
    .or(`slug.eq.${baseSlug},slug.like.${baseSlug}-%`);

  if (error) {
    throw new Error(error.message || 'Unable to check existing product slugs.');
  }

  const otherRows = (existingRows || []).filter((r) => !excludeProductId || r.id !== excludeProductId);
  const usedSlugs = new Set(otherRows.map((r) => String(r.slug || '').toLowerCase()).filter(Boolean));
  const exactOwner = otherRows.find((r) => String(r.slug || '').toLowerCase() === baseSlug);

  if (!exactOwner && !usedSlugs.has(baseSlug)) {
    return { slug: baseSlug, conflict: false, changed: false };
  }

  if (!autoDisambiguate) {
    return {
      slug: baseSlug,
      conflict: true,
      existingOwnerStoreId: exactOwner?.store_id || null,
    };
  }

  // Try store-namespaced base first if another store holds the base slug
  let candidateRoot = baseSlug;
  if (storeId && exactOwner?.store_id && exactOwner.store_id !== storeId) {
    const { data: storeRow } = await client
      .from('stores')
      .select('slug')
      .eq('id', storeId)
      .maybeSingle();

    if (storeRow?.slug) {
      const storePart = slugifyProductSegment(storeRow.slug, { fallback: 'store', maxLength: 32 });
      const storeScoped = `${baseSlug.slice(0, 72).replace(/-+$/g, '')}-${storePart}`;
      if (!usedSlugs.has(storeScoped)) {
        return { slug: storeScoped, conflict: false, changed: true };
      }
      candidateRoot = storeScoped;
    }
  }

  for (let i = 2; i <= 99; i += 1) {
    const numbered = `${candidateRoot.slice(0, 76).replace(/-+$/g, '')}-${i}`;
    if (!usedSlugs.has(numbered)) {
      return { slug: numbered, conflict: false, changed: true };
    }
  }

  const randomSuffix = crypto.randomBytes(3).toString('hex');
  return {
    slug: `${baseSlug.slice(0, 70).replace(/-+$/g, '')}-${randomSuffix}`,
    conflict: false,
    changed: true,
  };
}

/**
 * Inserts a product row with automatic unique slug resolution and race-safe 23505 retry.
 */
export async function insertProductWithUniqueSlug({ payload, desiredSlug = '', storeId = null }) {
  const client = getSupabaseAdmin();
  let nextSlugInput = desiredSlug;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { slug } = await resolveUniqueProductSlug({
      desiredSlug: nextSlugInput,
      productName: payload.name,
      storeId: storeId || payload.store_id,
      autoDisambiguate: true,
    });

    const { data, error } = await client
      .from('products')
      .insert({ ...payload, slug })
      .select('*')
      .single();

    if (!error && data) {
      return { data, error: null };
    }

    const isSlugUniqueViolation =
      error?.code === '23505' &&
      (/products_slug_key/i.test(error?.message || '') || /slug/i.test(error?.details || error?.message || ''));

    if (!isSlugUniqueViolation || attempt === 3) {
      return { data: null, error };
    }

    nextSlugInput = `${slug.slice(0, 70).replace(/-+$/g, '')}-${crypto.randomBytes(2).toString('hex')}`;
  }

  return { data: null, error: new Error('Unable to allocate unique product slug.') };
}

/**
 * Generates collision-resistant reference IDs for stores, sellers, applications, enquiries, and orders.
 */
export function generateReferenceCode(prefix) {
  const timestamp = Date.now().toString(36).toUpperCase().slice(-5);
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}${random}`;
}

/**
 * Records an admin audit log entry safely (non-blocking if table not yet migrated).
 */
export async function recordAdminAuditLog({ adminId, action, entityType, entityId = null, details = {} }) {
  try {
    const client = getSupabaseAdmin();
    await client.from('admin_audit_logs').insert({
      admin_id: adminId,
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.warn('Admin audit log skipped:', err?.message);
  }
}
