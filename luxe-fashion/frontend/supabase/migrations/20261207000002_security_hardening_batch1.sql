-- ============================================================================
-- Migration: 20261207000002_security_hardening_batch1.sql
-- Purpose:   Batch 1 Security Remediation (Storage, Reviews, Coupons, Products)
-- Safety:    Transactional DDL/DCL only. Zero row mutations or deletions.
--            Preserves public product image URLs and all admin functionality.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. STORAGE BUCKET HARDENING (`storage.objects` for `media` bucket)
--    - Keeps `media` bucket public = true so existing product/banner/store
--      image URLs continue working over HTTP without authentication.
--    - Drops only the exact policies specifically affecting the `media` bucket
--      (preserving any unrelated storage policies on other buckets).
--    - Restricts bucket listing (SELECT), uploading (INSERT), updating (UPDATE),
--      and deleting (DELETE) on `media` to authorized administrators only.
-- ============================================================================
UPDATE storage.buckets
SET public = true
WHERE id = 'media';

DROP POLICY IF EXISTS "Admins full access media"            ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload media" ON storage.objects;
DROP POLICY IF EXISTS "Public can view media"                ON storage.objects;
DROP POLICY IF EXISTS "Media objects are public"             ON storage.objects;
DROP POLICY IF EXISTS "media_public_select"                  ON storage.objects;
DROP POLICY IF EXISTS "media_admin_list"                     ON storage.objects;
DROP POLICY IF EXISTS "media_admin_insert"                   ON storage.objects;
DROP POLICY IF EXISTS "media_admin_update"                   ON storage.objects;
DROP POLICY IF EXISTS "media_admin_delete"                   ON storage.objects;
DROP POLICY IF EXISTS "Admins can insert media"              ON storage.objects;
DROP POLICY IF EXISTS "Admins can update media"              ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete media"              ON storage.objects;
DROP POLICY IF EXISTS "Give public access to media"          ON storage.objects;

CREATE POLICY "media_admin_list"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'media' AND public.is_admin());

CREATE POLICY "media_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'media' AND public.is_admin());

CREATE POLICY "media_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'media' AND public.is_admin())
  WITH CHECK (bucket_id = 'media' AND public.is_admin());

CREATE POLICY "media_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'media' AND public.is_admin());


-- ============================================================================
-- 2. REVIEWS HARDENING (`public.reviews`)
--    - Prevents direct unverified/self-approved review INSERTs via Supabase REST.
--    - Forces default `is_approved = false` so moderation is admin-controlled.
--    - Serves approved reviews publicly via server API (`/api/reviews/product/[productId]`)
--      without exposing `user_id`; revokes `anon` table access completely.
--    - Legitimate verified buyers submit via `POST /api/reviews` (`service_role`).
-- ============================================================================
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ALTER COLUMN is_approved SET DEFAULT false;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reviews'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.reviews', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON public.reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

CREATE POLICY "Users can view own reviews"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins full access reviews"
  ON public.reviews
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ============================================================================
-- 3. COUPONS HARDENING (`public.coupons`)
--    - Prevents anonymous & customer direct table access (`used_by` UUIDs / codes).
--    - Customer validation runs strictly via `POST /api/coupons/validate`
--      (`service_role`).
--    - Admin coupon management runs through protected `/api/coupons` and
--      `/api/coupons/[id]` server APIs (`service_role` + `requireAdmin`).
-- ============================================================================
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'coupons'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.coupons', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON public.coupons FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.coupons TO service_role;

CREATE POLICY "Admins full access coupons"
  ON public.coupons
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ============================================================================
-- 4. PRODUCTS `cost_price` COLUMN PROTECTION (`public.products`)
--    - Explicitly revokes all table-level privileges AND any existing
--      column-level SELECT privilege on `cost_price` from PUBLIC, anon, and
--      authenticated so no table-level grant can override column restrictions.
--    - Grants SELECT ONLY on verified safe public columns (omitting `cost_price`).
--    - Preserves full `cost_price` access for `service_role` (used by secure
--      server-side admin APIs: `/api/admin/products`, `/api/products/[slug]`).
-- ============================================================================
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.products FROM PUBLIC, anon, authenticated;
REVOKE SELECT (cost_price) ON public.products FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  store_id,
  category_id,
  name,
  slug,
  description,
  short_description,
  price,
  sale_price,
  price_unit,
  category,
  collection,
  sub_category,
  stock,
  total_stock,
  stock_status,
  sku,
  brand,
  fabric,
  gsm,
  moq,
  is_customizable,
  customization_options,
  publication_status,
  is_new_arrival,
  is_on_sale,
  is_trending,
  is_bestseller,
  is_featured,
  is_sponsored,
  is_active,
  images,
  sizes,
  size_stock,
  colors,
  tags,
  model3d_url,
  video_url,
  rating,
  num_reviews,
  view_count,
  sold_count,
  material,
  care_instructions,
  fit,
  occasion,
  meta_title,
  meta_description,
  rank_score,
  created_at,
  updated_at
) ON public.products TO anon, authenticated;

GRANT ALL ON public.products TO service_role;

COMMIT;
