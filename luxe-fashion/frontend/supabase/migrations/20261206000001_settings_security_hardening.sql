-- ============================================================================
-- Migration: Harden public.settings RLS & Permissions
-- Purpose:
--   1. Remove unrestricted anonymous/public SELECT policies on public.settings.
--   2. Restrict direct PostgREST access on public.settings to verified admins only.
--   3. Keep existing settings rows (including 'global' and legacy 'main') intact.
--   4. Storefront reads whatsapp_number exclusively through /api/settings/public
--      (server-side service_role access returning only { whatsapp_number }).
-- ============================================================================

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Drop all current and historical permissive/admin policy names on public.settings
DROP POLICY IF EXISTS "Public can view settings" ON public.settings;
DROP POLICY IF EXISTS "settings_select_all" ON public.settings;
DROP POLICY IF EXISTS "Admins full access settings" ON public.settings;
DROP POLICY IF EXISTS "Admin full access settings" ON public.settings;
DROP POLICY IF EXISTS "Admins can modify settings" ON public.settings;
DROP POLICY IF EXISTS "settings_admin_all" ON public.settings;

-- Revoke direct anonymous table access while keeping authenticated/service_role functional
REVOKE ALL ON public.settings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;

-- Admin-only policy for direct Supabase queries (SELECT, INSERT, UPDATE, DELETE)
CREATE POLICY "Admins full access settings"
  ON public.settings
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
