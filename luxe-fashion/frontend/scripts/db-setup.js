#!/usr/bin/env node
/**
 * ALONA LABEL — Automated Supabase Database Setup
 * ─────────────────────────────────────────────────
 * This script applies ALL database migrations to your remote Supabase project
 * using the Supabase Management API.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=your_token node scripts/db-setup.js
 *
 * Get your access token at: https://supabase.com/dashboard/account/tokens
 */

const https = require('https');

// ── Config ─────────────────────────────────────────────────────────────────
const PROJECT_REF = 'nbwzzwpkusthdhogogqi';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!ACCESS_TOKEN) {
  console.error('\n❌  SUPABASE_ACCESS_TOKEN is not set.\n');
  console.error('   Get your token at: https://supabase.com/dashboard/account/tokens');
  console.error('   Then run:\n');
  console.error('   $env:SUPABASE_ACCESS_TOKEN="your_token_here"; node scripts/db-setup.js\n');
  process.exit(1);
}

// ── Helper: execute SQL via Management API ─────────────────────────────────
function execSQL(sql) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: sql });
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path: `/v1/projects/${PROJECT_REF}/database/query`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data || '{}'));
        } else {
          try {
            const err = JSON.parse(data);
            reject(new Error(err.message || err.error || data));
          } catch {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          }
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Helper: create storage bucket via Management API ──────────────────────
function createBucket(name, isPublic = true) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ id: name, name, public: isPublic });
    const options = {
      hostname: `${PROJECT_REF}.supabase.co`,
      port: 443,
      path: `/storage/v1/bucket`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'apikey': ACCESS_TOKEN,
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        // 409 = already exists — that's fine
        if (res.statusCode === 409) return resolve({ already_exists: true });
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(JSON.parse(data || '{}'));
        try {
          const err = JSON.parse(data);
          reject(new Error(err.message || err.error || data));
        } catch {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── SQL Migrations ─────────────────────────────────────────────────────────

const STEP_1_TABLES = `
-- ============================================================
-- ALONA LABEL — Complete Database Schema
-- ============================================================

-- profiles (links to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id         uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email      text UNIQUE NOT NULL,
  role       text NOT NULL DEFAULT 'customer',
  created_at timestamptz  DEFAULT now(),
  updated_at timestamptz  DEFAULT now()
);

-- categories
CREATE TABLE IF NOT EXISTS public.categories (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name          text NOT NULL,
  slug          text UNIQUE NOT NULL,
  description   text,
  image         text,
  visible       boolean DEFAULT true,
  display_order integer DEFAULT 0,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- products
CREATE TABLE IF NOT EXISTS public.products (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name           text NOT NULL,
  slug           text UNIQUE NOT NULL,
  description    text,
  price          numeric NOT NULL CHECK (price >= 0),
  sale_price     numeric       CHECK (sale_price >= 0),
  category       text,
  stock          integer DEFAULT 0,
  sku            text,
  is_new_arrival boolean DEFAULT false,
  is_on_sale     boolean DEFAULT false,
  is_trending    boolean DEFAULT false,
  is_active      boolean DEFAULT true,
  images         text[]  DEFAULT '{}',
  sizes          text[]  DEFAULT '{}',
  colors         text[]  DEFAULT '{}',
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);

-- wholesale_products
CREATE TABLE IF NOT EXISTS public.wholesale_products (
  id              uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  brand           text NOT NULL,
  name            text NOT NULL,
  description     text,
  wholesale_price numeric NOT NULL CHECK (wholesale_price >= 0),
  moq             integer DEFAULT 1,
  stock           integer DEFAULT 0,
  sizes           text[]  DEFAULT '{}',
  colors          text[]  DEFAULT '{}',
  images          text[]  DEFAULT '{}',
  is_active       boolean DEFAULT true,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

-- customization_products
CREATE TABLE IF NOT EXISTS public.customization_products (
  id               uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name             text NOT NULL,
  description      text,
  base_price       numeric CHECK (base_price >= 0),
  available_sizes  text[]  DEFAULT '{}',
  available_colors text[]  DEFAULT '{}',
  images           text[]  DEFAULT '{}',
  is_active        boolean DEFAULT true,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

-- customization_pricing (bulk pricing slabs)
CREATE TABLE IF NOT EXISTS public.customization_pricing (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  min_quantity   integer NOT NULL CHECK (min_quantity > 0),
  max_quantity   integer          CHECK (max_quantity > 0),
  price_per_unit numeric NOT NULL CHECK (price_per_unit >= 0),
  is_active      boolean DEFAULT true,
  display_order  integer DEFAULT 0,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);

-- hero_banners
CREATE TABLE IF NOT EXISTS public.hero_banners (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title         text,
  subtitle      text,
  button_text   text,
  button_link   text,
  image_url     text,
  is_active     boolean DEFAULT true,
  display_order integer DEFAULT 0,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- site_content
CREATE TABLE IF NOT EXISTS public.site_content (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  section_key  text UNIQUE NOT NULL,
  title        text,
  text_content text,
  link         text,
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);

-- orders
CREATE TABLE IF NOT EXISTS public.orders (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_name text NOT NULL,
  phone         text NOT NULL,
  email         text,
  address       text,
  order_type    text DEFAULT 'Standard',
  status        text DEFAULT 'NEW',
  notes         text,
  items         jsonb DEFAULT '[]',
  total_amount  numeric DEFAULT 0,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- settings
CREATE TABLE IF NOT EXISTS public.settings (
  id                      text PRIMARY KEY,
  whatsapp_number         text,
  contact_email           text,
  store_address           text,
  shipping_flat_rate      numeric DEFAULT 0,
  free_shipping_threshold numeric DEFAULT 0,
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now()
);
`;

const STEP_2_RLS_ENABLE = `
ALTER TABLE public.profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_products    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customization_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customization_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hero_banners          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings              ENABLE ROW LEVEL SECURITY;
`;

const STEP_3_RLS_POLICIES = `
-- ─── profiles ────────────────────────────────────────
DROP POLICY IF EXISTS "profiles_select_all"   ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own"   ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own"   ON public.profiles;

CREATE POLICY "profiles_select_all"  ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles_insert_own"  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own"  ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- ─── products ────────────────────────────────────────
DROP POLICY IF EXISTS "products_select_active" ON public.products;
DROP POLICY IF EXISTS "products_admin_all"     ON public.products;

CREATE POLICY "products_select_active" ON public.products FOR SELECT USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "products_admin_all" ON public.products FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── wholesale_products ──────────────────────────────
DROP POLICY IF EXISTS "wholesale_select_active" ON public.wholesale_products;
DROP POLICY IF EXISTS "wholesale_admin_all"     ON public.wholesale_products;

CREATE POLICY "wholesale_select_active" ON public.wholesale_products FOR SELECT USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "wholesale_admin_all" ON public.wholesale_products FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── customization_products ──────────────────────────
DROP POLICY IF EXISTS "cust_products_select_active" ON public.customization_products;
DROP POLICY IF EXISTS "cust_products_admin_all"     ON public.customization_products;

CREATE POLICY "cust_products_select_active" ON public.customization_products FOR SELECT USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "cust_products_admin_all" ON public.customization_products FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── customization_pricing ───────────────────────────
DROP POLICY IF EXISTS "pricing_select_active" ON public.customization_pricing;
DROP POLICY IF EXISTS "pricing_admin_all"     ON public.customization_pricing;

CREATE POLICY "pricing_select_active" ON public.customization_pricing FOR SELECT USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "pricing_admin_all" ON public.customization_pricing FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── hero_banners ────────────────────────────────────
DROP POLICY IF EXISTS "banners_select_active" ON public.hero_banners;
DROP POLICY IF EXISTS "banners_admin_all"     ON public.hero_banners;

CREATE POLICY "banners_select_active" ON public.hero_banners FOR SELECT USING (is_active = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "banners_admin_all" ON public.hero_banners FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── site_content ────────────────────────────────────
DROP POLICY IF EXISTS "content_select_all" ON public.site_content;
DROP POLICY IF EXISTS "content_admin_all"  ON public.site_content;

CREATE POLICY "content_select_all" ON public.site_content FOR SELECT USING (true);
CREATE POLICY "content_admin_all"  ON public.site_content FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── orders ──────────────────────────────────────────
DROP POLICY IF EXISTS "orders_insert_public" ON public.orders;
DROP POLICY IF EXISTS "orders_admin_all"     ON public.orders;

CREATE POLICY "orders_insert_public" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "orders_admin_all"     ON public.orders FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── settings ────────────────────────────────────────
DROP POLICY IF EXISTS "settings_select_all" ON public.settings;
DROP POLICY IF EXISTS "settings_admin_all"  ON public.settings;

CREATE POLICY "settings_select_all" ON public.settings FOR SELECT USING (true);
CREATE POLICY "settings_admin_all"  ON public.settings FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ─── categories ──────────────────────────────────────
DROP POLICY IF EXISTS "categories_select_visible" ON public.categories;
DROP POLICY IF EXISTS "categories_admin_all"      ON public.categories;

CREATE POLICY "categories_select_visible" ON public.categories FOR SELECT USING (visible = true OR EXISTS (
  SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "categories_admin_all" ON public.categories FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);
`;

const STEP_4_INDEXES = `
-- Products
CREATE INDEX IF NOT EXISTS idx_products_is_active     ON public.products (is_active);
CREATE INDEX IF NOT EXISTS idx_products_slug           ON public.products (slug);
CREATE INDEX IF NOT EXISTS idx_products_category       ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_is_trending    ON public.products (is_trending);
CREATE INDEX IF NOT EXISTS idx_products_is_new_arrival ON public.products (is_new_arrival);
CREATE INDEX IF NOT EXISTS idx_products_created_at     ON public.products (created_at DESC);

-- Wholesale
CREATE INDEX IF NOT EXISTS idx_wholesale_is_active ON public.wholesale_products (is_active);

-- Banners
CREATE INDEX IF NOT EXISTS idx_banners_is_active     ON public.hero_banners (is_active);
CREATE INDEX IF NOT EXISTS idx_banners_display_order ON public.hero_banners (display_order);

-- Orders
CREATE INDEX IF NOT EXISTS idx_orders_status     ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);

-- Customization pricing
CREATE INDEX IF NOT EXISTS idx_pricing_min_qty   ON public.customization_pricing (min_quantity);
CREATE INDEX IF NOT EXISTS idx_pricing_is_active ON public.customization_pricing (is_active);
`;

const STEP_5_STORAGE_POLICIES = `
-- Storage RLS for the media bucket
-- Public read
DROP POLICY IF EXISTS "media_public_select" ON storage.objects;
CREATE POLICY "media_public_select" ON storage.objects FOR SELECT USING (bucket_id = 'media');

-- Admin insert
DROP POLICY IF EXISTS "media_admin_insert" ON storage.objects;
CREATE POLICY "media_admin_insert" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'media' AND (
    auth.role() = 'service_role' OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
);

-- Admin update
DROP POLICY IF EXISTS "media_admin_update" ON storage.objects;
CREATE POLICY "media_admin_update" ON storage.objects FOR UPDATE USING (
  bucket_id = 'media' AND (
    auth.role() = 'service_role' OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
);

-- Admin delete
DROP POLICY IF EXISTS "media_admin_delete" ON storage.objects;
CREATE POLICY "media_admin_delete" ON storage.objects FOR DELETE USING (
  bucket_id = 'media' AND (
    auth.role() = 'service_role' OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
);
`;

// ── Auth: create admin user via Supabase Admin API ────────────────────────
function createAdminUser() {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      email: 'shoukathdiyan@gmail.com',
      password: 'cmrit@123',
      email_confirm: true,
    });
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path: `/v1/projects/${PROJECT_REF}/auth/users`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode === 422 || (parsed.msg && parsed.msg.includes('already been registered'))) {
            return resolve({ already_exists: true });
          }
          if (res.statusCode >= 200 && res.statusCode < 300) return resolve(parsed);
          reject(new Error(parsed.message || parsed.msg || data));
        } catch {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Get admin user ID ─────────────────────────────────────────────────────
function getAdminUserId() {
  return new Promise((resolve, reject) => {
    const email = 'shoukathdiyan@gmail.com';
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path: `/v1/projects/${PROJECT_REF}/auth/users?email=${encodeURIComponent(email)}`,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const users = parsed.users || [];
          const found = users.find(u => u.email === email);
          resolve(found ? found.id : null);
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

// ── Main ──────────────────────────────────────────────────────────────────
async function run() {
  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║        ALONA LABEL — Supabase Database Setup         ║');
  console.log('╚══════════════════════════════════════════════════════╝\n');
  console.log(`🔗  Project: ${PROJECT_REF}\n`);

  const steps = [
    { name: 'Creating tables', sql: STEP_1_TABLES },
    { name: 'Enabling Row Level Security', sql: STEP_2_RLS_ENABLE },
    { name: 'Creating RLS policies', sql: STEP_3_RLS_POLICIES },
    { name: 'Creating indexes', sql: STEP_4_INDEXES },
    { name: 'Creating storage policies', sql: STEP_5_STORAGE_POLICIES },
  ];

  let allOk = true;

  // Step 1–5: SQL migrations
  for (let i = 0; i < steps.length; i++) {
    const { name, sql } = steps[i];
    process.stdout.write(`  [${i + 1}/${steps.length + 3}] ${name}... `);
    try {
      await execSQL(sql);
      console.log('✅');
    } catch (err) {
      console.log('❌');
      console.error(`      Error: ${err.message}`);
      allOk = false;
    }
  }

  // Step 6: Create storage bucket
  process.stdout.write(`  [6/${steps.length + 3}] Creating "media" storage bucket... `);
  try {
    const result = await createBucket('media', true);
    if (result.already_exists) console.log('✅ (already exists)');
    else console.log('✅');
  } catch (err) {
    console.log('⚠️  ' + err.message);
  }

  // Step 7: Create admin user
  process.stdout.write(`  [7/${steps.length + 3}] Creating admin user (shoukathdiyan@gmail.com)... `);
  let adminUserId = null;
  try {
    const result = await createAdminUser();
    if (result.already_exists) {
      console.log('✅ (already exists)');
    } else {
      adminUserId = result.id;
      console.log('✅');
    }
  } catch (err) {
    console.log('⚠️  ' + err.message);
  }

  // Get user ID if not freshly created
  if (!adminUserId) {
    adminUserId = await getAdminUserId();
  }

  // Step 8: Upsert admin profile
  process.stdout.write(`  [8/${steps.length + 3}] Setting admin role in profiles... `);
  if (adminUserId) {
    try {
      await execSQL(`
        INSERT INTO public.profiles (id, email, role)
        VALUES ('${adminUserId}', 'shoukathdiyan@gmail.com', 'admin')
        ON CONFLICT (id) DO UPDATE SET role = 'admin', updated_at = now();
      `);
      console.log('✅');
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  } else {
    console.log('⚠️  Could not find user ID — profile may need manual role assignment');
  }

  // ── Verification ─────────────────────────────────────────────────────
  console.log('\n─── Verification ─────────────────────────────────────────\n');
  const tablesToCheck = [
    'products', 'wholesale_products', 'customization_products',
    'customization_pricing', 'hero_banners', 'site_content',
    'orders', 'profiles', 'settings', 'categories'
  ];

  for (const table of tablesToCheck) {
    process.stdout.write(`  Checking table "${table}"... `);
    try {
      const result = await execSQL(
        `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '${table}';`
      );
      const count = result?.[0]?.count || result?.rows?.[0]?.count || '0';
      if (String(count) === '1') console.log('✅ EXISTS');
      else console.log('❌ NOT FOUND');
    } catch (err) {
      console.log(`⚠️  ${err.message}`);
    }
  }

  // ── Summary ──────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════');
  if (allOk) {
    console.log('✅  Database setup complete!\n');
    console.log('   Next steps:');
    console.log('   1. Open http://localhost:3000/admin/login');
    console.log('   2. Login with: shoukathdiyan@gmail.com / cmrit@123');
    console.log('   3. Add your first products, hero banners and pricing');
  } else {
    console.log('⚠️   Setup completed with some errors — check above for details.\n');
    console.log('   You can safely re-run this script — it is idempotent.');
  }
  console.log('══════════════════════════════════════════════════════════\n');
}

run().catch(err => {
  console.error('\n❌  Fatal error:', err.message);
  process.exit(1);
});
