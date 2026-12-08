# ALONA LABEL — Multi-Store Marketplace Schema Architecture

This document defines the clean multi-store marketplace database foundation for project `nbwzzwpkusthdhogogqi`, established locally by:
- [20261206000002_multistore_phase1_foundation.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261206000002_multistore_phase1_foundation.sql) (Schema, security hardening, RLS, and official ALONA LABEL seed)
- [20261206000003_test_catalogue_cleanup.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/20261206000003_test_catalogue_cleanup.sql) (Locked, ID-and-digest verified removal of approved test catalogue records)
- [PRE_CLEANUP_INSPECTION_REPORT.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/PRE_CLEANUP_INSPECTION_REPORT.sql) (Read-only baseline inspection report across all 15 cleanup targets and legacy visibility gaps)
- [](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/MULTISTORE_VERIFICATION_QUERIES.sql) (Read-only and rollback-safe live database audit suite)

---

## 1. Preserved Existing Entities (Zero Row Loss or Credential Mutation)

| Entity | Preservation Policy | Security & RLS |
|---|---|---|
| `auth.users` | **Untouched.** Zero `DELETE`, `TRUNCATE`, `UPDATE`, or password/credential resets. | Core Supabase Auth (`on_auth_user_created` -> `handle_new_user()` preserved). |
| `public.profiles` | **Untouched rows, IDs & fields.** Defensive `ADD COLUMN IF NOT EXISTS name, is_active`. | `REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT SELECT, INSERT, UPDATE TO authenticated;`. `trg_protect_profile_role` (`SECURITY INVOKER`) prevents non-admin `role`, `is_active`, and `id` tampering while remaining compatible with `handle_new_user()` signups/OAuth updates. |
| `public.settings` | **Untouched rows.** Preserves `'global'` and `'main'`; extended additively with marketplace config columns. | `REVOKE ALL FROM PUBLIC, anon;` + admin-only RLS (`20261206000001`). Storefront reads public fields via `GET /api/settings/public`. |
| `public.hero_banners` | **Preserved** for homepage SSR. | Active banners public `SELECT`; admin `ALL`. |
| `public.site_content` | **Preserved** for announcement bar & CMS copy. | Public `SELECT`; admin `ALL`. |
| `public.newsletter_subscribers` | **Preserved.** | Admin-only read; public opt-in via server API. |
| `public.contact_messages` | **Preserved.** | Submitted via `/api/contact`; admin-only read. |
| `storage.objects` (`media` bucket) | **Untouched.** Zero Storage files deleted automatically. | Private listing (`media_admin_list`); public media URLs unaffected. |

---

## 2. Extended Marketplace Tables (Strict Active-Store Visibility)

All 6 public catalogue/promo tables require **both** `store_id IS NOT NULL` and an `EXISTS` match against `public.stores` with `status = 'active'`. Zero `store_id IS NULL` visibility bypasses exist.

| Table | Multi-Store Extensions | Public Visibility & Cleanup Policy |
|---|---|---|
| `public.categories` | Added `description`, `visible`, `display_order` (defensive), `parent_id`, `scope` (`CHECK` `'all'`/`'retail'`/`'wholesale'`/`'customization'`), `is_featured`. Seeded with 9 clean taxonomy categories (including `mens-tops` & `womens-tops`). | Public `SELECT` where `visible = true`. Only explicitly approved non-official categories outside the 9 official slugs can be removed in `20261206000003`. |
| `public.products` | Defensive `stock`, `total_stock`, `stock_status`, `sizes`, `colors`; added `store_id` (`ON DELETE RESTRICT`), `category_id`, `price_unit`, `fabric`, `gsm`, `moq`, `is_customizable`, `customization_options`, `publication_status` (`CHECK`), `is_sponsored`, `rank_score`. | Public `SELECT` requires `is_active = true`, `COALESCE(publication_status, 'published') = 'published'`, `store_id IS NOT NULL`, and active store. |
| `public.wholesale_products` | Defensive `description`, `stock`, `sizes`, `colors`, `images`; added `store_id`, `category_id`, `fabric`, `gsm`, `price_tiers`, `sample_work_urls`, `publication_status` (`CHECK`). | Strict active-store & published `SELECT`. |
| `public.customization_products`, `customization_pricing`, `customization_posts` | Defensive `base_price`, `available_sizes`, `available_colors`, `images`; added `store_id`, `category_id`/`print_type`, `fabric`, `gsm`, `moq`, `publication_status` (`CHECK`). | Strict active-store (& published where applicable) `SELECT`. |
| `public.coupons` | Added `store_id` (`ON DELETE RESTRICT`). | Strict `is_active = true`, `store_id IS NOT NULL`, and active store `SELECT`. |
| `public.orders` | Defensive `user_id`; added `store_id`, `enquiry_id`, `quotation_id`, `customization_notes`, `source`, `whatsapp_notified_at`. | Customers read own orders (`auth.uid() = user_id`); direct `anon`/`authenticated` `INSERT` denied (`POST /api/orders` validates server-side via `service_role`). |
| `public.reviews` | Preserved (`product_id ON DELETE CASCADE`, `user_id ON DELETE SET NULL`). | Public reads `is_approved = true`. |

---

## 3. New Multi-Store Governance, Enquiry, Promotion & WhatsApp Tables

All new tables enable RLS and run `REVOKE ALL FROM PUBLIC, anon, authenticated` before least-privilege grants.

| Table | Access Model | Purpose |
|---|---|---|
| `public.sellers` | **Admin/Server Only** (`REVOKE ALL` from `PUBLIC, anon`) | Private seller identity, business address, GSTIN, mobile, email (never exposed publicly). `SEL-ALONA` seeded (`approved`). |
| `public.stores` | Public `SELECT` (`status = 'active'`); Admin `ALL` | Public store profile (`store_code`, `slug`, `name`, `website_url`, badges, `manual_rank`, `rank_score`). `stores_priority_check` enforces Priority 1 exclusively for `is_alona_official = true` and `manual_rank >= 2` for partner stores. `STR-ALONA` (`alona-label`) seeded with split conflict protection. |
| `public.seller_applications` | **Admin/Server Only** (`INSERT` via `service_role` API only; direct `anon`/`authenticated` `INSERT` revoked; Admin `SELECT`/`UPDATE`/`DELETE`) | "Become a Seller" submissions (`AL-APP-XXXX`). Prevents direct anonymous table abuse/flooding. |
| `public.marketplace_locations` | Public `SELECT` (`is_serviceable = true`); Admin `ALL` | Curated Indian hubs (Bengaluru, Mumbai, New Delhi, Tiruppur, Surat, Hyderabad seeded). |
| `public.customer_enquiries` | Customer `SELECT` own (`auth.uid() = user_id`); `service_role` writes; Admin `ALL` | Centralized ALONA WhatsApp & web enquiry tracking. |
| `public.quotations` | Customer `SELECT` own where `status <> 'draft'`; `service_role` writes; Admin `ALL` | Custom/wholesale quotes (`AL-QUO-XXXX`) convertible to orders. |
| `public.featured_promotions` | Public `SELECT` active non-expired placements validated against active store & published active product (no `store_id IS NULL` bypass); Admin `ALL` | Sponsored storefront/category/search placements with fee & window checks. |
| `public.seller_payments` | **Admin/Server Only** (`REVOKE ALL` from `PUBLIC, anon`) | Registration, promotion, subscription, and settlement audit records. |
| `public.whatsapp_conversations`, `whatsapp_messages`, `whatsapp_webhook_events` | **Admin/Server Only** (`REVOKE ALL` from `PUBLIC, anon`) | Central ALONA WhatsApp thread state, delivery tracking, and idempotent webhook logs. |
| `public.admin_audit_logs` | **Admin/Server Only** (`REVOKE ALL` from `PUBLIC, anon`) | Immutable audit trail of admin actions (`SELECT`/`INSERT` for verified admins via `is_admin()`). |

---

## 4. Legacy Data Compatibility & Required Server API Architecture

### Frontend & Legacy RLS Impact (Requirement C)
- Removing `store_id IS NULL` bypasses hides any legacy row in `products`, `wholesale_products`, `customization_products`, `customization_pricing`, `customization_posts`, or `coupons` that has `store_id IS NULL`, `publication_status <> 'published'`, `is_active = false`, or points to a non-`'active'` store.
- Client/SSR queries in `pages/index.js`, `pages/shop.js`, `pages/product/[slug].js`, `pages/wholesale.js`, and `pages/customization.js` will cleanly return **0 rows** for hidden/unassigned legacy items without throwing schema errors.
- Admin browser pages (`pages/admin/products.js`, `pages/admin/wholesale.js`, `pages/admin/customization.js`, `pages/admin/content.js`) must explicitly assign an active `store_id` on new records once multi-store UI updates ship, or newly created items with `store_id IS NULL` will remain hidden from public visitors.
- `PRE_CLEANUP_INSPECTION_REPORT.sql` (Section 3) and `MULTISTORE_VERIFICATION_QUERIES.sql` (Section D) identify every unassigned, unpublished, or inactive-store legacy item without silently deleting or reassigning them.

### API Deployment & Service-Role Isolation (Requirements D & Release Safety)
- **`frontend/lib/supabaseAdmin.js`** enforces a browser guard (`typeof window !== 'undefined'` throws) so `SUPABASE_SERVICE_ROLE_KEY` is strictly isolated to server-side Next.js API routes.
- **API & Schema Sequencing:** Updated Phase 1 routes (`pages/api/products/index.js`, `pages/api/products/[slug].js`, `pages/api/coupons/validate.js`, `pages/api/orders/index.js`) call `getActiveStores()` in `lib/supabaseAdmin.js`, which queries `public.stores`. Therefore, deploying those routes *before* `20261206000002` creates `public.stores` causes fail-closed `0 products` / `503 Store verification is currently unavailable` responses until `20261206000002` executes, whereas leaving old `main` `supabaseAdmin` routes active *after* `20261206000002` exposes unassigned legacy rows until Vercel finishes deploying. Stage the complete, tested Phase 1 app build and run `20261206000002` + the production deploy together inside a brief coordinated maintenance window (no partial/incomplete deploys).
- **Seller Application Intake:** Because `anon` and `authenticated` have zero `INSERT` privilege on `public.seller_applications`, onboarding submissions **must** go through a trusted server-side API route (e.g., `POST /api/seller-applications`) using `supabaseAdmin` (`service_role`) with server-side validation, spam/rate limiting, and forced initial status (`pending_verification`). Private contact columns (`sellers.phone`, `sellers.email`, `seller_applications.mobile`, `seller_applications.email`) must never be returned by public APIs.
- **Preserved Cleanup Safeguards:** `20261206000003_test_catalogue_cleanup.sql` enforces `SHARE ROW EXCLUSIVE` table locks, transitive `ON DELETE CASCADE` & `DELETE` trigger checks, and disjoint `(v_delete_ids_*, v_keep_ids_*)` + table/keep MD5 digest verification across all 15 deletion targets so genuine customer records are never silently wiped.
