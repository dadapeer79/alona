# ALONA LABEL — Final Multi-Store Upgrade Backup, Execution & Recovery Plan

**Supabase Project:** `nbwzzwpkusthdhogogqi` (`https://nbwzzwpkusthdhogogqi.supabase.co`)  
**Already Applied Prerequisite (Verified in Project History):**
- [20261206000001_settings_security_hardening.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261206000001_settings_security_hardening.sql) *(Already executed on live project; verify read-only before running pending scripts)*

**Pending Release SQL Files (Exact Order):**
1. [20261206000002_multistore_phase1_foundation.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261206000002_multistore_phase1_foundation.sql) *(DDL, security hardening, `orders` constraint compatibility & official store/taxonomy seed — preserves existing `products` & zero row deletion)*
2. [20261207000001_stores_website_url.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261207000001_stores_website_url.sql) *(Additive `stores.website_url TEXT` column for Store Manager UI)*
3. [INTENTIONAL_ALONA_PRODUCT_ASSIGNMENT.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/INTENTIONAL_ALONA_PRODUCT_ASSIGNMENT.sql) *(Optional post-migration reviewed UUID assignment template for legacy ALONA products; blocked until UUIDs populated)*
4. [PRE_CLEANUP_INSPECTION_REPORT.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/PRE_CLEANUP_INSPECTION_REPORT.sql) *(Read-only 15-target inspection, legacy visibility report & baseline digests)*
5. [20261206000003_test_catalogue_cleanup.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/20261206000003_test_catalogue_cleanup.sql) *(Disjoint delete/keep ID + deterministic MD5 locked precision deletion)*
6. [MULTISTORE_VERIFICATION_QUERIES.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/MULTISTORE_VERIFICATION_QUERIES.sql) *(Read-only & rollback-safe audit suite; zero direct writes to `auth.users`)*

---

## 1. Mandatory Pre-Execution Backups

Create logical backups BEFORE running any SQL, and confirm a recent snapshot / PITR restore point in **Supabase Dashboard → Database → Backups**:

```bash
npx supabase link --project-ref nbwzzwpkusthdhogogqi
npx supabase db dump --linked -f backups/pre_upgrade_schema.sql
npx supabase db dump --linked --data-only -f backups/pre_upgrade_data.sql
```

---

## 2. Exact Ordered Execution Plan (Supabase SQL Editor + Coordinated Release)

1. **Step 1 — Capture Pre-Upgrade Baseline & Live Schema Audit (Read-Only):**
   - Run Sections `A.1`–`A.4`, `B.1`–`B.4`, `C.0`–`C.8` (note `store_id` queries in `D` require Step 3 first), and storage queries (`E`) of [MULTISTORE_VERIFICATION_QUERIES.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/MULTISTORE_VERIFICATION_QUERIES.sql).
   - Record auth counts (including OAuth-only vs password accounts), non-reversible `pw_md5` checksums, `handle_new_user()` live SQL definition, triggers across `public`/`auth`, function owners, `pg_default_acl`, and `A.3` schema-compatible core-field digests.
2. **Step 2 — Verify Complete Application Release Readiness (No Partial/Incompatible Pre-Deploy):**
   - Do **not** deploy incomplete code or deploy `stores`-dependent Phase 1 API routes onto the pre-migration database without expecting `503`/empty catalogue responses (`lib/supabaseAdmin.js` `getActiveStores()` queries `public.stores`, which is created in `20261206000002`).
   - Verify the complete Phase 1 application build locally first and stage the release for a brief coordinated maintenance window so the database foundation migration and compatible API deployment land together with zero prolonged outage and zero legacy `supabaseAdmin` bypass exposure.
3. **Step 3 — Execute Pending Schema Migrations (Inside Coordinated Window):**
   - Execute ONLY the pending schema migrations in exact order:
     1. [20261206000002_multistore_phase1_foundation.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261206000002_multistore_phase1_foundation.sql)
     2. [20261207000001_stores_website_url.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/supabase/migrations/20261207000001_stores_website_url.sql)
   - Immediately publish the complete, verified Next.js build once both migrations commit cleanly.
4. **Step 4 — Post-Foundation & Real Auth Verification:**
   - Run Sections `A.1`–`A.4`, `B.1`–`B.4`, `C.0`–`C.8`, `D`, and `E` of [MULTISTORE_VERIFICATION_QUERIES.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/MULTISTORE_VERIFICATION_QUERIES.sql).
   - Compare `A.3` core-field digests against Step 1 (unaffected by legitimate additive Phase 1 columns or login timestamp updates).
   - Perform real signup/login verification (admin, existing email/password customer, and OAuth-only customer if applicable) strictly through the live Next.js app and Supabase Auth—**never** insert synthetic rows directly into `auth.users`.
5. **Step 5 — Execute Pre-Cleanup Inspection Report (Read-Only):**
   - Run [PRE_CLEANUP_INSPECTION_REPORT.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/PRE_CLEANUP_INSPECTION_REPORT.sql).
   - Review every row in Section 2 across all 15 candidate tables (`whatsapp_*`, `featured_promotions`, `reviews`, `orders`, `quotations`, `customer_enquiries`, `coupons`, `wholesale_products`, `customization_*`, `products`, non-official `categories`) and classify every UUID into `delete_ids` vs `keep_ids` (preserving any genuine customer orders/reviews/enquiries).
   - Confirm Section 5 shows zero transitive `ON DELETE CASCADE` paths to protected tables and zero unexpected `DELETE` triggers.
6. **Step 6 — Execute Locked Cleanup Migration (Only After Manual Approval):**
   - Populate all 60 lock variables (`v_delete_ids_*`, `v_keep_ids_*`, `v_table_digest_*`, `v_keep_digest_*`) across all 15 targets in [20261206000003_test_catalogue_cleanup.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/20261206000003_test_catalogue_cleanup.sql).
   - Execute inside `BEGIN; ... COMMIT;`. Concurrent mutations are blocked via `SHARE ROW EXCLUSIVE` table locks; any unreviewed change, overlapping ID, cascade risk, `DELETE` trigger, or kept-row/protected digest mismatch rolls back the entire transaction.
7. **Step 7 — Post-Cleanup Final Verification:**
   - Re-run Sections `A`, `C.5`, and `E` of [MULTISTORE_VERIFICATION_QUERIES.sql](file:///c:/projects%20final/MY%20WEB/luxe-fashion/frontend/docs/MULTISTORE_VERIFICATION_QUERIES.sql) and verify kept rows, `A.3` core digests, `SEL-ALONA`/`STR-ALONA`, 9 categories, 6 locations, and `storage.objects` match verbatim.

---

## 3. Rollback & Recovery Procedures

- **Abort / Failure Mid-Migration:** Both migrations execute atomically (`BEGIN; ... COMMIT;`). Any error leaves zero partial changes.
- **Recovering Deleted Catalogue Rows After `20261206000003`:** Restore selectively from `backups/pre_upgrade_data.sql` (`products`, `reviews`, `orders`, `coupons`, `wholesale_products`, `customization_*`) without modifying `auth.users`, `public.profiles`, `public.settings`, or `storage.objects`.
- **Full Emergency Revert:** Restore `backups/pre_upgrade_schema.sql` + `backups/pre_upgrade_data.sql` (or Supabase Dashboard PITR snapshot) and revert the Vercel deployment.
- **Storage Media:** Neither SQL file deletes `storage.objects` or modifies `storage.buckets`.
