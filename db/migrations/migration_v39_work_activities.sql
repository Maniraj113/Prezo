-- migration_v39_work_activities.sql
-- Work activities (screen name "My days"): record what a person did on a day when it was not (only) visits: leave, meeting, training, admin work (managers).
-- Field work is NOT stored: a day with visits is field work by itself.
-- work_activity_types = the company's list (editable, no deployment). pay_factor is kept for a daily wage later; unused today.
-- work_activity_logs  = one row per person per date.
-- Rules (who may record or delete for whom) are enforced in the app server actions; RLS keeps each company apart.
-- Dev: NOT applied yet (approval pending). PRODUCTION: needs explicit written approval.

CREATE TABLE IF NOT EXISTS public.work_activity_types (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code               text NOT NULL,
  label              text NOT NULL,
  color              text NOT NULL DEFAULT '#94A3B8',
  counts_as_working_day boolean NOT NULL DEFAULT true,
  requires_note      boolean NOT NULL DEFAULT false,
  allowed_roles      text[],            -- NULL = everyone; otherwise only these roles can pick it
  pay_factor         numeric(4,2) NOT NULL DEFAULT 1,
  is_active          boolean NOT NULL DEFAULT true,
  sort_order         integer NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS public.work_activity_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id   uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  activity_date date NOT NULL,
  activity_type_id   uuid NOT NULL REFERENCES public.work_activity_types(id),
  note          text,
  recorded_by   uuid NOT NULL REFERENCES public.employees(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, activity_date)
);
CREATE INDEX IF NOT EXISTS idx_work_activity_logs_tenant_date ON public.work_activity_logs (tenant_id, activity_date);

ALTER TABLE public.work_activity_types   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_activity_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['work_activity_types','work_activity_logs'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS member_select ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS member_insert ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS member_update ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS member_delete ON public.%I', t);
    EXECUTE format('CREATE POLICY member_select ON public.%I FOR SELECT USING (tenant_id = (SELECT app_my_tenant_id()))', t);
    EXECUTE format('CREATE POLICY member_insert ON public.%I FOR INSERT WITH CHECK (tenant_id = (SELECT app_my_tenant_id()))', t);
    EXECUTE format('CREATE POLICY member_update ON public.%I FOR UPDATE USING (tenant_id = (SELECT app_my_tenant_id())) WITH CHECK (tenant_id = (SELECT app_my_tenant_id()))', t);
    EXECUTE format('CREATE POLICY member_delete ON public.%I FOR DELETE USING (tenant_id = (SELECT app_my_tenant_id()))', t);
  END LOOP;
END $$;

-- Starting list for every company that exists now (new companies get it from the app on first use)
INSERT INTO public.work_activity_types (tenant_id, code, label, color, counts_as_working_day, requires_note, allowed_roles, pay_factor, sort_order)
SELECT t.id, v.code, v.label, v.color, v.working, v.requires_note, v.roles, v.pay, v.ord
FROM public.tenants t
CROSS JOIN (VALUES
  ('leave',      'Leave',      '#FCA5A5', false, true,  NULL::text[],                             0, 1),
  ('meeting',    'Meeting',    '#93C5FD', true,  false, NULL::text[],                             1, 2),
  ('training',   'Training',   '#C4B5FD', true,  false, NULL::text[],                             1, 3),
  ('admin_work', 'Admin work', '#FDBA74', true,  false, ARRAY['area_manager','division_manager'], 1, 4),
  ('other',      'Other',      '#CBD5E1', true,  true,  NULL::text[],                             1, 5)
) AS v(code, label, color, working, requires_note, roles, pay, ord)
ON CONFLICT (tenant_id, code) DO NOTHING;

COMMENT ON TABLE public.work_activity_types   IS 'Company list of work activity types (leave, meeting, training, admin work, other). pay_factor is for a daily wage later.';
COMMENT ON TABLE public.work_activity_logs IS 'What a person did on a date besides visits. Field work is derived from visits, not stored here.';
NOTIFY pgrst, 'reload schema';
