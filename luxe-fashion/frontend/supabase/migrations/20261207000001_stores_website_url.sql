-- ============================================================================
-- Migration: 20261207000001_stores_website_url.sql
-- Purpose:   Additive website_url column on public.stores for Store Manager UI
-- Dependency: Requires 20261206000002_multistore_phase1_foundation.sql
-- Safety:    Idempotent DDL only; zero row mutation or data deletion.
-- ============================================================================

BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS website_url TEXT;

COMMIT;

