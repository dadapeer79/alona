-- ============================================================================
-- ALONA LABEL — Read-Only Pre-Cleanup Inspection Report
-- Purpose:   Inspect all 15 candidate deletion targets, legacy store_id gaps,
--            cascade/trigger paths, and schema-safe protected baselines BEFORE
--            populating 20261206000003_test_catalogue_cleanup.sql.
-- Safety:    100% READ-ONLY SELECT queries. Kept outside supabase/migrations/
--            so it is never auto-executed by migration runners.
-- ============================================================================

-- ============================================================================
-- 1. EXACT ID SETS & DETERMINISTIC TABLE DIGESTS FOR ALL 15 DELETION TARGETS
--    Review Section 2 first to separate test rows (delete_ids) from any
--    genuine customer/partner rows (keep_ids) before populating 20261206000003.
-- ============================================================================
SELECT '1. whatsapp_messages' AS deletion_target, count(*) AS row_count,
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text AS current_uuid_array,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') AS table_digest
FROM public.whatsapp_messages t
UNION ALL
SELECT '2. whatsapp_conversations', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.whatsapp_conversations t
UNION ALL
SELECT '3. whatsapp_webhook_events', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.whatsapp_webhook_events t
UNION ALL
SELECT '4. featured_promotions', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.featured_promotions t
UNION ALL
SELECT '5. reviews', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.reviews t
UNION ALL
SELECT '6. orders', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.orders t
UNION ALL
SELECT '7. quotations', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.quotations t
UNION ALL
SELECT '8. customer_enquiries', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.customer_enquiries t
UNION ALL
SELECT '9. coupons', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.coupons t
UNION ALL
SELECT '10. wholesale_products', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.wholesale_products t
UNION ALL
SELECT '11. customization_posts', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.customization_posts t
UNION ALL
SELECT '12. customization_pricing', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.customization_pricing t
UNION ALL
SELECT '13. customization_products', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.customization_products t
UNION ALL
SELECT '14. products', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.products t
UNION ALL
SELECT '15. categories (non-official)', count(*),
       COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[])::text,
       COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.categories t
WHERE t.slug NOT IN ('tops', 'mens-tops', 'womens-tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization');

-- ============================================================================
-- 2. HUMAN REVIEW OF CANDIDATE ROWS (SEPARATE TEST ROWS VS GENUINE RECORDS)
-- ============================================================================
SELECT id, name, slug, brand, price, is_active, publication_status, store_id, created_at
FROM public.products
ORDER BY created_at DESC;

SELECT id, brand, name, wholesale_price, moq, is_active, publication_status, store_id, created_at
FROM public.wholesale_products
ORDER BY created_at DESC;

SELECT id, name, is_active, publication_status, store_id, created_at
FROM public.customization_products
ORDER BY created_at DESC;

SELECT id, min_quantity, max_quantity, price_per_unit, is_active, store_id, created_at
FROM public.customization_pricing
ORDER BY min_quantity ASC;

SELECT id, title, is_published, publication_status, store_id, created_at
FROM public.customization_posts
ORDER BY created_at DESC;

SELECT id, code, discount_value, is_active, store_id, created_at
FROM public.coupons
ORDER BY created_at DESC;

SELECT id, user_id, customer_name, phone, total_amount, store_id, created_at
FROM public.orders
ORDER BY created_at DESC;

SELECT id, product_id, user_id, rating, is_approved
FROM public.reviews
ORDER BY id;

SELECT id, enquiry_ref, customer_name, customer_phone, enquiry_type, status, store_id, created_at
FROM public.customer_enquiries
ORDER BY created_at DESC;

SELECT id, quote_ref, user_id, total_amount, status, store_id, created_at
FROM public.quotations
ORDER BY created_at DESC;

SELECT id, placement_slot, store_id, product_id, starts_at, ends_at, is_active
FROM public.featured_promotions
ORDER BY created_at DESC;

SELECT id, customer_phone, customer_name, status, store_id, created_at
FROM public.whatsapp_conversations
ORDER BY created_at DESC;

SELECT id, conversation_id, wa_message_id, direction, delivery_status, created_at
FROM public.whatsapp_messages
ORDER BY created_at DESC;

SELECT id, event_id, event_type, processed, received_at
FROM public.whatsapp_webhook_events
ORDER BY received_at DESC;

SELECT id, name, slug, visible, scope, created_at
FROM public.categories
WHERE slug NOT IN ('tops', 'mens-tops', 'womens-tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization')
ORDER BY created_at DESC;

-- ============================================================================
-- 3. LEGACY VISIBILITY & UNASSIGNED CATALOGUE DIAGNOSTICS (READ-ONLY)
--    Identifies rows hidden from public storefront under active-store RLS.
-- ============================================================================
SELECT 'products' AS source_table, p.id, p.name AS label, p.store_id, p.is_active,
       COALESCE(p.publication_status, 'published') AS pub_status, s.status AS store_status,
       CASE
         WHEN p.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN p.is_active IS DISTINCT FROM true THEN 'HIDDEN: is_active is false/null'
         WHEN COALESCE(p.publication_status, 'published') <> 'published' THEN 'HIDDEN: publication_status=' || p.publication_status
         ELSE 'PUBLIC_VISIBLE'
       END AS storefront_visibility
FROM public.products p
LEFT JOIN public.stores s ON s.id = p.store_id
UNION ALL
SELECT 'wholesale_products', w.id, w.name, w.store_id, w.is_active,
       COALESCE(w.publication_status, 'published'), s.status,
       CASE
         WHEN w.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN w.is_active IS DISTINCT FROM true THEN 'HIDDEN: is_active is false/null'
         WHEN COALESCE(w.publication_status, 'published') <> 'published' THEN 'HIDDEN: publication_status=' || w.publication_status
         ELSE 'PUBLIC_VISIBLE'
       END
FROM public.wholesale_products w
LEFT JOIN public.stores s ON s.id = w.store_id
UNION ALL
SELECT 'customization_products', cp.id, cp.name, cp.store_id, cp.is_active,
       COALESCE(cp.publication_status, 'published'), s.status,
       CASE
         WHEN cp.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN cp.is_active IS DISTINCT FROM true THEN 'HIDDEN: is_active is false/null'
         WHEN COALESCE(cp.publication_status, 'published') <> 'published' THEN 'HIDDEN: publication_status=' || cp.publication_status
         ELSE 'PUBLIC_VISIBLE'
       END
FROM public.customization_products cp
LEFT JOIN public.stores s ON s.id = cp.store_id
UNION ALL
SELECT 'customization_pricing', cpr.id, cpr.min_quantity::text || '-' || COALESCE(cpr.max_quantity::text, 'inf') || ' @ ' || cpr.price_per_unit::text,
       cpr.store_id, cpr.is_active, 'n/a', s.status,
       CASE
         WHEN cpr.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN cpr.is_active IS DISTINCT FROM true THEN 'HIDDEN: is_active is false/null'
         ELSE 'PUBLIC_VISIBLE'
       END
FROM public.customization_pricing cpr
LEFT JOIN public.stores s ON s.id = cpr.store_id
UNION ALL
SELECT 'customization_posts', cpo.id, cpo.title, cpo.store_id, cpo.is_published,
       COALESCE(cpo.publication_status, 'published'), s.status,
       CASE
         WHEN cpo.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN cpo.is_published IS DISTINCT FROM true THEN 'HIDDEN: is_published is false/null'
         WHEN COALESCE(cpo.publication_status, 'published') <> 'published' THEN 'HIDDEN: publication_status=' || cpo.publication_status
         ELSE 'PUBLIC_VISIBLE'
       END
FROM public.customization_posts cpo
LEFT JOIN public.stores s ON s.id = cpo.store_id
UNION ALL
SELECT 'coupons', cpn.id, cpn.code, cpn.store_id, cpn.is_active,
       'n/a', s.status,
       CASE
         WHEN cpn.store_id IS NULL THEN 'HIDDEN: missing store_id'
         WHEN s.id IS NULL THEN 'HIDDEN: orphaned store_id'
         WHEN s.status <> 'active' THEN 'HIDDEN: inactive store (' || s.status || ')'
         WHEN cpn.is_active IS DISTINCT FROM true THEN 'HIDDEN: is_active is false/null'
         ELSE 'PUBLIC_VISIBLE'
       END
FROM public.coupons cpn
LEFT JOIN public.stores s ON s.id = cpn.store_id;

-- ============================================================================
-- 4. PROTECTED BASELINE FINGERPRINTS (STABLE CORE FIELDS; ZERO RAW HASH EXPOSURE)
-- ============================================================================
SELECT 'auth.users (core identity)'  AS table_name, count(*) AS row_count,
       COALESCE(md5(string_agg(jsonb_build_object(
         'id', t.id,
         'email', t.email,
         'has_password', (NULLIF(t.encrypted_password, '') IS NOT NULL),
         'pw_md5', CASE WHEN NULLIF(t.encrypted_password, '') IS NOT NULL THEN md5(t.encrypted_password) ELSE NULL END,
         'created_at', t.created_at
       )::text, ',' ORDER BY t.id)), 'EMPTY') AS row_digest
FROM auth.users t
UNION ALL
SELECT 'public.profiles',             count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.profiles t
UNION ALL
SELECT 'public.settings',             count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.settings t
UNION ALL
SELECT 'public.hero_banners',         count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.hero_banners t
UNION ALL
SELECT 'public.site_content',         count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.site_content t
UNION ALL
SELECT 'public.newsletter_subscribers', count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.newsletter_subscribers t
UNION ALL
SELECT 'public.contact_messages',     count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.contact_messages t
UNION ALL
SELECT 'public.sellers',              count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.sellers t
UNION ALL
SELECT 'public.stores',               count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.stores t
UNION ALL
SELECT 'public.marketplace_locations', count(*), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') FROM public.marketplace_locations t
UNION ALL
SELECT 'storage.objects',             count(*), COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'bucket_id', t.bucket_id, 'name', t.name)::text, ',' ORDER BY t.id)), 'EMPTY') FROM storage.objects t;

-- ============================================================================
-- 5. TRANSITIVE FOREIGN-KEY CASCADE & DELETE TRIGGER SAFETY AUDIT
-- ============================================================================
WITH RECURSIVE cascade_paths AS (
  SELECT
    c.confrelid::regclass::text AS origin_table,
    c.conrelid AS reached_oid,
    c.conrelid::regclass::text AS reached_table,
    c.conname::text AS path,
    1 AS depth
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.confdeltype = 'c'
    AND c.confrelid IN (
      'public.whatsapp_messages'::regclass,
      'public.whatsapp_conversations'::regclass,
      'public.whatsapp_webhook_events'::regclass,
      'public.featured_promotions'::regclass,
      'public.reviews'::regclass,
      'public.orders'::regclass,
      'public.quotations'::regclass,
      'public.customer_enquiries'::regclass,
      'public.coupons'::regclass,
      'public.wholesale_products'::regclass,
      'public.customization_posts'::regclass,
      'public.customization_pricing'::regclass,
      'public.customization_products'::regclass,
      'public.products'::regclass,
      'public.categories'::regclass
    )
  UNION ALL
  SELECT
    cp.origin_table,
    c.conrelid,
    c.conrelid::regclass::text,
    cp.path || ' -> ' || c.conname,
    cp.depth + 1
  FROM cascade_paths cp
  JOIN pg_constraint c ON c.confrelid = cp.reached_oid AND c.contype = 'f' AND c.confdeltype = 'c'
  WHERE cp.depth < 8
)
SELECT origin_table, reached_table, path, depth
FROM cascade_paths
ORDER BY origin_table, depth, reached_table;

SELECT
  tgrelid::regclass AS table_name,
  tgname AS trigger_name,
  tgenabled,
  pg_get_triggerdef(oid) AS trigger_definition
FROM pg_trigger
WHERE NOT tgisinternal
  AND (tgtype & 8) = 8
  AND tgrelid IN (
    'public.whatsapp_messages'::regclass,
    'public.whatsapp_conversations'::regclass,
    'public.whatsapp_webhook_events'::regclass,
    'public.featured_promotions'::regclass,
    'public.reviews'::regclass,
    'public.orders'::regclass,
    'public.quotations'::regclass,
    'public.customer_enquiries'::regclass,
    'public.coupons'::regclass,
    'public.wholesale_products'::regclass,
    'public.customization_posts'::regclass,
    'public.customization_pricing'::regclass,
    'public.customization_products'::regclass,
    'public.products'::regclass,
    'public.categories'::regclass
  )
ORDER BY table_name, trigger_name;
