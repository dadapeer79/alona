-- ============================================================================
-- ALONA LABEL — Complete Read-Only & Rollback-Safe Verification Queries
-- Target Project: nbwzzwpkusthdhogogqi
-- Note: Kept outside supabase/migrations/ so it is NEVER auto-executed by CLI.
--       Run sections selectively in Supabase Dashboard SQL Editor.
--       Contains ZERO INSERT/UPDATE/DELETE against managed auth.users
--       (real signup/login is verified exclusively via Supabase Auth & the app).
-- ============================================================================

-- ============================================================================
-- A. AUTH USERS, PROFILES & SCHEMA-COMPATIBLE CONTENT PRESERVATION CHECKS
-- ============================================================================
-- A.1 Summary counts, password vs OAuth-only breakdown, & bidirectional orphan check
SELECT
  (SELECT count(*) FROM auth.users) AS auth_user_count,
  (SELECT count(*) FROM auth.users WHERE NULLIF(encrypted_password, '') IS NOT NULL) AS password_account_count,
  (SELECT count(*) FROM auth.users WHERE NULLIF(encrypted_password, '') IS NULL) AS oauth_or_passwordless_count,
  (SELECT count(*) FROM public.profiles) AS profile_count,
  (SELECT count(*) FROM public.profiles WHERE role = 'admin' AND COALESCE(is_active, true) = true) AS active_admin_count,
  (SELECT count(*) FROM public.profiles WHERE role = 'customer') AS customer_count,
  (SELECT count(*) FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE p.id IS NULL) AS auth_users_missing_profile,
  (SELECT count(*) FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id WHERE u.id IS NULL) AS profiles_missing_auth_user;

-- A.2 Verify every existing profile matches its exact auth.users ID & email,
--     verify non-reversible password hash checksums without exposing hashes,
--     and allow OAuth-only accounts cleanly.
SELECT
  u.id AS user_id,
  u.email AS auth_email,
  p.email AS profile_email,
  (LOWER(TRIM(COALESCE(u.email, ''))) <> LOWER(TRIM(COALESCE(p.email, '')))) AS email_mismatch,
  p.role,
  COALESCE(u.raw_app_meta_data->>'provider', 'email') AS auth_provider,
  CASE
    WHEN NULLIF(u.encrypted_password, '') IS NOT NULL THEN 'password_present'
    WHEN COALESCE(u.raw_app_meta_data->>'provider', 'email') <> 'email' THEN 'oauth_only_valid'
    ELSE 'passwordless_check_provider'
  END AS credential_status,
  CASE
    WHEN NULLIF(u.encrypted_password, '') IS NOT NULL THEN md5(u.encrypted_password)
    ELSE NULL
  END AS non_reversible_pw_checksum,
  u.created_at AS auth_created_at,
  p.created_at AS profile_created_at
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
ORDER BY u.created_at ASC;

-- A.3 Schema-compatible core-field digests (safe across additive migrations & login timestamps)
--     Excludes volatile auth.users timestamps/last_sign_in_at and newly added nullable/default columns
--     so pre-migration, post-migration, and post-login comparisons compare preserved identity values only.
SELECT 'auth.users (core identity)' AS entity, count(*) AS row_count,
       COALESCE(md5(string_agg(jsonb_build_object(
         'id', t.id,
         'email', t.email,
         'has_pw', (NULLIF(t.encrypted_password, '') IS NOT NULL),
         'pw_md5', CASE WHEN NULLIF(t.encrypted_password, '') IS NOT NULL THEN md5(t.encrypted_password) ELSE NULL END,
         'created_at', t.created_at
       )::text, ',' ORDER BY t.id)), 'EMPTY') AS stable_core_digest
FROM auth.users t
UNION ALL
SELECT 'public.profiles (core identity)', count(*),
       COALESCE(md5(string_agg(jsonb_build_object(
         'id', t.id,
         'email', t.email,
         'role', t.role,
         'created_at', t.created_at
       )::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.profiles t
UNION ALL
SELECT 'public.settings (core config)', count(*),
       COALESCE(md5(string_agg(jsonb_build_object(
         'id', t.id,
         'whatsapp_number', t.whatsapp_number,
         'contact_email', t.contact_email,
         'store_address', t.store_address,
         'shipping_flat_rate', t.shipping_flat_rate,
         'free_shipping_threshold', t.free_shipping_threshold
       )::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.settings t
UNION ALL
SELECT 'public.hero_banners', count(*),
       COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'title', t.title, 'is_active', t.is_active)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.hero_banners t
UNION ALL
SELECT 'public.site_content', count(*),
       COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'section_key', t.section_key, 'text_content', t.text_content)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.site_content t
UNION ALL
SELECT 'public.newsletter_subscribers', count(*),
       COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'email', t.email, 'is_active', t.is_active)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.newsletter_subscribers t
UNION ALL
SELECT 'public.contact_messages', count(*),
       COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'name', t.name, 'email', t.email, 'message', t.message)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM public.contact_messages t
UNION ALL
SELECT 'storage.objects (media)', count(*),
       COALESCE(md5(string_agg(jsonb_build_object('id', t.id, 'bucket_id', t.bucket_id, 'name', t.name)::text, ',' ORDER BY t.id)), 'EMPTY')
FROM storage.objects t;

-- A.4 Verify preserved platform settings rows ('global', 'main')
SELECT id, whatsapp_number, contact_email, store_address, shipping_flat_rate, free_shipping_threshold
FROM public.settings
ORDER BY id;

-- ============================================================================
-- B. ADMIN AUTHORIZATION, SIGNUP TRIGGER & SECURITY DEFINER AUDIT
-- ============================================================================
-- B.1 Inspect ALL SECURITY DEFINER functions and protect_profile_role() in public schema
SELECT
  p.proname AS function_name,
  r.rolname AS owner_role,
  p.provolatile AS volatility,
  p.prosecdef AS is_security_definer,
  p.proconfig AS config_settings,
  p.proacl::text AS acl_raw
FROM pg_proc p
JOIN pg_roles r ON r.oid = p.proowner
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.prosecdef = true OR p.proname IN ('is_admin', 'protect_profile_role', 'handle_new_user'))
ORDER BY p.proname;

-- B.2 Inspect exact live definition of handle_new_user(), is_admin(), and protect_profile_role()
SELECT p.proname, pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('handle_new_user', 'is_admin', 'protect_profile_role')
ORDER BY p.proname;

-- B.3 Inspect EXECUTE privileges INCLUDING PUBLIC on public security functions
SELECT
  routine_name,
  grantee,
  privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND routine_name IN ('is_admin', 'protect_profile_role', 'handle_new_user')
ORDER BY routine_name, grantee;

-- B.4 Verify triggers enabled across public tables AND auth.users
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  tr.tgname AS trigger_name,
  tr.tgenabled,
  pg_get_triggerdef(tr.oid) AS trigger_definition
FROM pg_trigger tr
JOIN pg_class c ON c.oid = tr.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'auth')
  AND NOT tr.tgisinternal
ORDER BY n.nspname, c.relname, tr.tgname;

-- B.5 ROLLBACK-ONLY AUTHORIZATION & PRIVILEGE SIMULATION
--     Tests is_admin(), role escalation block, is_active tampering block, and
--     seller_applications direct INSERT denial without touching auth.users.
-- Replace <ADMIN_UUID> and <CUSTOMER_UUID> with real IDs from Query A.2 before executing manually.
/*
BEGIN;
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claim.role = 'authenticated';
  SET LOCAL request.jwt.claim.sub = '<ADMIN_UUID>';
  SELECT public.is_admin() AS admin_check_expected_true;

  SET LOCAL request.jwt.claim.sub = '<CUSTOMER_UUID>';
  SELECT public.is_admin() AS customer_check_expected_false;

  DO $$
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = auth.uid();
    RAISE EXCEPTION 'SECURITY FAILURE: Customer self-promotion succeeded!';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Customer role escalation blocked with SQLSTATE 42501';
  END $$;

  DO $$
  BEGIN
    UPDATE public.profiles SET is_active = false WHERE id = auth.uid();
    RAISE EXCEPTION 'SECURITY FAILURE: Customer is_active modification succeeded!';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Customer is_active tampering blocked with SQLSTATE 42501';
  END $$;

  DO $$
  BEGIN
    INSERT INTO public.seller_applications (application_ref, owner_name, mobile, email, store_name, business_address, city, state)
    VALUES ('APP-PROBE-AUTH', 'Test', '9999999999', 'test@example.com', 'Test Store', 'Addr', 'City', 'State');
    RAISE EXCEPTION 'SECURITY FAILURE: Authenticated direct INSERT on seller_applications succeeded!';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Authenticated direct INSERT on seller_applications blocked with 42501';
  END $$;

  SET LOCAL ROLE anon;
  SET LOCAL request.jwt.claim.role = 'anon';
  SELECT public.is_admin() AS anon_check_expected_false;

  DO $$
  BEGIN
    INSERT INTO public.seller_applications (application_ref, owner_name, mobile, email, store_name, business_address, city, state)
    VALUES ('APP-PROBE-ANON', 'Test', '9999999999', 'test@example.com', 'Test Store', 'Addr', 'City', 'State');
    RAISE EXCEPTION 'SECURITY FAILURE: Anon direct INSERT on seller_applications succeeded!';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Anon direct INSERT on seller_applications blocked with 42501';
  END $$;
ROLLBACK;
*/

-- ============================================================================
-- C. PRODUCTION SCHEMA, LEGACY COLUMNS, RLS, FORCE RLS, GRANTS & DEFAULT PRIVS
-- ============================================================================
-- C.0 Live column & constraint inventory across key existing/new public tables
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'categories', 'products', 'wholesale_products',
    'customization_products', 'customization_pricing', 'customization_posts',
    'coupons', 'orders', 'reviews', 'settings', 'sellers', 'stores', 'seller_applications'
  )
ORDER BY table_name, ordinal_position;

SELECT
  c.conrelid::regclass AS table_name,
  c.conname AS constraint_name,
  c.contype AS constraint_type,
  pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class cl ON cl.oid = c.conrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public'
ORDER BY table_name, constraint_name;

-- C.1 Confirm RLS, FORCE RLS, table owner & owner BYPASSRLS across ALL public tables
SELECT
  t.tablename,
  t.tableowner,
  r.rolbypassrls AS owner_bypasses_rls,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls_enabled
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname
LEFT JOIN pg_roles r ON r.rolname = t.tableowner
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

-- C.2 Inspect every RLS policy across all public tables
SELECT
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- C.3 Verify zero 'store_id IS NULL' bypasses survive in public policies (expect 0 rows)
SELECT
  tablename,
  policyname,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (qual ILIKE '%store_id IS NULL%' OR with_check ILIKE '%store_id IS NULL%');

-- C.4 Effective privilege matrix per public table (explicit grants + role/PUBLIC resolution)
SELECT
  t.tablename AS table_name,
  has_table_privilege('public', format('public.%I', t.tablename), 'SELECT')          AS public_select,
  has_table_privilege('anon', format('public.%I', t.tablename), 'SELECT')            AS anon_select,
  has_table_privilege('anon', format('public.%I', t.tablename), 'INSERT')            AS anon_insert,
  has_table_privilege('authenticated', format('public.%I', t.tablename), 'SELECT')   AS auth_select,
  has_table_privilege('authenticated', format('public.%I', t.tablename), 'INSERT')   AS auth_insert,
  has_table_privilege('authenticated', format('public.%I', t.tablename), 'UPDATE')   AS auth_update,
  has_table_privilege('authenticated', format('public.%I', t.tablename), 'DELETE')   AS auth_delete,
  has_table_privilege('service_role', format('public.%I', t.tablename), 'SELECT')    AS service_select
FROM pg_tables t
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

-- C.5 Assert ZERO anon or PUBLIC effective privileges remain on sensitive tables (expect 0 rows)
SELECT
  t.tablename AS sensitive_table,
  g.grantee,
  g.privilege_type
FROM pg_tables t
JOIN information_schema.role_table_grants g
  ON g.table_schema = t.schemaname AND g.table_name = t.tablename
WHERE t.schemaname = 'public'
  AND g.grantee IN ('PUBLIC', 'anon')
  AND t.tablename IN (
    'profiles',
    'sellers',
    'seller_applications',
    'seller_payments',
    'admin_audit_logs',
    'orders',
    'quotations',
    'customer_enquiries',
    'whatsapp_conversations',
    'whatsapp_messages',
    'whatsapp_webhook_events',
    'settings'
  )
ORDER BY t.tablename, g.grantee, g.privilege_type;

-- C.6 Audit public schema privileges (expect anon/authenticated/PUBLIC CREATE = false)
SELECT
  has_schema_privilege('anon', 'public', 'USAGE')            AS anon_schema_usage,
  has_schema_privilege('anon', 'public', 'CREATE')           AS anon_schema_create_expected_false,
  has_schema_privilege('authenticated', 'public', 'USAGE')   AS auth_schema_usage,
  has_schema_privilege('authenticated', 'public', 'CREATE')  AS auth_schema_create_expected_false,
  has_schema_privilege('public', 'public', 'CREATE')         AS public_role_create_expected_false;

-- C.7 Audit sequences, sequence privileges, and pg_default_acl in schema public
SELECT
  sequence_schema,
  sequence_name,
  data_type
FROM information_schema.sequences
WHERE sequence_schema = 'public'
ORDER BY sequence_name;

SELECT
  object_schema,
  object_name,
  grantee,
  privilege_type
FROM information_schema.role_usage_grants
WHERE object_schema = 'public'
  AND object_type = 'SEQUENCE'
ORDER BY object_name, grantee;

SELECT
  r.rolname AS grantor_role,
  n.nspname AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl::text AS default_acl
FROM pg_default_acl d
JOIN pg_roles r ON r.oid = d.defaclrole
LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY grantor_role, object_type;

-- C.8 Inspect all views in schema public (check security_invoker / owner bypass risk)
SELECT
  v.schemaname,
  v.viewname,
  v.viewowner,
  c.reloptions
FROM pg_views v
JOIN pg_class c ON c.relname = v.viewname
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = v.schemaname
WHERE v.schemaname = 'public'
ORDER BY v.viewname;

-- ============================================================================
-- D. LEGACY CATALOGUE VISIBILITY DIAGNOSTIC (Read-Only; Post-Foundation)
-- ============================================================================
SELECT
  (SELECT count(*) FROM public.products WHERE store_id IS NULL)              AS products_missing_store,
  (SELECT count(*) FROM public.wholesale_products WHERE store_id IS NULL)    AS wholesale_missing_store,
  (SELECT count(*) FROM public.customization_products WHERE store_id IS NULL) AS cust_products_missing_store,
  (SELECT count(*) FROM public.customization_pricing WHERE store_id IS NULL) AS cust_pricing_missing_store,
  (SELECT count(*) FROM public.customization_posts WHERE store_id IS NULL)   AS cust_posts_missing_store,
  (SELECT count(*) FROM public.coupons WHERE store_id IS NULL)               AS coupons_missing_store;

-- ============================================================================
-- E. STORES, CATEGORIES, MARKETPLACE SEEDS & STORAGE PRESERVATION (Read-Only)
-- ============================================================================
SELECT s.store_code, s.slug, s.name, s.is_alona_official, s.is_verified, s.status, sel.seller_code, sel.status AS seller_status
FROM public.stores s
LEFT JOIN public.sellers sel ON sel.id = s.seller_id
ORDER BY s.manual_rank ASC;

SELECT slug, name, scope, visible, is_featured, display_order
FROM public.categories
ORDER BY display_order ASC, slug ASC;

SELECT slug, city, state, country, is_serviceable, is_featured, display_order
FROM public.marketplace_locations
ORDER BY display_order ASC;

SELECT
  (SELECT count(*) FROM public.products) AS products_remaining,
  (SELECT count(*) FROM public.wholesale_products) AS wholesale_remaining,
  (SELECT count(*) FROM public.customization_products) AS cust_products_remaining,
  (SELECT count(*) FROM public.customization_pricing) AS cust_pricing_remaining,
  (SELECT count(*) FROM public.customization_posts) AS cust_posts_remaining,
  (SELECT count(*) FROM public.coupons) AS coupons_remaining,
  (SELECT count(*) FROM public.orders) AS orders_remaining,
  (SELECT count(*) FROM public.reviews) AS reviews_remaining;

-- Storage buckets, object preservation & storage RLS policies
SELECT id, name, public, created_at
FROM storage.buckets
ORDER BY id;

SELECT
  bucket_id,
  count(*) AS object_count
FROM storage.objects
GROUP BY bucket_id
ORDER BY bucket_id;

SELECT
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
ORDER BY policyname;
