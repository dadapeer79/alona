-- ============================================================================
-- Migration: 20261206000003_test_catalogue_cleanup.sql
-- Purpose:   Precision Removal of Explicitly Reviewed Test Catalogue Rows
-- Execution: Run ONLY AFTER:
--              1. 20261206000002_multistore_phase1_foundation.sql has succeeded.
--              2. PRE_CLEANUP_INSPECTION_REPORT.sql has been executed & reviewed.
--              3. Database backups/snapshots are confirmed.
--              4. Operator classifies EVERY row across all 15 targets into:
--                   - v_delete_ids_<tbl>   (rows explicitly approved for removal)
--                   - v_keep_ids_<tbl>     (genuine rows explicitly preserved)
--                   - v_table_digest_<tbl> (pre-cleanup full-table MD5 digest)
--                   - v_keep_digest_<tbl>  (expected remaining MD5 digest after deletion)
--                 Empty delete/keep sets must be set explicitly to '{}'::uuid[] & 'EMPTY'.
--
-- Safety Guarantees:
--   - Blocks automatically if ANY of the 60 approval variables remains NULL.
--   - Acquires SHARE ROW EXCLUSIVE locks across all 15 tables before validation,
--     blocking concurrent writes between baseline verification and DELETE.
--   - Requires disjoint (delete_ids, keep_ids) that partition 100% of current
--     rows AND match exact deterministic MD5 digests (never counts alone).
--   - Deletes ONLY WHERE id = ANY(v_delete_ids_<tbl>) — genuine kept rows remain untouched.
--   - Inspects transitive ON DELETE CASCADE paths and DELETE triggers across all
--     15 targets plus any cascade-reached tables.
--   - Verifies remaining kept rows' IDs + MD5 digests AND protected table digests
--     (without raw password hash exposure) before committing.
--
-- DO NOT EXECUTE WITHOUT EXPLICIT APPROVAL.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  -- ==========================================================================
  -- MANDATORY 15-TARGET APPROVAL LOCK (Populated from PRE_CLEANUP_INSPECTION_REPORT.sql)
  -- Leaving ANY variable NULL intentionally keeps this migration BLOCKED.
  -- ==========================================================================
  v_delete_ids_whatsapp_messages          UUID[] := NULL;
  v_keep_ids_whatsapp_messages            UUID[] := NULL;
  v_table_digest_whatsapp_messages        TEXT   := NULL;
  v_keep_digest_whatsapp_messages         TEXT   := NULL;

  v_delete_ids_whatsapp_conversations     UUID[] := NULL;
  v_keep_ids_whatsapp_conversations       UUID[] := NULL;
  v_table_digest_whatsapp_conversations   TEXT   := NULL;
  v_keep_digest_whatsapp_conversations    TEXT   := NULL;

  v_delete_ids_whatsapp_webhook_events    UUID[] := NULL;
  v_keep_ids_whatsapp_webhook_events      UUID[] := NULL;
  v_table_digest_whatsapp_webhook_events  TEXT   := NULL;
  v_keep_digest_whatsapp_webhook_events   TEXT   := NULL;

  v_delete_ids_featured_promotions        UUID[] := NULL;
  v_keep_ids_featured_promotions          UUID[] := NULL;
  v_table_digest_featured_promotions      TEXT   := NULL;
  v_keep_digest_featured_promotions       TEXT   := NULL;

  v_delete_ids_reviews                    UUID[] := NULL;
  v_keep_ids_reviews                      UUID[] := NULL;
  v_table_digest_reviews                  TEXT   := NULL;
  v_keep_digest_reviews                   TEXT   := NULL;

  v_delete_ids_orders                     UUID[] := NULL;
  v_keep_ids_orders                       UUID[] := NULL;
  v_table_digest_orders                   TEXT   := NULL;
  v_keep_digest_orders                    TEXT   := NULL;

  v_delete_ids_quotations                 UUID[] := NULL;
  v_keep_ids_quotations                   UUID[] := NULL;
  v_table_digest_quotations               TEXT   := NULL;
  v_keep_digest_quotations                TEXT   := NULL;

  v_delete_ids_customer_enquiries         UUID[] := NULL;
  v_keep_ids_customer_enquiries           UUID[] := NULL;
  v_table_digest_customer_enquiries       TEXT   := NULL;
  v_keep_digest_customer_enquiries        TEXT   := NULL;

  v_delete_ids_coupons                    UUID[] := NULL;
  v_keep_ids_coupons                      UUID[] := NULL;
  v_table_digest_coupons                  TEXT   := NULL;
  v_keep_digest_coupons                   TEXT   := NULL;

  v_delete_ids_wholesale_products         UUID[] := NULL;
  v_keep_ids_wholesale_products           UUID[] := NULL;
  v_table_digest_wholesale_products       TEXT   := NULL;
  v_keep_digest_wholesale_products        TEXT   := NULL;

  v_delete_ids_customization_posts        UUID[] := NULL;
  v_keep_ids_customization_posts          UUID[] := NULL;
  v_table_digest_customization_posts      TEXT   := NULL;
  v_keep_digest_customization_posts       TEXT   := NULL;

  v_delete_ids_customization_pricing      UUID[] := NULL;
  v_keep_ids_customization_pricing        UUID[] := NULL;
  v_table_digest_customization_pricing    TEXT   := NULL;
  v_keep_digest_customization_pricing     TEXT   := NULL;

  v_delete_ids_customization_products     UUID[] := NULL;
  v_keep_ids_customization_products       UUID[] := NULL;
  v_table_digest_customization_products   TEXT   := NULL;
  v_keep_digest_customization_products    TEXT   := NULL;

  v_delete_ids_products                   UUID[] := NULL;
  v_keep_ids_products                     UUID[] := NULL;
  v_table_digest_products                 TEXT   := NULL;
  v_keep_digest_products                  TEXT   := NULL;

  v_delete_ids_non_official_categories    UUID[] := NULL;
  v_keep_ids_non_official_categories      UUID[] := NULL;
  v_table_digest_non_official_categories  TEXT   := NULL;
  v_keep_digest_non_official_categories   TEXT   := NULL;

  -- Snapshots
  v_actual_ids      UUID[];
  v_actual_digest   TEXT;
  v_combined_ids    UUID[];
  v_leftover_count  INTEGER;
  v_official_cats   INTEGER;
  v_admins_before   INTEGER;
  v_cascade_risk    INTEGER;
  v_trigger_risk    INTEGER;
  v_alona_ok        BOOLEAN;

  -- Protected digests (within post-Phase-1 schema)
  v_auth_before       TEXT; v_auth_after       TEXT;
  v_profiles_before   TEXT; v_profiles_after   TEXT;
  v_settings_before   TEXT; v_settings_after   TEXT;
  v_banners_before    TEXT; v_banners_after    TEXT;
  v_content_before    TEXT; v_content_after    TEXT;
  v_newsletter_before TEXT; v_newsletter_after TEXT;
  v_contact_before    TEXT; v_contact_after    TEXT;
  v_storage_before    TEXT; v_storage_after    TEXT;
  v_stores_before     TEXT; v_stores_after     TEXT;
  v_sellers_before    TEXT; v_sellers_after    TEXT;
  v_locations_before  TEXT; v_locations_after  TEXT;
BEGIN
  -- 1. Verify prerequisite Phase 1 schema & official store exist
  SELECT EXISTS (
    SELECT 1 FROM public.stores WHERE store_code = 'STR-ALONA' AND status = 'active'
  ) INTO v_alona_ok;

  IF NOT v_alona_ok THEN
    RAISE EXCEPTION 'ABORT: Official ALONA LABEL store (STR-ALONA) missing. Run 20261206000002 first.';
  END IF;

  -- 2. Fail closed unless EVERY delete/keep/digest lock across all 15 targets is populated
  IF v_delete_ids_whatsapp_messages IS NULL OR v_keep_ids_whatsapp_messages IS NULL OR v_table_digest_whatsapp_messages IS NULL OR v_keep_digest_whatsapp_messages IS NULL
     OR v_delete_ids_whatsapp_conversations IS NULL OR v_keep_ids_whatsapp_conversations IS NULL OR v_table_digest_whatsapp_conversations IS NULL OR v_keep_digest_whatsapp_conversations IS NULL
     OR v_delete_ids_whatsapp_webhook_events IS NULL OR v_keep_ids_whatsapp_webhook_events IS NULL OR v_table_digest_whatsapp_webhook_events IS NULL OR v_keep_digest_whatsapp_webhook_events IS NULL
     OR v_delete_ids_featured_promotions IS NULL OR v_keep_ids_featured_promotions IS NULL OR v_table_digest_featured_promotions IS NULL OR v_keep_digest_featured_promotions IS NULL
     OR v_delete_ids_reviews IS NULL OR v_keep_ids_reviews IS NULL OR v_table_digest_reviews IS NULL OR v_keep_digest_reviews IS NULL
     OR v_delete_ids_orders IS NULL OR v_keep_ids_orders IS NULL OR v_table_digest_orders IS NULL OR v_keep_digest_orders IS NULL
     OR v_delete_ids_quotations IS NULL OR v_keep_ids_quotations IS NULL OR v_table_digest_quotations IS NULL OR v_keep_digest_quotations IS NULL
     OR v_delete_ids_customer_enquiries IS NULL OR v_keep_ids_customer_enquiries IS NULL OR v_table_digest_customer_enquiries IS NULL OR v_keep_digest_customer_enquiries IS NULL
     OR v_delete_ids_coupons IS NULL OR v_keep_ids_coupons IS NULL OR v_table_digest_coupons IS NULL OR v_keep_digest_coupons IS NULL
     OR v_delete_ids_wholesale_products IS NULL OR v_keep_ids_wholesale_products IS NULL OR v_table_digest_wholesale_products IS NULL OR v_keep_digest_wholesale_products IS NULL
     OR v_delete_ids_customization_posts IS NULL OR v_keep_ids_customization_posts IS NULL OR v_table_digest_customization_posts IS NULL OR v_keep_digest_customization_posts IS NULL
     OR v_delete_ids_customization_pricing IS NULL OR v_keep_ids_customization_pricing IS NULL OR v_table_digest_customization_pricing IS NULL OR v_keep_digest_customization_pricing IS NULL
     OR v_delete_ids_customization_products IS NULL OR v_keep_ids_customization_products IS NULL OR v_table_digest_customization_products IS NULL OR v_keep_digest_customization_products IS NULL
     OR v_delete_ids_products IS NULL OR v_keep_ids_products IS NULL OR v_table_digest_products IS NULL OR v_keep_digest_products IS NULL
     OR v_delete_ids_non_official_categories IS NULL OR v_keep_ids_non_official_categories IS NULL OR v_table_digest_non_official_categories IS NULL OR v_keep_digest_non_official_categories IS NULL THEN
    RAISE EXCEPTION 'BLOCKED: Populate ALL 15 targets (delete_ids, keep_ids, table_digest, keep_digest) from PRE_CLEANUP_INSPECTION_REPORT.sql before running cleanup.';
  END IF;

  -- 3. Lock all 15 cleanup targets against concurrent mutations
  LOCK TABLE public.whatsapp_messages,
             public.whatsapp_conversations,
             public.whatsapp_webhook_events,
             public.featured_promotions,
             public.reviews,
             public.orders,
             public.quotations,
             public.customer_enquiries,
             public.coupons,
             public.wholesale_products,
             public.customization_posts,
             public.customization_pricing,
             public.customization_products,
             public.products,
             public.categories
    IN SHARE ROW EXCLUSIVE MODE;

  -- 4. Inspect transitive ON DELETE CASCADE paths & DELETE triggers across targets + reached children
  WITH RECURSIVE target_oids(rel_oid) AS (
    VALUES
      ('public.whatsapp_messages'::regclass),
      ('public.whatsapp_conversations'::regclass),
      ('public.whatsapp_webhook_events'::regclass),
      ('public.featured_promotions'::regclass),
      ('public.reviews'::regclass),
      ('public.orders'::regclass),
      ('public.quotations'::regclass),
      ('public.customer_enquiries'::regclass),
      ('public.coupons'::regclass),
      ('public.wholesale_products'::regclass),
      ('public.customization_posts'::regclass),
      ('public.customization_pricing'::regclass),
      ('public.customization_products'::regclass),
      ('public.products'::regclass),
      ('public.categories'::regclass)
  ),
  cascade_paths AS (
    SELECT c.conrelid AS reached_oid, 1 AS depth
    FROM pg_constraint c
    JOIN target_oids t ON t.rel_oid = c.confrelid
    WHERE c.contype = 'f' AND c.confdeltype = 'c'
    UNION ALL
    SELECT c.conrelid, cp.depth + 1
    FROM cascade_paths cp
    JOIN pg_constraint c ON c.confrelid = cp.reached_oid AND c.contype = 'f' AND c.confdeltype = 'c'
    WHERE cp.depth < 8
  )
  SELECT count(*) INTO v_cascade_risk
  FROM cascade_paths cp
  JOIN pg_class cl ON cl.oid = cp.reached_oid
  JOIN pg_namespace ns ON ns.oid = cl.relnamespace
  WHERE (ns.nspname = 'auth' AND cl.relname = 'users')
     OR (ns.nspname = 'storage' AND cl.relname = 'objects')
     OR (ns.nspname = 'public' AND cl.relname IN (
          'profiles', 'settings', 'hero_banners', 'site_content',
          'newsletter_subscribers', 'contact_messages', 'stores', 'sellers',
          'marketplace_locations', 'seller_applications', 'seller_payments', 'admin_audit_logs'
        ));

  IF v_cascade_risk > 0 THEN
    RAISE EXCEPTION 'ABORT: Transitive ON DELETE CASCADE path reaches protected table(s) (% path(s))!', v_cascade_risk;
  END IF;

  WITH RECURSIVE target_oids(rel_oid) AS (
    VALUES
      ('public.whatsapp_messages'::regclass),
      ('public.whatsapp_conversations'::regclass),
      ('public.whatsapp_webhook_events'::regclass),
      ('public.featured_promotions'::regclass),
      ('public.reviews'::regclass),
      ('public.orders'::regclass),
      ('public.quotations'::regclass),
      ('public.customer_enquiries'::regclass),
      ('public.coupons'::regclass),
      ('public.wholesale_products'::regclass),
      ('public.customization_posts'::regclass),
      ('public.customization_pricing'::regclass),
      ('public.customization_products'::regclass),
      ('public.products'::regclass),
      ('public.categories'::regclass)
  ),
  all_delete_affected AS (
    SELECT rel_oid AS oid, 0 AS depth FROM target_oids
    UNION ALL
    SELECT c.conrelid, a.depth + 1
    FROM all_delete_affected a
    JOIN pg_constraint c ON c.confrelid = a.oid AND c.contype = 'f' AND c.confdeltype = 'c'
    WHERE a.depth < 8
  )
  SELECT count(*) INTO v_trigger_risk
  FROM pg_trigger tr
  WHERE NOT tr.tgisinternal
    AND (tr.tgtype & 8) = 8
    AND tr.tgrelid IN (SELECT oid FROM all_delete_affected);

  IF v_trigger_risk > 0 THEN
    RAISE EXCEPTION 'ABORT: Unexpected DELETE trigger(s) found on cleanup targets or cascade children (% trigger(s)).', v_trigger_risk;
  END IF;

  -- 5. Verify disjoint (delete_ids, keep_ids) and exact pre-delete table ID + MD5 digest across all 15 targets
  IF v_delete_ids_whatsapp_messages && v_keep_ids_whatsapp_messages THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on whatsapp_messages'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_whatsapp_messages || v_keep_ids_whatsapp_messages) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_messages t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_whatsapp_messages THEN
    RAISE EXCEPTION 'ABORT: whatsapp_messages changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_whatsapp_conversations && v_keep_ids_whatsapp_conversations THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on whatsapp_conversations'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_whatsapp_conversations || v_keep_ids_whatsapp_conversations) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_conversations t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_whatsapp_conversations THEN
    RAISE EXCEPTION 'ABORT: whatsapp_conversations changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_whatsapp_webhook_events && v_keep_ids_whatsapp_webhook_events THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on whatsapp_webhook_events'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_whatsapp_webhook_events || v_keep_ids_whatsapp_webhook_events) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_webhook_events t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_whatsapp_webhook_events THEN
    RAISE EXCEPTION 'ABORT: whatsapp_webhook_events changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_featured_promotions && v_keep_ids_featured_promotions THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on featured_promotions'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_featured_promotions || v_keep_ids_featured_promotions) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.featured_promotions t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_featured_promotions THEN
    RAISE EXCEPTION 'ABORT: featured_promotions changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_reviews && v_keep_ids_reviews THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on reviews'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_reviews || v_keep_ids_reviews) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.reviews t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_reviews THEN
    RAISE EXCEPTION 'ABORT: reviews changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_orders && v_keep_ids_orders THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on orders'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_orders || v_keep_ids_orders) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.orders t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_orders THEN
    RAISE EXCEPTION 'ABORT: orders changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_quotations && v_keep_ids_quotations THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on quotations'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_quotations || v_keep_ids_quotations) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.quotations t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_quotations THEN
    RAISE EXCEPTION 'ABORT: quotations changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_customer_enquiries && v_keep_ids_customer_enquiries THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on customer_enquiries'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_customer_enquiries || v_keep_ids_customer_enquiries) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customer_enquiries t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_customer_enquiries THEN
    RAISE EXCEPTION 'ABORT: customer_enquiries changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_coupons && v_keep_ids_coupons THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on coupons'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_coupons || v_keep_ids_coupons) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.coupons t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_coupons THEN
    RAISE EXCEPTION 'ABORT: coupons changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_wholesale_products && v_keep_ids_wholesale_products THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on wholesale_products'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_wholesale_products || v_keep_ids_wholesale_products) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.wholesale_products t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_wholesale_products THEN
    RAISE EXCEPTION 'ABORT: wholesale_products changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_customization_posts && v_keep_ids_customization_posts THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on customization_posts'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_customization_posts || v_keep_ids_customization_posts) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_posts t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_customization_posts THEN
    RAISE EXCEPTION 'ABORT: customization_posts changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_customization_pricing && v_keep_ids_customization_pricing THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on customization_pricing'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_customization_pricing || v_keep_ids_customization_pricing) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_pricing t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_customization_pricing THEN
    RAISE EXCEPTION 'ABORT: customization_pricing changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_customization_products && v_keep_ids_customization_products THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on customization_products'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_customization_products || v_keep_ids_customization_products) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_products t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_customization_products THEN
    RAISE EXCEPTION 'ABORT: customization_products changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_products && v_keep_ids_products THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on products'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_products || v_keep_ids_products) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.products t;
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_products THEN
    RAISE EXCEPTION 'ABORT: products changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  IF v_delete_ids_non_official_categories && v_keep_ids_non_official_categories THEN RAISE EXCEPTION 'ABORT: Overlapping delete/keep IDs on categories'; END IF;
  SELECT COALESCE(array_agg(x ORDER BY x), '{}'::uuid[]) INTO v_combined_ids FROM unnest(v_delete_ids_non_official_categories || v_keep_ids_non_official_categories) x;
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
    INTO v_actual_ids, v_actual_digest
    FROM public.categories t
   WHERE t.slug NOT IN ('tops', 'mens-tops', 'womens-tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization');
  IF v_actual_ids IS DISTINCT FROM v_combined_ids OR v_actual_digest IS DISTINCT FROM v_table_digest_non_official_categories THEN
    RAISE EXCEPTION 'ABORT: non-official categories changed vs reviewed baseline (ids=%, digest=%)', v_actual_ids, v_actual_digest;
  END IF;

  -- 6. Capture protected pre-delete fingerprints (non-exposing auth hash + full post-Phase-1 public rows)
  SELECT count(*) INTO v_admins_before FROM public.profiles WHERE role = 'admin' AND COALESCE(is_active, true) = true;
  IF v_admins_before < 1 THEN
    RAISE EXCEPTION 'ABORT: Zero active admin accounts detected in public.profiles.';
  END IF;

  SELECT COALESCE(md5(string_agg(jsonb_build_object(
    'id', t.id, 'email', t.email,
    'has_pw', (NULLIF(t.encrypted_password, '') IS NOT NULL),
    'pw_md5', CASE WHEN NULLIF(t.encrypted_password, '') IS NOT NULL THEN md5(t.encrypted_password) ELSE NULL END,
    'created_at', t.created_at
  )::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_auth_before FROM auth.users t;

  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_profiles_before   FROM public.profiles t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_settings_before   FROM public.settings t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_banners_before    FROM public.hero_banners t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_content_before    FROM public.site_content t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_newsletter_before FROM public.newsletter_subscribers t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_contact_before    FROM public.contact_messages t;
  SELECT COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'bucket_id', t.bucket_id, 'name', t.name)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_storage_before FROM storage.objects t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_stores_before     FROM public.stores t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_sellers_before    FROM public.sellers t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_locations_before  FROM public.marketplace_locations t;

  -- 7. Delete ONLY explicitly approved UUIDs in topological child-to-parent order
  IF cardinality(v_delete_ids_whatsapp_messages)         > 0 THEN DELETE FROM public.whatsapp_messages         WHERE id = ANY(v_delete_ids_whatsapp_messages); END IF;
  IF cardinality(v_delete_ids_whatsapp_conversations)    > 0 THEN DELETE FROM public.whatsapp_conversations    WHERE id = ANY(v_delete_ids_whatsapp_conversations); END IF;
  IF cardinality(v_delete_ids_whatsapp_webhook_events)   > 0 THEN DELETE FROM public.whatsapp_webhook_events   WHERE id = ANY(v_delete_ids_whatsapp_webhook_events); END IF;
  IF cardinality(v_delete_ids_featured_promotions)       > 0 THEN DELETE FROM public.featured_promotions       WHERE id = ANY(v_delete_ids_featured_promotions); END IF;
  IF cardinality(v_delete_ids_reviews)                   > 0 THEN DELETE FROM public.reviews                   WHERE id = ANY(v_delete_ids_reviews); END IF;
  IF cardinality(v_delete_ids_orders)                    > 0 THEN DELETE FROM public.orders                    WHERE id = ANY(v_delete_ids_orders); END IF;
  IF cardinality(v_delete_ids_quotations)                > 0 THEN DELETE FROM public.quotations                WHERE id = ANY(v_delete_ids_quotations); END IF;
  IF cardinality(v_delete_ids_customer_enquiries)        > 0 THEN DELETE FROM public.customer_enquiries        WHERE id = ANY(v_delete_ids_customer_enquiries); END IF;
  IF cardinality(v_delete_ids_coupons)                   > 0 THEN DELETE FROM public.coupons                   WHERE id = ANY(v_delete_ids_coupons); END IF;
  IF cardinality(v_delete_ids_wholesale_products)        > 0 THEN DELETE FROM public.wholesale_products        WHERE id = ANY(v_delete_ids_wholesale_products); END IF;
  IF cardinality(v_delete_ids_customization_posts)       > 0 THEN DELETE FROM public.customization_posts       WHERE id = ANY(v_delete_ids_customization_posts); END IF;
  IF cardinality(v_delete_ids_customization_pricing)     > 0 THEN DELETE FROM public.customization_pricing     WHERE id = ANY(v_delete_ids_customization_pricing); END IF;
  IF cardinality(v_delete_ids_customization_products)    > 0 THEN DELETE FROM public.customization_products    WHERE id = ANY(v_delete_ids_customization_products); END IF;
  IF cardinality(v_delete_ids_products)                  > 0 THEN DELETE FROM public.products                  WHERE id = ANY(v_delete_ids_products); END IF;
  IF cardinality(v_delete_ids_non_official_categories)   > 0 THEN
    DELETE FROM public.categories
     WHERE id = ANY(v_delete_ids_non_official_categories)
       AND slug NOT IN ('tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization');
  END IF;

  -- 8. Verify post-delete state: deleted IDs gone, ALL kept genuine rows 100% intact (ID + MD5 digest)
  SELECT
    (SELECT count(*) FROM public.whatsapp_messages         WHERE id = ANY(v_delete_ids_whatsapp_messages)) +
    (SELECT count(*) FROM public.whatsapp_conversations    WHERE id = ANY(v_delete_ids_whatsapp_conversations)) +
    (SELECT count(*) FROM public.whatsapp_webhook_events   WHERE id = ANY(v_delete_ids_whatsapp_webhook_events)) +
    (SELECT count(*) FROM public.featured_promotions       WHERE id = ANY(v_delete_ids_featured_promotions)) +
    (SELECT count(*) FROM public.reviews                   WHERE id = ANY(v_delete_ids_reviews)) +
    (SELECT count(*) FROM public.orders                    WHERE id = ANY(v_delete_ids_orders)) +
    (SELECT count(*) FROM public.quotations                WHERE id = ANY(v_delete_ids_quotations)) +
    (SELECT count(*) FROM public.customer_enquiries        WHERE id = ANY(v_delete_ids_customer_enquiries)) +
    (SELECT count(*) FROM public.coupons                   WHERE id = ANY(v_delete_ids_coupons)) +
    (SELECT count(*) FROM public.wholesale_products        WHERE id = ANY(v_delete_ids_wholesale_products)) +
    (SELECT count(*) FROM public.customization_posts       WHERE id = ANY(v_delete_ids_customization_posts)) +
    (SELECT count(*) FROM public.customization_pricing     WHERE id = ANY(v_delete_ids_customization_pricing)) +
    (SELECT count(*) FROM public.customization_products    WHERE id = ANY(v_delete_ids_customization_products)) +
    (SELECT count(*) FROM public.products                  WHERE id = ANY(v_delete_ids_products)) +
    (SELECT count(*) FROM public.categories                WHERE id = ANY(v_delete_ids_non_official_categories))
    INTO v_leftover_count;

  IF v_leftover_count <> 0 THEN
    RAISE EXCEPTION 'SAFETY ABORT: % approved deletion row(s) remained after DELETE!', v_leftover_count;
  END IF;

  -- Assert every table's kept rows (genuine records) still match exact keep_ids & keep_digest
  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_messages t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_whatsapp_messages OR v_actual_digest IS DISTINCT FROM v_keep_digest_whatsapp_messages THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on whatsapp_messages!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_conversations t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_whatsapp_conversations OR v_actual_digest IS DISTINCT FROM v_keep_digest_whatsapp_conversations THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on whatsapp_conversations!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.whatsapp_webhook_events t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_whatsapp_webhook_events OR v_actual_digest IS DISTINCT FROM v_keep_digest_whatsapp_webhook_events THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on whatsapp_webhook_events!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.featured_promotions t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_featured_promotions OR v_actual_digest IS DISTINCT FROM v_keep_digest_featured_promotions THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on featured_promotions!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.reviews t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_reviews OR v_actual_digest IS DISTINCT FROM v_keep_digest_reviews THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on reviews (possible unintended cascade)!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.orders t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_orders OR v_actual_digest IS DISTINCT FROM v_keep_digest_orders THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on orders!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.quotations t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_quotations OR v_actual_digest IS DISTINCT FROM v_keep_digest_quotations THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on quotations!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customer_enquiries t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_customer_enquiries OR v_actual_digest IS DISTINCT FROM v_keep_digest_customer_enquiries THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on customer_enquiries!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.coupons t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_coupons OR v_actual_digest IS DISTINCT FROM v_keep_digest_coupons THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on coupons!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.wholesale_products t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_wholesale_products OR v_actual_digest IS DISTINCT FROM v_keep_digest_wholesale_products THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on wholesale_products!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_posts t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_customization_posts OR v_actual_digest IS DISTINCT FROM v_keep_digest_customization_posts THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on customization_posts!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_pricing t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_customization_pricing OR v_actual_digest IS DISTINCT FROM v_keep_digest_customization_pricing THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on customization_pricing!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.customization_products t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_customization_products OR v_actual_digest IS DISTINCT FROM v_keep_digest_customization_products THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on customization_products!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_actual_ids, v_actual_digest FROM public.products t;
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_products OR v_actual_digest IS DISTINCT FROM v_keep_digest_products THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on products!'; END IF;

  SELECT COALESCE(array_agg(t.id ORDER BY t.id), '{}'::uuid[]), COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY')
    INTO v_actual_ids, v_actual_digest
    FROM public.categories t
   WHERE t.slug NOT IN ('tops', 'mens-tops', 'womens-tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization');
  IF v_actual_ids IS DISTINCT FROM v_keep_ids_non_official_categories OR v_actual_digest IS DISTINCT FROM v_keep_digest_non_official_categories THEN RAISE EXCEPTION 'SAFETY ABORT: Kept rows mismatch on non-official categories!'; END IF;

  SELECT count(*) INTO v_official_cats
  FROM public.categories
  WHERE slug IN ('tops', 'mens-tops', 'womens-tops', 'bottoms', 'outerwear', 'accessories', 'sale', 'wholesale', 'customization');
  IF v_official_cats <> 9 THEN
    RAISE EXCEPTION 'SAFETY ABORT: Expected 9 official seeded categories intact, found %!', v_official_cats;
  END IF;

  -- Verify 100% protected baseline preservation
  SELECT COALESCE(md5(string_agg(jsonb_build_object(
    'id', t.id, 'email', t.email,
    'has_pw', (NULLIF(t.encrypted_password, '') IS NOT NULL),
    'pw_md5', CASE WHEN NULLIF(t.encrypted_password, '') IS NOT NULL THEN md5(t.encrypted_password) ELSE NULL END,
    'created_at', t.created_at
  )::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_auth_after FROM auth.users t;

  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_profiles_after   FROM public.profiles t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_settings_after   FROM public.settings t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_banners_after    FROM public.hero_banners t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_content_after    FROM public.site_content t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_newsletter_after FROM public.newsletter_subscribers t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_contact_after    FROM public.contact_messages t;
  SELECT COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'bucket_id', t.bucket_id, 'name', t.name)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_storage_after FROM storage.objects t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_stores_after     FROM public.stores t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_sellers_after    FROM public.sellers t;
  SELECT COALESCE(md5(string_agg(to_jsonb(t)::text, ',' ORDER BY t.id)), 'EMPTY') INTO v_locations_after  FROM public.marketplace_locations t;

  IF v_auth_after <> v_auth_before THEN RAISE EXCEPTION 'SAFETY ABORT: auth.users changed during cleanup!'; END IF;
  IF v_profiles_after <> v_profiles_before THEN RAISE EXCEPTION 'SAFETY ABORT: public.profiles changed during cleanup!'; END IF;
  IF v_settings_after <> v_settings_before THEN RAISE EXCEPTION 'SAFETY ABORT: public.settings changed during cleanup!'; END IF;
  IF v_banners_after <> v_banners_before
     OR v_content_after <> v_content_before
     OR v_newsletter_after <> v_newsletter_before
     OR v_contact_after <> v_contact_before
     OR v_storage_after <> v_storage_before THEN
    RAISE EXCEPTION 'SAFETY ABORT: Preserved CMS/banner/newsletter/contact/storage changed!';
  END IF;
  IF v_stores_after <> v_stores_before
     OR v_sellers_after <> v_sellers_before
     OR v_locations_after <> v_locations_before THEN
    RAISE EXCEPTION 'SAFETY ABORT: Official stores/sellers/locations changed during cleanup!';
  END IF;
END $$;

COMMIT;
