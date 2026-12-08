-- ============================================================================
-- Migration: 20261206000002_multistore_phase1_foundation.sql
-- Purpose:   Fresh Multi-Store Marketplace Foundation for ALONA LABEL
-- Scope:     Strict schema creation, additive column extensions, security
--            hardening, RLS policies, and official ALONA LABEL baseline seed.
-- Safety:    - NEVER deletes, truncates, recreates, or alters rows in
--              auth.users or public.profiles.
--            - NEVER deletes Storage objects.
--            - Preserves public.settings ('global', 'main'), hero_banners,
--              site_content, newsletter_subscribers, and contact_messages.
--            - Test-catalogue cleanup is isolated in
--              20261206000003_test_catalogue_cleanup.sql for explicit post-check execution.
--            - DO NOT EXECUTE WITHOUT EXPLICIT APPROVAL AND BACKUP.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. HARDEN ADMIN AUTHORIZATION & PROFILE ROLE PROTECTION (ZERO ROW MUTATION)
-- ============================================================================
-- Defensive column compatibility if public.profiles came from an older initial schema
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name      TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND COALESCE(is_active, true) = true
  );
END;
$$;

-- Restrict default PUBLIC execution; grant explicitly to Supabase API roles
-- so legacy policies omitting TO authenticated continue evaluating safely (false for anon).
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- SECURITY INVOKER preserves caller identity in current_user (never elevated to owner).
-- Blocks self-promotion and self-reactivation while allowing admins, service_role, and trusted DB owner.
-- Compatible with auth.users signup trigger public.handle_new_user():
--   * New signups perform INSERT (this BEFORE UPDATE trigger does not fire).
--   * Existing-account OAuth/conflict updates in handle_new_user() either leave role untouched
--     (is_sensitive_change = false) or run under postgres/supabase_auth_admin without a client JWT.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  jwt_role TEXT := COALESCE(
    NULLIF(auth.role(), ''),
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    ''
  );
  is_sensitive_change BOOLEAN := (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.is_active IS DISTINCT FROM OLD.is_active
  );
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile ID cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF is_sensitive_change THEN
    IF current_user = 'service_role'
       AND jwt_role IN ('service_role', '') THEN
      RETURN NEW;
    END IF;

    IF current_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin')
       AND jwt_role NOT IN ('anon', 'authenticated') THEN
      RETURN NEW;
    END IF;

    IF current_user = 'authenticated'
       AND jwt_role = 'authenticated'
       AND auth.uid() IS NOT NULL
       AND public.is_admin() THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Only administrators can change profile role or active status' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protect_profile_role() TO anon, authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.protect_profile_role() TO supabase_auth_admin';
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_role();

-- ============================================================================
-- 2. HARDEN public.profiles RLS & PRIVILEGES (NO PROFILE ROWS MODIFIED/DELETED)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

CREATE POLICY "Users can view own profile or admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can insert own customer profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND (role IS NULL OR role = 'customer')
    AND (is_active IS NULL OR is_active = true)
  );

-- Role & is_active immutability for non-admins enforced by trg_protect_profile_role
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins full access profiles"
  ON public.profiles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. CORE GOVERNANCE: SELLERS, APPLICATIONS, LOCATIONS, STORES & AUDIT LOGS
-- ============================================================================

-- 3a. Sellers (Private supplier/seller identities & contact numbers — ADMIN/SERVER ONLY)
CREATE TABLE IF NOT EXISTS public.sellers (
  id                UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  seller_code       TEXT UNIQUE NOT NULL,
  profile_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_name        TEXT NOT NULL,
  business_name     TEXT NOT NULL,
  phone             TEXT,
  email             TEXT,
  gstin             TEXT,
  business_address  TEXT,
  city              TEXT,
  state             TEXT,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  notes             TEXT,
  created_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_sellers_status ON public.sellers (status);
CREATE INDEX IF NOT EXISTS idx_sellers_code   ON public.sellers (seller_code);

ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sellers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sellers TO authenticated;
GRANT ALL ON public.sellers TO service_role;

DROP POLICY IF EXISTS "Admins full access sellers" ON public.sellers;
CREATE POLICY "Admins full access sellers"
  ON public.sellers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3b. Marketplace Locations (Serviceable Indian marketplace hubs/cities)
CREATE TABLE IF NOT EXISTS public.marketplace_locations (
  id             UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  city           TEXT NOT NULL,
  state          TEXT NOT NULL,
  country        TEXT NOT NULL DEFAULT 'India',
  slug           TEXT UNIQUE NOT NULL,
  is_serviceable BOOLEAN NOT NULL DEFAULT true,
  is_featured    BOOLEAN NOT NULL DEFAULT false,
  display_order  INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at     TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  UNIQUE (city, state, country)
);

CREATE INDEX IF NOT EXISTS idx_locations_serviceable ON public.marketplace_locations (is_serviceable, display_order);

ALTER TABLE public.marketplace_locations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketplace_locations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.marketplace_locations TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.marketplace_locations TO authenticated;
GRANT ALL ON public.marketplace_locations TO service_role;

DROP POLICY IF EXISTS "Public can view serviceable locations" ON public.marketplace_locations;
CREATE POLICY "Public can view serviceable locations"
  ON public.marketplace_locations FOR SELECT
  TO anon, authenticated
  USING (is_serviceable = true);

DROP POLICY IF EXISTS "Admins full access locations" ON public.marketplace_locations;
CREATE POLICY "Admins full access locations"
  ON public.marketplace_locations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3c. Stores (Public storefront identity linked to private sellers & optional hub)
CREATE TABLE IF NOT EXISTS public.stores (
  id                UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  store_code        TEXT UNIQUE NOT NULL,
  seller_id         UUID REFERENCES public.sellers(id) ON DELETE RESTRICT,
  location_id       UUID REFERENCES public.marketplace_locations(id) ON DELETE SET NULL,
  slug              TEXT UNIQUE NOT NULL,
  name              TEXT NOT NULL,
  logo_url          TEXT,
  banner_url        TEXT,
  description       TEXT,
  city              TEXT,
  state             TEXT,
  categories        TEXT[] DEFAULT '{}',
  is_alona_official BOOLEAN DEFAULT false,
  is_verified       BOOLEAN DEFAULT false,
  is_featured       BOOLEAN DEFAULT false,
  is_sponsored      BOOLEAN DEFAULT false,
  manual_rank       INTEGER DEFAULT 100,
  rank_score        NUMERIC DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'active', 'suspended', 'rejected')),
  created_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_stores_slug     ON public.stores (slug);
CREATE INDEX IF NOT EXISTS idx_stores_status   ON public.stores (status);
CREATE INDEX IF NOT EXISTS idx_stores_featured ON public.stores (is_featured, status);
CREATE INDEX IF NOT EXISTS idx_stores_verified ON public.stores (is_verified, status);
CREATE INDEX IF NOT EXISTS idx_stores_seller   ON public.stores (seller_id);
CREATE INDEX IF NOT EXISTS idx_stores_location ON public.stores (location_id);

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.stores TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.stores TO authenticated;
GRANT ALL ON public.stores TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.stores'::regclass
      AND conname = 'stores_priority_check'
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_priority_check
      CHECK (
        (is_alona_official = true AND manual_rank = 1)
        OR (COALESCE(is_alona_official, false) = false AND manual_rank >= 2)
      );
  END IF;
END $$;

DROP POLICY IF EXISTS "Public can view active stores" ON public.stores;
CREATE POLICY "Public can view active stores"
  ON public.stores FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

DROP POLICY IF EXISTS "Admins full access stores" ON public.stores;
CREATE POLICY "Admins full access stores"
  ON public.stores FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3d. Seller Applications ("Become a Seller" submissions; admin reviewed)
CREATE TABLE IF NOT EXISTS public.seller_applications (
  id                 UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  application_ref    TEXT UNIQUE NOT NULL,
  owner_name         TEXT NOT NULL,
  mobile             TEXT NOT NULL,
  email              TEXT NOT NULL,
  store_name         TEXT NOT NULL,
  business_address   TEXT NOT NULL,
  city               TEXT NOT NULL,
  state              TEXT NOT NULL,
  categories         TEXT[] DEFAULT '{}',
  products_services  TEXT,
  description        TEXT,
  gstin              TEXT,
  logo_url           TEXT,
  catalogue_urls     TEXT[] DEFAULT '{}',
  status             TEXT NOT NULL DEFAULT 'pending_verification'
                     CHECK (status IN ('pending_verification', 'approved', 'rejected', 'info_required')),
  admin_notes        TEXT,
  reviewed_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at        TIMESTAMPTZ,
  approved_seller_id UUID REFERENCES public.sellers(id) ON DELETE SET NULL,
  approved_store_id  UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at         TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_seller_apps_status ON public.seller_applications (status);
CREATE INDEX IF NOT EXISTS idx_seller_apps_ref    ON public.seller_applications (application_ref);

ALTER TABLE public.seller_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.seller_applications FROM PUBLIC, anon, authenticated;
-- Only trusted server-side API routes using service_role may INSERT seller applications.
GRANT SELECT, UPDATE, DELETE ON public.seller_applications TO authenticated;
GRANT ALL ON public.seller_applications TO service_role;

DROP POLICY IF EXISTS "Public can submit seller application" ON public.seller_applications;

DROP POLICY IF EXISTS "Admins full access seller applications" ON public.seller_applications;
CREATE POLICY "Admins full access seller applications"
  ON public.seller_applications FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3e. Admin Audit Logs (ADMIN/SERVER ONLY)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  admin_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT,
  details     JSONB DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.admin_audit_logs (created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_audit_logs TO authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;

DROP POLICY IF EXISTS "Admins full access audit logs" ON public.admin_audit_logs;
DROP POLICY IF EXISTS "Admins view audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins view audit logs"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 4. ADDITIVE EXTENSIONS TO EXISTING MARKETPLACE TABLES
-- ============================================================================

-- 4a. Categories
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS description   TEXT;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS visible       BOOLEAN DEFAULT true;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS parent_id     UUID REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS scope         TEXT DEFAULT 'all';
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS is_featured   BOOLEAN DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.categories'::regclass
      AND conname = 'categories_scope_check'
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_scope_check
      CHECK (scope IS NULL OR scope IN ('all', 'retail', 'wholesale', 'customization'));
  END IF;
END $$;

-- 4b. Retail Products (Defensive legacy columns without forcing ALONA default on existing rows)
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand                 TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_active             BOOLEAN DEFAULT true;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock                 INTEGER DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS total_stock           INTEGER DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock_status          TEXT DEFAULT 'in_stock';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sizes                 JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS colors                JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS updated_at            TIMESTAMPTZ DEFAULT timezone('utc'::text, now());
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS store_id              UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS category_id           UUID REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS price_unit            TEXT DEFAULT 'piece';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS fabric                TEXT;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gsm                   INTEGER;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS moq                   INTEGER DEFAULT 1;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_customizable       BOOLEAN DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS customization_options JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS publication_status    TEXT DEFAULT 'published';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_sponsored          BOOLEAN DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS rank_score            NUMERIC DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_products_store      ON public.products (store_id);
CREATE INDEX IF NOT EXISTS idx_products_category   ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_gsm        ON public.products (gsm);
CREATE INDEX IF NOT EXISTS idx_products_fabric     ON public.products (fabric);
CREATE INDEX IF NOT EXISTS idx_products_pub_status ON public.products (publication_status, is_active);

-- 4c. Wholesale Products
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS description        TEXT;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS stock              INTEGER DEFAULT 0;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS sizes              TEXT[] DEFAULT '{}';
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS colors             TEXT[] DEFAULT '{}';
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS images             TEXT[] DEFAULT '{}';
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS is_active          BOOLEAN DEFAULT true;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS store_id           UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS category_id        UUID REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS fabric             TEXT;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS gsm                INTEGER;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS price_tiers        JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS sample_work_urls   TEXT[] DEFAULT '{}';
ALTER TABLE public.wholesale_products ADD COLUMN IF NOT EXISTS publication_status TEXT DEFAULT 'published';

CREATE INDEX IF NOT EXISTS idx_wholesale_store ON public.wholesale_products (store_id);

-- 4d. Customization Products, Pricing Slabs & Showcase Posts
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS base_price         NUMERIC;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS available_sizes    TEXT[] DEFAULT '{}';
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS available_colors   TEXT[] DEFAULT '{}';
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS images             TEXT[] DEFAULT '{}';
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS is_active          BOOLEAN DEFAULT true;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS store_id           UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS category_id        UUID REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS fabric             TEXT;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS gsm                INTEGER;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS print_type         TEXT;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS moq                INTEGER DEFAULT 1;
ALTER TABLE public.customization_products ADD COLUMN IF NOT EXISTS publication_status TEXT DEFAULT 'published';

ALTER TABLE public.customization_pricing  ADD COLUMN IF NOT EXISTS is_active          BOOLEAN DEFAULT true;
ALTER TABLE public.customization_pricing  ADD COLUMN IF NOT EXISTS store_id           UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
ALTER TABLE public.customization_posts    ADD COLUMN IF NOT EXISTS is_published       BOOLEAN DEFAULT true;
ALTER TABLE public.customization_posts    ADD COLUMN IF NOT EXISTS store_id           UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
ALTER TABLE public.customization_posts    ADD COLUMN IF NOT EXISTS print_type         TEXT;
ALTER TABLE public.customization_posts    ADD COLUMN IF NOT EXISTS publication_status TEXT DEFAULT 'published';

CREATE INDEX IF NOT EXISTS idx_cust_products_store ON public.customization_products (store_id);
CREATE INDEX IF NOT EXISTS idx_cust_pricing_store  ON public.customization_pricing (store_id);
CREATE INDEX IF NOT EXISTS idx_cust_posts_store    ON public.customization_posts (store_id);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['products', 'wholesale_products', 'customization_products', 'customization_posts']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conrelid = format('public.%I', tbl)::regclass
        AND conname = tbl || '_publication_status_check'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (publication_status IS NULL OR publication_status IN (''draft'', ''pending_review'', ''published'', ''archived''))',
        tbl,
        tbl || '_publication_status_check'
      );
    END IF;
  END LOOP;
END $$;

-- 4e. Coupons & Marketplace Configuration (Preserves existing settings rows)
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES public.stores(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_coupons_store ON public.coupons (store_id);

ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS marketplace_name                 TEXT DEFAULT 'ALONA LABEL';
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS default_promotion_fee            NUMERIC DEFAULT 0;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS default_promotion_days           INTEGER DEFAULT 7;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS seller_registration_fee          NUMERIC DEFAULT 0;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS central_whatsapp_channel_enabled BOOLEAN DEFAULT true;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS onboarding_enabled               BOOLEAN DEFAULT true;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS updated_at                       TIMESTAMPTZ DEFAULT timezone('utc'::text, now());
REVOKE ALL ON public.settings FROM PUBLIC, anon;

-- ============================================================================
-- 5. NEW MARKETPLACE ENTITIES: ENQUIRIES, QUOTATIONS, PROMOTIONS, PAYMENTS & WHATSAPP
-- ============================================================================

-- 5a. Customer Enquiries (Centralized ALONA WhatsApp & Web Enquiry Tracking)
CREATE TABLE IF NOT EXISTS public.customer_enquiries (
  id                       UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  enquiry_ref              TEXT UNIQUE NOT NULL,
  user_id                  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  store_id                 UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  enquiry_type             TEXT NOT NULL DEFAULT 'general'
                           CHECK (enquiry_type IN ('retail', 'wholesale', 'customization', 'support', 'general')),
  product_id               UUID REFERENCES public.products(id) ON DELETE SET NULL,
  wholesale_product_id     UUID REFERENCES public.wholesale_products(id) ON DELETE SET NULL,
  customization_product_id UUID REFERENCES public.customization_products(id) ON DELETE SET NULL,
  customer_name            TEXT NOT NULL,
  customer_phone           TEXT NOT NULL,
  customer_email           TEXT,
  quantity                 INTEGER CHECK (quantity IS NULL OR quantity > 0),
  specifications           JSONB DEFAULT '{}'::jsonb,
  message                  TEXT,
  channel                  TEXT NOT NULL DEFAULT 'whatsapp'
                           CHECK (channel IN ('whatsapp', 'web', 'api')),
  status                   TEXT NOT NULL DEFAULT 'new'
                           CHECK (status IN ('new', 'in_review', 'quoted', 'converted', 'closed')),
  assigned_admin_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_notes              TEXT,
  created_at               TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at               TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_enquiries_user   ON public.customer_enquiries (user_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_store  ON public.customer_enquiries (store_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON public.customer_enquiries (status, created_at DESC);

ALTER TABLE public.customer_enquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_enquiries FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.customer_enquiries TO authenticated;
GRANT ALL ON public.customer_enquiries TO service_role;

DROP POLICY IF EXISTS "Users can view own enquiries" ON public.customer_enquiries;
CREATE POLICY "Users can view own enquiries"
  ON public.customer_enquiries FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins full access enquiries" ON public.customer_enquiries;
CREATE POLICY "Admins full access enquiries"
  ON public.customer_enquiries FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5b. Quotations (Admin-reviewed custom/wholesale quotes convertible to orders)
CREATE TABLE IF NOT EXISTS public.quotations (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  quote_ref       TEXT UNIQUE NOT NULL,
  enquiry_id      UUID REFERENCES public.customer_enquiries(id) ON DELETE SET NULL,
  store_id        UUID REFERENCES public.stores(id) ON DELETE RESTRICT,
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  line_items      JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal        NUMERIC NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount        NUMERIC NOT NULL DEFAULT 0 CHECK (discount >= 0),
  shipping_charge NUMERIC NOT NULL DEFAULT 0 CHECK (shipping_charge >= 0),
  total_amount    NUMERIC NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  valid_until     TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired', 'converted')),
  created_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at      TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_quotations_user    ON public.quotations (user_id);
CREATE INDEX IF NOT EXISTS idx_quotations_store   ON public.quotations (store_id);
CREATE INDEX IF NOT EXISTS idx_quotations_enquiry ON public.quotations (enquiry_id);

ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quotations FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.quotations TO authenticated;
GRANT ALL ON public.quotations TO service_role;

DROP POLICY IF EXISTS "Users can view own issued quotations" ON public.quotations;
CREATE POLICY "Users can view own issued quotations"
  ON public.quotations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id AND status <> 'draft');

DROP POLICY IF EXISTS "Admins full access quotations" ON public.quotations;
CREATE POLICY "Admins full access quotations"
  ON public.quotations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5c. Orders Extensions (Store attribution + enquiry/quotation traceability)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id              UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id             UUID REFERENCES public.stores(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS enquiry_id           UUID REFERENCES public.customer_enquiries(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS quotation_id         UUID REFERENCES public.quotations(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customization_notes  JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS source               TEXT DEFAULT 'checkout';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS whatsapp_notified_at TIMESTAMPTZ;

-- Relax legacy initial_schema NOT NULL constraints on orders (customer_name, phone)
-- so authenticated API order inserts using user_name/user_phone never fail 23502.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'customer_name' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.orders ALTER COLUMN customer_name DROP NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'phone' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.orders ALTER COLUMN phone DROP NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_store     ON public.orders (store_id);
CREATE INDEX IF NOT EXISTS idx_orders_quotation ON public.orders (quotation_id);

-- 5d. Featured Promotions (Time-boxed sponsored placements)
CREATE TABLE IF NOT EXISTS public.featured_promotions (
  id             UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  store_id       UUID REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id     UUID REFERENCES public.products(id) ON DELETE CASCADE,
  placement_slot TEXT NOT NULL
                 CHECK (placement_slot IN ('homepage_store', 'homepage_product', 'category_top', 'wholesale_featured', 'search_boost')),
  priority       INTEGER NOT NULL DEFAULT 100,
  fee_amount     NUMERIC NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  starts_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  ends_at        TIMESTAMPTZ NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at     TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  CHECK (store_id IS NOT NULL OR product_id IS NOT NULL),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_promotions_active ON public.featured_promotions (is_active, placement_slot, priority);

ALTER TABLE public.featured_promotions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.featured_promotions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.featured_promotions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.featured_promotions TO authenticated;
GRANT ALL ON public.featured_promotions TO service_role;

DROP POLICY IF EXISTS "Public can view active promotions" ON public.featured_promotions;
CREATE POLICY "Public can view active promotions"
  ON public.featured_promotions FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND timezone('utc'::text, now()) BETWEEN starts_at AND ends_at
    AND NOT EXISTS (
      SELECT 1 FROM public.stores s_bad
      WHERE s_bad.id = public.featured_promotions.store_id
        AND s_bad.status <> 'active'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.products p_bad
      LEFT JOIN public.stores ps_bad ON ps_bad.id = p_bad.store_id
      WHERE p_bad.id = public.featured_promotions.product_id
        AND (
          p_bad.is_active IS DISTINCT FROM true
          OR COALESCE(p_bad.publication_status, 'published') <> 'published'
          OR ps_bad.id IS NULL
          OR ps_bad.status <> 'active'
        )
    )
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s_ok
        WHERE s_ok.id = public.featured_promotions.store_id
          AND s_ok.status = 'active'
      )
      OR EXISTS (
        SELECT 1
        FROM public.products p_ok
        JOIN public.stores ps_ok ON ps_ok.id = p_ok.store_id
        WHERE p_ok.id = public.featured_promotions.product_id
          AND p_ok.is_active = true
          AND COALESCE(p_ok.publication_status, 'published') = 'published'
          AND ps_ok.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "Admins full access promotions" ON public.featured_promotions;
CREATE POLICY "Admins full access promotions"
  ON public.featured_promotions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5e. Seller Fees & Payments (ADMIN/SERVER ONLY)
CREATE TABLE IF NOT EXISTS public.seller_payments (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  payment_ref     TEXT UNIQUE NOT NULL,
  seller_id       UUID NOT NULL REFERENCES public.sellers(id) ON DELETE RESTRICT,
  store_id        UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  fee_type        TEXT NOT NULL
                  CHECK (fee_type IN ('registration', 'featured_promotion', 'subscription', 'commission_settlement', 'other')),
  amount          NUMERIC NOT NULL CHECK (amount >= 0),
  currency        TEXT NOT NULL DEFAULT 'INR',
  payment_method  TEXT,
  transaction_ref TEXT,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'verified', 'failed', 'refunded')),
  paid_at         TIMESTAMPTZ,
  verified_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at      TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_seller_payments_seller ON public.seller_payments (seller_id, status);

ALTER TABLE public.seller_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.seller_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seller_payments TO authenticated;
GRANT ALL ON public.seller_payments TO service_role;

DROP POLICY IF EXISTS "Admins full access seller payments" ON public.seller_payments;
CREATE POLICY "Admins full access seller payments"
  ON public.seller_payments FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5f. Central ALONA WhatsApp Conversations, Messages & Webhook Events (ADMIN/SERVER ONLY)
CREATE TABLE IF NOT EXISTS public.whatsapp_conversations (
  id                UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  customer_phone    TEXT NOT NULL,
  customer_name     TEXT,
  user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  store_id          UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  enquiry_id        UUID REFERENCES public.customer_enquiries(id) ON DELETE SET NULL,
  order_id          UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  assigned_admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status            TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'pending_reply', 'resolved', 'archived')),
  last_message_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  updated_at        TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_conv_phone  ON public.whatsapp_conversations (customer_phone);
CREATE INDEX IF NOT EXISTS idx_wa_conv_status ON public.whatsapp_conversations (status, last_message_at DESC);

ALTER TABLE public.whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_conversations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_conversations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_conversations TO authenticated;
GRANT ALL ON public.whatsapp_conversations TO service_role;

DROP POLICY IF EXISTS "Admins full access wa conversations" ON public.whatsapp_conversations;
CREATE POLICY "Admins full access wa conversations"
  ON public.whatsapp_conversations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  wa_message_id   TEXT UNIQUE,
  direction       TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  message_type    TEXT NOT NULL DEFAULT 'text',
  body_text       TEXT,
  template_name   TEXT,
  media_url       TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'queued'
                  CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  error_code      TEXT,
  error_message   TEXT,
  sent_at         TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_msgs_conv ON public.whatsapp_messages (conversation_id, created_at ASC);

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;

DROP POLICY IF EXISTS "Admins full access wa messages" ON public.whatsapp_messages;
CREATE POLICY "Admins full access wa messages"
  ON public.whatsapp_messages FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  event_id    TEXT UNIQUE NOT NULL,
  event_type  TEXT NOT NULL,
  payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed   BOOLEAN NOT NULL DEFAULT false,
  received_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_webhook_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.whatsapp_webhook_events TO authenticated;
GRANT ALL ON public.whatsapp_webhook_events TO service_role;

DROP POLICY IF EXISTS "Admins view wa webhooks" ON public.whatsapp_webhook_events;
CREATE POLICY "Admins view wa webhooks"
  ON public.whatsapp_webhook_events FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 6. SEED OFFICIAL ALONA LABEL SELLER/STORE, BASE LOCATIONS & CATEGORIES
-- ============================================================================
INSERT INTO public.marketplace_locations (city, state, country, slug, is_serviceable, is_featured, display_order)
VALUES
  ('Bengaluru', 'Karnataka', 'India', 'bengaluru-ka', true, true, 1),
  ('Mumbai',    'Maharashtra', 'India', 'mumbai-mh', true, true, 2),
  ('New Delhi', 'Delhi', 'India', 'delhi-dl', true, true, 3),
  ('Tiruppur',  'Tamil Nadu', 'India', 'tiruppur-tn', true, true, 4),
  ('Surat',     'Gujarat', 'India', 'surat-gj', true, true, 5),
  ('Hyderabad', 'Telangana', 'India', 'hyderabad-ts', true, true, 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (name, slug, description, scope, visible, is_featured, display_order)
VALUES
  ('Tops',         'tops',         'Oversized tees, hoodies, and premium upperwear', 'retail', true, true, 1),
  ('Men''s Tops',  'mens-tops',    'Men''s oversized tees, hoodies, and shirts',     'retail', true, true, 2),
  ('Women''s Tops','womens-tops',  'Women''s tees, cropped fits, and upperwear',     'retail', true, true, 3),
  ('Bottoms',      'bottoms',      'Cargos, joggers, and streetwear bottoms',       'retail', true, true, 4),
  ('Outerwear',    'outerwear',    'Jackets, varsity silhouettes, and layers',      'retail', true, true, 5),
  ('Accessories',  'accessories',  'Caps, totes, and lifestyle essentials',         'retail', true, true, 6),
  ('Sale',         'sale',         'Limited-time promotional releases',             'retail', true, false, 7),
  ('Wholesale',    'wholesale',    'Verified multi-brand bulk & trade catalogues',  'wholesale', true, true, 8),
  ('Customization','customization','Custom blanks, printing, and embroidery runs',  'customization', true, true, 9)
ON CONFLICT (slug) DO NOTHING;

DO $$
DECLARE
  alona_seller_id    UUID;
  v_store_id_by_code UUID;
  v_store_id_by_slug UUID;
  alona_store_id     UUID;
  bengaluru_id       UUID;
BEGIN
  SELECT id INTO bengaluru_id FROM public.marketplace_locations WHERE slug = 'bengaluru-ka' LIMIT 1;

  INSERT INTO public.sellers (
    seller_code, owner_name, business_name, status, notes
  ) VALUES (
    'SEL-ALONA',
    'ALONA LABEL',
    'ALONA LABEL',
    'approved',
    'Official platform operator store'
  )
  ON CONFLICT (seller_code) DO UPDATE
    SET status        = 'approved',
        business_name = EXCLUDED.business_name,
        updated_at    = timezone('utc'::text, now())
  RETURNING id INTO alona_seller_id;

  IF alona_seller_id IS NULL THEN
    SELECT id INTO alona_seller_id FROM public.sellers WHERE seller_code = 'SEL-ALONA' LIMIT 1;
  END IF;

  SELECT id INTO v_store_id_by_code
    FROM public.stores
   WHERE store_code = 'STR-ALONA'
   LIMIT 1;

  SELECT id INTO v_store_id_by_slug
    FROM public.stores
   WHERE slug = 'alona-label'
   LIMIT 1;

  IF v_store_id_by_code IS NOT NULL
     AND v_store_id_by_slug IS NOT NULL
     AND v_store_id_by_code <> v_store_id_by_slug THEN
    RAISE EXCEPTION
      'Store conflict detected: store_code STR-ALONA (%) and slug alona-label (%) point to distinct records',
      v_store_id_by_code,
      v_store_id_by_slug;
  END IF;

  alona_store_id := COALESCE(v_store_id_by_code, v_store_id_by_slug);

  IF alona_store_id IS NULL THEN
    INSERT INTO public.stores (
      store_code, seller_id, location_id, slug, name, description, categories,
      is_alona_official, is_verified, is_featured, manual_rank, status
    ) VALUES (
      'STR-ALONA',
      alona_seller_id,
      bengaluru_id,
      'alona-label',
      'ALONA LABEL',
      'Official ALONA LABEL men''s streetwear collection, limited drops, and custom manufacturing.',
      ARRAY['tops', 'bottoms', 'outerwear', 'accessories', 'sale'],
      true,
      true,
      true,
      1,
      'active'
    )
    RETURNING id INTO alona_store_id;
  ELSE
    UPDATE public.stores
       SET store_code        = 'STR-ALONA',
           slug              = 'alona-label',
           seller_id         = alona_seller_id,
           location_id       = COALESCE(location_id, bengaluru_id),
           is_alona_official = true,
           is_verified       = true,
           manual_rank       = 1,
           status            = 'active',
           updated_at        = timezone('utc'::text, now())
     WHERE id = alona_store_id;
  END IF;

  IF alona_store_id IS NULL THEN
    RAISE EXCEPTION 'Failed to seed or resolve official ALONA LABEL store';
  END IF;

  -- Preserves existing public.products rows untouched: does NOT blindly assign
  -- every legacy product to STR-ALONA via legacy brand defaults. Operators
  -- assign verified legacy ALONA products via Admin Store Manager or an explicit
  -- reviewed UUID assignment script after running PRE_CLEANUP_INSPECTION_REPORT.sql.
END $$;

-- ============================================================================
-- 7. DYNAMIC PG_POLICIES SWEEP & HARDENED RLS FOR EXISTING CATALOGUE / ORDERS
-- ============================================================================
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'products',
        'wholesale_products',
        'customization_products',
        'customization_pricing',
        'customization_posts',
        'coupons',
        'categories',
        'orders'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 7a. Products (Strict active-store only)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;

CREATE POLICY "Public can view active products"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND COALESCE(publication_status, 'published') = 'published'
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.products.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access products"
  ON public.products FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7b. Wholesale Products (Strict active-store only)
ALTER TABLE public.wholesale_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wholesale_products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.wholesale_products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wholesale_products TO authenticated;
GRANT ALL ON public.wholesale_products TO service_role;

CREATE POLICY "Public can view wholesale"
  ON public.wholesale_products FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND COALESCE(publication_status, 'published') = 'published'
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.wholesale_products.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access wholesale"
  ON public.wholesale_products FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7c. Customization Products (Strict active-store only)
ALTER TABLE public.customization_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customization_products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.customization_products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customization_products TO authenticated;
GRANT ALL ON public.customization_products TO service_role;

CREATE POLICY "Public can view customization products"
  ON public.customization_products FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND COALESCE(publication_status, 'published') = 'published'
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.customization_products.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access customization"
  ON public.customization_products FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7d. Customization Pricing (Strict active-store only)
ALTER TABLE public.customization_pricing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customization_pricing FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.customization_pricing TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customization_pricing TO authenticated;
GRANT ALL ON public.customization_pricing TO service_role;

CREATE POLICY "Public can view customization pricing"
  ON public.customization_pricing FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.customization_pricing.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access pricing"
  ON public.customization_pricing FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7e. Customization Posts (Strict active-store only)
ALTER TABLE public.customization_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customization_posts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.customization_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customization_posts TO authenticated;
GRANT ALL ON public.customization_posts TO service_role;

CREATE POLICY "Public can view customization posts"
  ON public.customization_posts FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    AND COALESCE(publication_status, 'published') = 'published'
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.customization_posts.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access customization posts"
  ON public.customization_posts FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7f. Coupons (Strict active-store only)
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coupons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coupons TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;

CREATE POLICY "Public can view active coupons"
  ON public.coupons FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND store_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = public.coupons.store_id AND s.status = 'active'
    )
  );

CREATE POLICY "Admins full access coupons"
  ON public.coupons FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7g. Categories
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;

CREATE POLICY "Public can view visible categories"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (visible = true);

CREATE POLICY "Admins full access categories"
  ON public.categories FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7h. Orders (Authoritative server API only for INSERT via service_role; zero direct client INSERT/UPDATE)
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;

CREATE POLICY "Users can view own orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins full access orders"
  ON public.orders FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7i. Contact Messages (Server-only INSERT via service_role; admin SELECT only)
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;

-- 7j. Newsletter Subscribers (Server-only subscribe via service_role; admin SELECT only)
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.newsletter_subscribers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.newsletter_subscribers TO authenticated;
GRANT ALL ON public.newsletter_subscribers TO service_role;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('contact_messages', 'newsletter_subscribers')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

CREATE POLICY "Admins view contact messages"
  ON public.contact_messages FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins view newsletter subscribers"
  ON public.newsletter_subscribers FOR SELECT
  TO authenticated
  USING (public.is_admin());

COMMIT;

