-- =============================================================================
-- Migration v33: row level security lockdown (signed-out access removed)
-- =============================================================================
-- Why: every table allowed read/write to the `public` role, so anyone holding the
-- app's public (anon) key could read or change doctors, employees, visits and
-- sales through the Supabase REST API without signing in.
--
-- What:
--   1. public.app_my_tenant_id(): the tenant of the signed-in, ACTIVE, LINKED
--      employee (NULL for signed-out users, logins with no employee, inactive staff).
--   2. Every table's policies are replaced. Same commands as before per table,
--      but only for `authenticated` users whose row tenant matches their own.
--        employees, doctors, visits           SELECT INSERT UPDATE
--        sales_logs, daily_plans              SELECT INSERT UPDATE DELETE
--        products                             SELECT
--        doctor_commitment_logs               SELECT INSERT
--        stockists, secondary_sales           ALL
--        tenants, tenant_settings             SELECT (writes: service role only)
--        announcements                        SELECT active ones; admin/CEO ALL
--   3. Signed-out (anon) users lose table privileges and EXECUTE on the app's
--      report functions.
--
-- The service role (server-side admin client, scripts, migrations) bypasses RLS
-- and is unaffected.
--
-- DEPLOY ORDER: run ONLY after the app version that moves the pre-login employee
-- lookups to the server (login, signup, auth callback, session email fallback)
-- is live. Older versions read employees before sign-in and would fail.
-- Rollback: migration_v33_rls_lockdown_rollback.sql (restores the old policies).
-- =============================================================================

-- 1. Tenant of the signed-in active employee
CREATE OR REPLACE FUNCTION public.app_my_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.tenant_id
  FROM public.employees e
  WHERE e.auth_user_id = auth.uid() AND e.status = 'active'
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.app_is_admin_or_ceo()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.auth_user_id = auth.uid() AND e.status = 'active'
      AND e.role::text IN ('admin', 'ceo')
  )
$$;

REVOKE ALL ON FUNCTION public.app_my_tenant_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.app_is_admin_or_ceo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_my_tenant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_is_admin_or_ceo() TO authenticated, service_role;

-- 2. Replace all policies on the app tables
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('employees','doctors','visits','sales_logs','daily_plans','products',
                        'doctor_commitment_logs','stockists','secondary_sales','tenants',
                        'tenant_settings','announcements')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

DO $$
DECLARE
  t text;
  c text;
  spec jsonb := '{
    "employees": ["SELECT","INSERT","UPDATE"],
    "doctors": ["SELECT","INSERT","UPDATE"],
    "visits": ["SELECT","INSERT","UPDATE"],
    "sales_logs": ["SELECT","INSERT","UPDATE","DELETE"],
    "daily_plans": ["SELECT","INSERT","UPDATE","DELETE"],
    "products": ["SELECT"],
    "doctor_commitment_logs": ["SELECT","INSERT"],
    "stockists": ["SELECT","INSERT","UPDATE","DELETE"],
    "secondary_sales": ["SELECT","INSERT","UPDATE","DELETE"]
  }';
  pred text := 'tenant_id = (SELECT public.app_my_tenant_id())';
BEGIN
  FOR t IN SELECT jsonb_object_keys(spec) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOR c IN SELECT jsonb_array_elements_text(spec -> t) LOOP
      IF c = 'SELECT' OR c = 'DELETE' THEN
        EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO authenticated USING (%s)',
                       'member_' || lower(c), t, c, pred);
      ELSIF c = 'INSERT' THEN
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)',
                       'member_insert', t, pred);
      ELSE
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
                       'member_update', t, pred, pred);
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- Tenants and settings: read your own; writes only through the service role
CREATE POLICY member_select ON public.tenants
  FOR SELECT TO authenticated USING (id = (SELECT public.app_my_tenant_id()));
CREATE POLICY member_select ON public.tenant_settings
  FOR SELECT TO authenticated USING (tenant_id = (SELECT public.app_my_tenant_id()));

-- Announcements: everyone in the tenant sees active ones; admin/CEO manage all
-- (the admin "Division Manager reports" toggle is stored here as a row)
CREATE POLICY member_select_active ON public.announcements
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.app_my_tenant_id())
         AND is_active = true AND (expires_at IS NULL OR expires_at > now()));
CREATE POLICY admin_all ON public.announcements
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.app_my_tenant_id()) AND (SELECT public.app_is_admin_or_ceo()))
  WITH CHECK (tenant_id = (SELECT public.app_my_tenant_id()) AND (SELECT public.app_is_admin_or_ceo()));

-- 3. Signed-out users: no table access, no report functions
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND (p.proname LIKE 'app\_%' OR p.proname LIKE 'rpt\_%' OR p.proname = 'sync_visit_links')
      AND p.proname NOT IN ('app_my_tenant_id', 'app_is_admin_or_ceo')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END $$;
