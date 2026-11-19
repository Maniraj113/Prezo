-- =============================================================================
-- ROLLBACK for v33 (production): restores the policies and grants that were in
-- place before the lockdown (captured from production on 2026-11-09).
-- Use only if the app misbehaves after v33. Data is not touched.
-- =============================================================================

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

CREATE POLICY "Allow delete for admin/ceo" ON public.announcements FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM employees WHERE employees.auth_user_id = auth.uid() AND employees.role = ANY (ARRAY['admin'::user_role, 'ceo'::user_role])));
CREATE POLICY "Allow public read-access for active announcements" ON public.announcements FOR SELECT TO public
  USING (is_active = true AND (expires_at IS NULL OR expires_at > now()));
CREATE POLICY "Allow write-access for admin/ceo" ON public.announcements FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM employees WHERE employees.auth_user_id = auth.uid() AND employees.role = ANY (ARRAY['admin'::user_role, 'ceo'::user_role])));

CREATE POLICY "Delete daily plans" ON public.daily_plans FOR DELETE TO public USING (true);
CREATE POLICY "Insert daily plans" ON public.daily_plans FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Select daily plans" ON public.daily_plans FOR SELECT TO public USING (true);
CREATE POLICY "Update daily plans" ON public.daily_plans FOR UPDATE TO public USING (true);

CREATE POLICY "Authenticated users can insert commitment logs" ON public.doctor_commitment_logs FOR INSERT TO public WITH CHECK (auth.role() = 'authenticated'::text);
CREATE POLICY "Authenticated users can read commitment logs" ON public.doctor_commitment_logs FOR SELECT TO public USING (auth.role() = 'authenticated'::text);

CREATE POLICY "Enable insert for all doctors" ON public.doctors FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Enable update for all doctors" ON public.doctors FOR UPDATE TO public USING (true);
CREATE POLICY "Public Read Doctors" ON public.doctors FOR SELECT TO public USING (true);

CREATE POLICY "Enable insert for all employees" ON public.employees FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Enable update for all employees" ON public.employees FOR UPDATE TO public USING (true);
CREATE POLICY "Public Read Employees" ON public.employees FOR SELECT TO public USING (true);

CREATE POLICY "Public Read Products" ON public.products FOR SELECT TO public USING (true);

CREATE POLICY "Enable delete for all sales logs" ON public.sales_logs FOR DELETE TO public USING (true);
CREATE POLICY "Enable insert for all sales logs" ON public.sales_logs FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Enable update for all sales logs" ON public.sales_logs FOR UPDATE TO public USING (true);
CREATE POLICY "Public Read Sales Logs" ON public.sales_logs FOR SELECT TO public USING (true);

CREATE POLICY allow_authenticated_secondary_sales ON public.secondary_sales FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY allow_authenticated_stockists ON public.stockists FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY allow_authenticated_tenant_settings ON public.tenant_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY allow_authenticated_tenants ON public.tenants FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Enable insert for all visits" ON public.visits FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Enable update for all visits" ON public.visits FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Visits" ON public.visits FOR SELECT TO public USING (true);

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon;
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND (p.proname LIKE 'app\_%' OR p.proname LIKE 'rpt\_%' OR p.proname = 'sync_visit_links')
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC, anon', f.sig);
  END LOOP;
END $$;
