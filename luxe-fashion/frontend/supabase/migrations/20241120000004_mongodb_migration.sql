-- ============================================================
-- Migration: 20241120000004_mongodb_migration.sql
-- Purpose:   Full MongoDB → Supabase replacement for ALONA
-- ============================================================

-- ============================================================
-- 1. EXTEND: products table
-- ============================================================
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS short_description text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cost_price numeric;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS model3d_url text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS video_url text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS collection text DEFAULT 'tops';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sub_category text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand text DEFAULT 'ALONA';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS colors jsonb DEFAULT '[]';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS size_stock jsonb DEFAULT '[]';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS total_stock integer DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_bestseller boolean DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_featured boolean DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS meta_title text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS meta_description text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS rating numeric DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS num_reviews integer DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS view_count integer DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sold_count integer DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS material text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS care_instructions text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS fit text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS occasion text[] DEFAULT '{}';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS images jsonb DEFAULT '[]';

-- ============================================================
-- 2. EXTEND: orders table
-- ============================================================
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_id text UNIQUE;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_name text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_email text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_phone text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address jsonb DEFAULT '{}';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_charge numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total_amount numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'upi';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS upi_transaction_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS advance_paid_amount numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cod_due_amount numeric DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_status text DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS tracking_number text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS carrier text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status_history jsonb DEFAULT '[]';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_note text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS admin_note text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

-- ============================================================
-- 3. EXTEND: profiles table
-- ============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS google_id text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_verified boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_verified boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS google_verified boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS login_method text DEFAULT 'email';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_birth date;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wishlist text[] DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS addresses jsonb DEFAULT '[]';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_login timestamptz DEFAULT now();

-- ============================================================
-- 4. CREATE: reviews table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.reviews (
  id                    uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id            uuid        REFERENCES public.products(id) ON DELETE CASCADE,
  user_id               uuid        REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name             text,
  user_avatar           text,
  rating                integer     NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title                 text        NOT NULL,
  comment               text        NOT NULL,
  images                text[]      DEFAULT '{}',
  is_verified_purchase  boolean     DEFAULT false,
  helpful               integer     DEFAULT 0,
  is_approved           boolean     DEFAULT true,
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now(),
  UNIQUE (product_id, user_id)
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- reviews: anyone can read approved reviews
CREATE POLICY "reviews_select_approved"
  ON public.reviews FOR SELECT
  USING (is_approved = true);

-- reviews: authenticated users can insert their own review
CREATE POLICY "reviews_insert_own"
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- reviews: users can update their own review
CREATE POLICY "reviews_update_own"
  ON public.reviews FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- reviews: users can delete their own review
CREATE POLICY "reviews_delete_own"
  ON public.reviews FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- reviews: admins have full access
CREATE POLICY "reviews_admin_all"
  ON public.reviews FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================
-- 5. CREATE: coupons table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id                      uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  code                    text        UNIQUE NOT NULL,
  description             text,
  discount_type           text        NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value          numeric     NOT NULL,
  min_order_amount        numeric     DEFAULT 0,
  max_discount            numeric,
  usage_limit             integer,
  used_count              integer     DEFAULT 0,
  per_user_limit          integer     DEFAULT 1,
  applicable_categories   text[]      DEFAULT '{}',
  valid_from              timestamptz NOT NULL,
  valid_until             timestamptz NOT NULL,
  is_active               boolean     DEFAULT true,
  used_by                 text[]      DEFAULT '{}',
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

-- coupons: public can read active coupons (needed for validation)
CREATE POLICY "coupons_select_active"
  ON public.coupons FOR SELECT
  USING (is_active = true);

-- coupons: admins have full access
CREATE POLICY "coupons_admin_all"
  ON public.coupons FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================
-- 6. CREATE: newsletter_subscribers table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id               uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  email            text        UNIQUE NOT NULL,
  source           text        DEFAULT 'footer',
  is_active        boolean     DEFAULT true,
  subscribed_at    timestamptz DEFAULT now(),
  unsubscribed_at  timestamptz,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- newsletter_subscribers: anyone can insert (subscribe)
CREATE POLICY "newsletter_insert_public"
  ON public.newsletter_subscribers FOR INSERT
  WITH CHECK (true);

-- newsletter_subscribers: admins can select all
CREATE POLICY "newsletter_select_admin"
  ON public.newsletter_subscribers FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- newsletter_subscribers: admins can update (e.g. deactivate)
CREATE POLICY "newsletter_update_admin"
  ON public.newsletter_subscribers FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================
-- 7. CREATE: contact_messages table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  name        text        NOT NULL,
  email       text        NOT NULL,
  subject     text,
  message     text        NOT NULL,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- contact_messages: anyone can insert (send a message)
CREATE POLICY "contact_insert_public"
  ON public.contact_messages FOR INSERT
  WITH CHECK (true);

-- contact_messages: admins can select all
CREATE POLICY "contact_select_admin"
  ON public.contact_messages FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- ============================================================
-- 8. RLS POLICIES: orders — users can see/update their own
-- ============================================================
-- Guard: only add if orders RLS is enabled (safe to enable idempotently)
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "orders_select_own"
  ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "orders_update_own"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- orders: admins have full access
CREATE POLICY "orders_admin_all"
  ON public.orders FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
