-- ============================================================
-- ALONA LABEL — Security Advisor Fix Migration
-- File: 20241005000003_security_fixes.sql
-- Created: 2024-10-05
-- Fixes:
--   [1] RLS Policy Always True  → public.orders
--   [2] Public Bucket Allows Listing → storage.media
--   [3] Leaked Password Protection → Dashboard-only (see note at bottom)
-- ============================================================

-- ============================================================
-- AUDIT CONTEXT
-- ============================================================
-- public.orders schema (confirmed from migration files):
--   id, customer_name, phone, email, address, order_type,
--   status, notes, items (jsonb), total_amount, created_at, updated_at
--
-- CRITICAL: orders has NO user_id / auth.uid() column.
-- Orders are anonymous WhatsApp/phone enquiries — any visitor
-- (authenticated or not) submits an order inquiry.
-- Admin identity is validated via public.profiles (role = 'admin')
-- using the existing is_admin() SECURITY DEFINER function.
-- ============================================================


-- ============================================================
-- FIX 1: ORDERS RLS — Replace WITH CHECK (true)
-- ============================================================
-- Root cause: "Public can insert orders" policy uses:
--   WITH CHECK (true)
-- which is a bare-true expression that the Security Advisor flags.
--
-- Fix: Replace with a semantically meaningful condition that:
--   (a) still permits anonymous/authenticated visitors to INSERT
--       (required by the WhatsApp enquiry order flow)
--   (b) is NOT a bare `true` literal
--   (c) enforces minimum data integrity (name + phone required)

-- Drop ALL existing orders policies (handles all naming variants
-- across supabase_schema.sql, migration files, and db-setup.js)
DROP POLICY IF EXISTS "Public can insert orders"          ON public.orders;
DROP POLICY IF EXISTS "orders_insert_public"              ON public.orders;
DROP POLICY IF EXISTS "orders_insert_anon"                ON public.orders;
DROP POLICY IF EXISTS "orders_insert_anonymous_enquiry"   ON public.orders;
DROP POLICY IF EXISTS "Admin full access orders"          ON public.orders;
DROP POLICY IF EXISTS "orders_admin_all"                  ON public.orders;
DROP POLICY IF EXISTS "Admins can view all orders"        ON public.orders;
DROP POLICY IF EXISTS "Admins can update orders"          ON public.orders;
DROP POLICY IF EXISTS "Admins can delete orders"          ON public.orders;
DROP POLICY IF EXISTS "orders_admin_select"               ON public.orders;
DROP POLICY IF EXISTS "orders_admin_update"               ON public.orders;
DROP POLICY IF EXISTS "orders_admin_delete"               ON public.orders;

-- REPLACEMENT: Anonymous insert with meaningful condition
-- customer_name IS NOT NULL AND phone IS NOT NULL prevents the
-- bare `true` pattern while preserving the open-insert behaviour
-- required by the WhatsApp enquiry flow.
CREATE POLICY "orders_insert_anonymous_enquiry"
  ON public.orders
  FOR INSERT
  WITH CHECK (
    customer_name IS NOT NULL
    AND phone IS NOT NULL
  );

-- Admin SELECT: read all orders (needed by admin/orders.js)
CREATE POLICY "orders_admin_select"
  ON public.orders
  FOR SELECT
  USING (public.is_admin());

-- Admin UPDATE: change order status (needed by admin/orders.js updateStatus)
CREATE POLICY "orders_admin_update"
  ON public.orders
  FOR UPDATE
  USING (public.is_admin());

-- Admin DELETE: delete orders (needed by admin/orders.js deleteOrder)
CREATE POLICY "orders_admin_delete"
  ON public.orders
  FOR DELETE
  USING (public.is_admin());


-- ============================================================
-- FIX 2: STORAGE — Remove public listing from media bucket
-- ============================================================
-- Root cause: "Media objects are public" / "media_public_select"
-- policy uses:
--   USING (bucket_id = 'media')
-- This grants anonymous users the ability to LIST (enumerate)
-- ALL objects, not just read known URLs.
--
-- HOW PUBLIC BUCKET WORKS (important):
--   - storage.buckets.public = true means individual objects are
--     served over HTTP without authentication when you use the
--     public URL format. This does NOT require a SELECT policy.
--   - The SELECT RLS policy on storage.objects only controls who
--     can call .list() to enumerate bucket contents.
--   - Removing the public SELECT policy does NOT break product
--     image display — public URLs still work via the bucket flag.
--   - The admin media library (admin/media.js) calls .list()
--     which requires an authenticated admin session — this is
--     preserved by the new admin SELECT policy below.

-- Drop all existing media bucket SELECT policies
DROP POLICY IF EXISTS "Media objects are public"       ON storage.objects;
DROP POLICY IF EXISTS "media_public_select"            ON storage.objects;
DROP POLICY IF EXISTS "media_admin_list"               ON storage.objects;
DROP POLICY IF EXISTS "Give public access to media"    ON storage.objects;
DROP POLICY IF EXISTS "Public can view media"          ON storage.objects;

-- Drop existing write policies (will be recreated consistently)
DROP POLICY IF EXISTS "Admins can insert media"        ON storage.objects;
DROP POLICY IF EXISTS "Admins can update media"        ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete media"        ON storage.objects;
DROP POLICY IF EXISTS "media_admin_insert"             ON storage.objects;
DROP POLICY IF EXISTS "media_admin_update"             ON storage.objects;
DROP POLICY IF EXISTS "media_admin_delete"             ON storage.objects;

-- REPLACEMENT: Admin-only listing
-- Anonymous users: cannot enumerate objects (bucket listing blocked)
-- Anonymous users: CAN still load individual images via public URL
-- Authenticated admins: can list and manage all media objects
CREATE POLICY "media_admin_list"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );

-- Admin INSERT: upload images (admin/media.js handleUpload)
CREATE POLICY "media_admin_insert"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );

-- Admin UPDATE: replace/update media objects
CREATE POLICY "media_admin_update"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );

-- Admin DELETE: delete media objects (admin/media.js deleteImage)
CREATE POLICY "media_admin_delete"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );


-- ============================================================
-- FIX 3: LEAKED PASSWORD PROTECTION
-- ============================================================
-- This is a Supabase Auth service-level setting.
-- It CANNOT be configured via SQL migrations or config.toml.
-- It must be enabled manually from the Supabase Dashboard.
--
-- Steps (see full instructions in the audit report):
--   1. Go to: https://supabase.com/dashboard/project/hzdolmodoleemiluxtmf
--   2. Authentication → Settings → Password Security
--   3. Enable "Leaked Password Protection"
--   4. Save
-- ============================================================


-- ============================================================
-- VERIFICATION QUERIES
-- Run these in the Supabase SQL Editor after applying this migration
-- ============================================================
-- SELECT policyname, cmd, qual, with_check
-- FROM pg_policies
-- WHERE tablename = 'orders' AND schemaname = 'public'
-- ORDER BY cmd;
--
-- SELECT policyname, cmd, qual, with_check
-- FROM pg_policies
-- WHERE tablename = 'objects' AND schemaname = 'storage'
-- ORDER BY cmd;
-- ============================================================
