-- ============================================================================
-- ALONA LABEL — Intentional Legacy Catalogue Assignment Plan (All 6 Tables)
-- Target Project: nbwzzwpkusthdhogogqi
-- Safety:
--   * Stored outside supabase/migrations/ so it is NEVER auto-executed.
--   * Intentionally BLOCKED while v_assign_* arrays remain NULL.
--   * NEVER assigns products/items based on legacy brand defaults (brand/name).
--   * Explicitly separates test records vs confirmed records after review.
--   * Only updates rows where store_id IS NULL AND id = ANY(v_assign_*).
--   * Wraps execution in BEGIN; ... COMMIT; with strict existence & conflict checks.
-- ============================================================================

-- Step A (Read-Only): Review every existing unassigned row across all 6 tables:
/*
SELECT 'products' AS source_table, id, name AS label, slug, brand, category, price, is_active, publication_status, store_id, created_at
FROM public.products WHERE store_id IS NULL
UNION ALL
SELECT 'wholesale_products', id, name, NULL, brand, NULL, wholesale_price, is_active, publication_status, store_id, created_at
FROM public.wholesale_products WHERE store_id IS NULL
UNION ALL
SELECT 'customization_products', id, name, NULL, NULL, print_type, base_price, is_active, publication_status, store_id, created_at
FROM public.customization_products WHERE store_id IS NULL
UNION ALL
SELECT 'customization_pricing', id, min_quantity::text || ' - ' || COALESCE(max_quantity::text, '∞') || ' pcs', NULL, NULL, NULL, price_per_unit, is_active, 'n/a', store_id, created_at
FROM public.customization_pricing WHERE store_id IS NULL
UNION ALL
SELECT 'customization_posts', id, title, NULL, NULL, category, price, is_published, publication_status, store_id, created_at
FROM public.customization_posts WHERE store_id IS NULL
UNION ALL
SELECT 'coupons', id, code, NULL, NULL, discount_type, discount_value, is_active, 'n/a', store_id, created_at
FROM public.coupons WHERE store_id IS NULL
ORDER BY source_table, created_at DESC;
*/

-- Step B (Explicitly Reviewed Execution):
-- 1. Set v_target_store_code (e.g. 'STR-ALONA' for official store, or a verified active partner store_code).
-- 2. For EACH of the 6 arrays, explicitly populate either reviewed UUIDs to assign
--    OR '{}'::uuid[] (meaning zero rows to assign in that table).
--    Leave any variable NULL to keep execution BLOCKED.

BEGIN;

DO $$
DECLARE
  v_target_store_code        TEXT   := 'STR-ALONA';
  v_target_store_id          UUID;

  v_assign_products          UUID[] := NULL;
  v_assign_wholesale         UUID[] := NULL;
  v_assign_cust_products     UUID[] := NULL;
  v_assign_cust_pricing      UUID[] := NULL;
  v_assign_cust_posts        UUID[] := NULL;
  v_assign_coupons           UUID[] := NULL;

  v_count_products           INTEGER := 0;
  v_count_wholesale          INTEGER := 0;
  v_count_cust_products      INTEGER := 0;
  v_count_cust_pricing       INTEGER := 0;
  v_count_cust_posts         INTEGER := 0;
  v_count_coupons            INTEGER := 0;
BEGIN
  IF v_assign_products IS NULL
     OR v_assign_wholesale IS NULL
     OR v_assign_cust_products IS NULL
     OR v_assign_cust_pricing IS NULL
     OR v_assign_cust_posts IS NULL
     OR v_assign_coupons IS NULL THEN
    RAISE EXCEPTION 'ABORT: Explicitly set all 6 v_assign_* arrays (use {}::uuid[] for none) after reviewing Step A before executing.';
  END IF;

  IF COALESCE(array_length(v_assign_products, 1), 0)
   + COALESCE(array_length(v_assign_wholesale, 1), 0)
   + COALESCE(array_length(v_assign_cust_products, 1), 0)
   + COALESCE(array_length(v_assign_cust_pricing, 1), 0)
   + COALESCE(array_length(v_assign_cust_posts, 1), 0)
   + COALESCE(array_length(v_assign_coupons, 1), 0) = 0 THEN
    RAISE EXCEPTION 'ABORT: All 6 v_assign_* arrays are empty — nothing reviewed to assign.';
  END IF;

  SELECT id INTO v_target_store_id
  FROM public.stores
  WHERE store_code = v_target_store_code
    AND status = 'active'
  LIMIT 1;

  IF v_target_store_id IS NULL THEN
    RAISE EXCEPTION 'ABORT: Active store % not found. Execute pending schema migrations first.', v_target_store_code;
  END IF;

  -- Verify every reviewed UUID exists and currently has store_id IS NULL (never overwrite existing assignment)
  IF EXISTS (SELECT 1 FROM unnest(v_assign_products) r(id) LEFT JOIN public.products t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_products contains missing UUID(s) or rows already assigned to a store.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_assign_wholesale) r(id) LEFT JOIN public.wholesale_products t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_wholesale contains missing UUID(s) or rows already assigned to a store.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_assign_cust_products) r(id) LEFT JOIN public.customization_products t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_cust_products contains missing UUID(s) or rows already assigned to a store.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_assign_cust_pricing) r(id) LEFT JOIN public.customization_pricing t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_cust_pricing contains missing UUID(s) or rows already assigned to a store.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_assign_cust_posts) r(id) LEFT JOIN public.customization_posts t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_cust_posts contains missing UUID(s) or rows already assigned to a store.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_assign_coupons) r(id) LEFT JOIN public.coupons t ON t.id = r.id WHERE t.id IS NULL OR t.store_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ABORT: v_assign_coupons contains missing UUID(s) or rows already assigned to a store.';
  END IF;

  UPDATE public.products               SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_products);
  GET DIAGNOSTICS v_count_products = ROW_COUNT;
  UPDATE public.wholesale_products     SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_wholesale);
  GET DIAGNOSTICS v_count_wholesale = ROW_COUNT;
  UPDATE public.customization_products SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_cust_products);
  GET DIAGNOSTICS v_count_cust_products = ROW_COUNT;
  UPDATE public.customization_pricing  SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_cust_pricing);
  GET DIAGNOSTICS v_count_cust_pricing = ROW_COUNT;
  UPDATE public.customization_posts    SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_cust_posts);
  GET DIAGNOSTICS v_count_cust_posts = ROW_COUNT;
  UPDATE public.coupons                SET store_id = v_target_store_id, updated_at = timezone('utc'::text, now()) WHERE store_id IS NULL AND id = ANY(v_assign_coupons);
  GET DIAGNOSTICS v_count_coupons = ROW_COUNT;

  RAISE NOTICE 'Assigned to % (%): products=%, wholesale=%, cust_products=%, cust_pricing=%, cust_posts=%, coupons=%',
    v_target_store_code, v_target_store_id,
    v_count_products, v_count_wholesale, v_count_cust_products, v_count_cust_pricing, v_count_cust_posts, v_count_coupons;
END $$;

COMMIT;
