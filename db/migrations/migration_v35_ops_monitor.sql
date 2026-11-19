-- =============================================================================
-- Migration v35: Ops Monitor (one call for activity + data integrity checks)
-- =============================================================================
-- Why: the Ops Monitor page (/dashboard/admin/monitor) shows the health of the
-- app in one place. The database part is one read-only function call.
--
-- What:
--   ops_health_snapshot(tenant)           today's activity, last activity times,
--                                         totals and every integrity check count
--   ops_check_details(tenant, check, n)   the records behind one check (drill-down)
--
-- Both read auth.users, so they are SECURITY DEFINER and callable ONLY by the
-- service role (the page checks the allow-list on the server first).
-- Read-only. Safe to run more than once.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.ops_health_snapshot(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH t AS (
    SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date::timestamp AT TIME ZONE 'Asia/Kolkata') AS day_start
  )
  SELECT jsonb_build_object(
    'generated_at', now(),
    'today', jsonb_build_object(
      'visits',          (SELECT count(*) FROM public.visits v, t WHERE v.tenant_id = p_tenant_id AND v.created_at >= t.day_start),
      'plans',           (SELECT count(*) FROM public.daily_plans p, t WHERE p.tenant_id = p_tenant_id AND p.created_at >= t.day_start),
      'sales_logs',      (SELECT count(*) FROM public.sales_logs s, t WHERE s.tenant_id = p_tenant_id AND s.created_at >= t.day_start),
      'secondary_sales', (SELECT count(*) FROM public.secondary_sales s, t WHERE s.tenant_id = p_tenant_id AND s.updated_at >= t.day_start),
      'doctors_added',   (SELECT count(*) FROM public.doctors d, t WHERE d.tenant_id = p_tenant_id AND d.created_at >= t.day_start),
      'active_users',    (SELECT count(*) FROM public.employees e, t WHERE e.tenant_id = p_tenant_id AND e.last_active_at >= t.day_start),
      'sign_ins',        (SELECT count(*) FROM auth.users u JOIN public.employees e ON e.auth_user_id = u.id, t
                          WHERE e.tenant_id = p_tenant_id AND u.last_sign_in_at >= t.day_start)
    ),
    'last', jsonb_build_object(
      'visit',       (SELECT max(created_at) FROM public.visits WHERE tenant_id = p_tenant_id),
      'plan',        (SELECT max(created_at) FROM public.daily_plans WHERE tenant_id = p_tenant_id),
      'sales_log',   (SELECT max(created_at) FROM public.sales_logs WHERE tenant_id = p_tenant_id),
      'secondary',   (SELECT max(updated_at) FROM public.secondary_sales WHERE tenant_id = p_tenant_id),
      'active_user', (SELECT max(last_active_at) FROM public.employees WHERE tenant_id = p_tenant_id),
      'sign_in',     (SELECT max(u.last_sign_in_at) FROM auth.users u JOIN public.employees e ON e.auth_user_id = u.id WHERE e.tenant_id = p_tenant_id)
    ),
    'totals', jsonb_build_object(
      'active_doctors',   (SELECT count(*) FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active'),
      'active_employees', (SELECT count(*) FROM public.employees WHERE tenant_id = p_tenant_id AND status = 'active'),
      'visits',           (SELECT count(*) FROM public.visits WHERE tenant_id = p_tenant_id),
      'plans',            (SELECT count(*) FROM public.daily_plans WHERE tenant_id = p_tenant_id),
      'sales_logs',       (SELECT count(*) FROM public.sales_logs WHERE tenant_id = p_tenant_id),
      'secondary_sales',  (SELECT count(*) FROM public.secondary_sales WHERE tenant_id = p_tenant_id),
      'logins',           (SELECT count(*) FROM auth.users),
      'db_size',          pg_size_pretty(pg_database_size(current_database()))
    ),
    'checks', jsonb_build_object(
      'employees_without_login',  (SELECT count(*) FROM public.employees WHERE tenant_id = p_tenant_id AND status = 'active' AND auth_user_id IS NULL),
      'logins_without_employee',  (SELECT count(*) FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = u.id)),
      'duplicate_employee_emails',(SELECT count(*) FROM (SELECT lower(btrim(email)) FROM public.employees WHERE tenant_id = p_tenant_id AND email IS NOT NULL GROUP BY 1 HAVING count(*) > 1) x),
      'inactive_with_doctors',    (SELECT count(*) FROM public.doctors d JOIN public.employees e ON e.id = d.assigned_rep_id WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND e.status <> 'active'),
      'doctors_without_rep',      (SELECT count(*) FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND assigned_rep_id IS NULL),
      'doctors_without_hq',       (SELECT count(*) FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND nullif(btrim(headquarters), '') IS NULL),
      'committed_without_date',   (SELECT count(*) FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND prescribing_status IN ('committed','partially_committed') AND converted_date IS NULL),
      'date_but_uncommitted',     (SELECT count(*) FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND converted_date IS NOT NULL AND coalesce(prescribing_status, 'uncommitted') = 'uncommitted'),
      'visits_missing_doctor',    (SELECT count(*) FROM public.visits v WHERE v.tenant_id = p_tenant_id AND NOT EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = v.doctor_id)),
      'plans_bad_visit_link',     (SELECT count(*) FROM public.daily_plans p WHERE p.tenant_id = p_tenant_id AND ((p.visit_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.visits v WHERE v.id = p.visit_id)) OR (p.status = 'completed' AND p.visit_id IS NULL))),
      'sales_total_mismatch',     (SELECT count(*) FROM public.sales_logs WHERE tenant_id = p_tenant_id AND abs(total_value - quantity * unit_price) > 0.01),
      'secondary_total_mismatch', (SELECT count(*) FROM public.secondary_sales WHERE tenant_id = p_tenant_id AND abs(total_value - (sec_value + fo_value)) > 0.01),
      'rows_without_tenant',      (SELECT (SELECT count(*) FROM public.doctors WHERE tenant_id IS NULL) + (SELECT count(*) FROM public.visits WHERE tenant_id IS NULL)
                                        + (SELECT count(*) FROM public.employees WHERE tenant_id IS NULL) + (SELECT count(*) FROM public.daily_plans WHERE tenant_id IS NULL)
                                        + (SELECT count(*) FROM public.sales_logs WHERE tenant_id IS NULL) + (SELECT count(*) FROM public.secondary_sales WHERE tenant_id IS NULL)),
      'future_visits',            (SELECT count(*) FROM public.visits WHERE tenant_id = p_tenant_id AND visit_date > now() + interval '1 day')
    )
  )
$$;

CREATE OR REPLACE FUNCTION public.ops_check_details(p_tenant_id uuid, p_check text, p_limit integer DEFAULT 200)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v jsonb;
  n integer := least(greatest(coalesce(p_limit, 200), 1), 500);
BEGIN
  CASE p_check
  WHEN 'employees_without_login' THEN
    SELECT jsonb_agg(jsonb_build_object('name', e.name, 'detail', concat_ws(' · ', e.employee_id, e.role::text, e.email, 'added ' || e.created_at::date)))
      INTO v FROM (SELECT * FROM public.employees WHERE tenant_id = p_tenant_id AND status = 'active' AND auth_user_id IS NULL ORDER BY created_at DESC LIMIT n) e;
  WHEN 'logins_without_employee' THEN
    SELECT jsonb_agg(jsonb_build_object('name', u.email, 'detail', concat_ws(' · ', 'created ' || u.created_at::date, 'last sign-in ' || coalesce(u.last_sign_in_at::date::text, 'never'))))
      INTO v FROM (SELECT * FROM auth.users au WHERE NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = au.id) ORDER BY au.created_at DESC NULLS LAST LIMIT n) u;
  WHEN 'duplicate_employee_emails' THEN
    SELECT jsonb_agg(jsonb_build_object('name', x.email, 'detail', x.who))
      INTO v FROM (SELECT lower(btrim(email)) AS email, string_agg(employee_id || ' ' || name || ' (' || status || ')', ', ') AS who
                   FROM public.employees WHERE tenant_id = p_tenant_id AND email IS NOT NULL GROUP BY 1 HAVING count(*) > 1 LIMIT n) x;
  WHEN 'inactive_with_doctors' THEN
    SELECT jsonb_agg(jsonb_build_object('name', x.name, 'detail', x.employee_id || ' · ' || x.n || ' active doctors'))
      INTO v FROM (SELECT e.name, e.employee_id, count(*) AS n FROM public.doctors d JOIN public.employees e ON e.id = d.assigned_rep_id
                   WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND e.status <> 'active' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT n) x;
  WHEN 'doctors_without_rep' THEN
    SELECT jsonb_agg(jsonb_build_object('name', d.name, 'detail', concat_ws(' · ', d.division, d.headquarters, d.city)))
      INTO v FROM (SELECT * FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND assigned_rep_id IS NULL ORDER BY name LIMIT n) d;
  WHEN 'doctors_without_hq' THEN
    SELECT jsonb_agg(jsonb_build_object('name', d.name, 'detail', concat_ws(' · ', d.division, e.name, d.city)))
      INTO v FROM (SELECT * FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND nullif(btrim(headquarters), '') IS NULL ORDER BY name LIMIT n) d
      LEFT JOIN public.employees e ON e.id = d.assigned_rep_id;
  WHEN 'committed_without_date' THEN
    SELECT jsonb_agg(jsonb_build_object('name', d.name, 'detail', concat_ws(' · ', d.prescribing_status, e.name, d.headquarters)))
      INTO v FROM (SELECT * FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND prescribing_status IN ('committed','partially_committed') AND converted_date IS NULL ORDER BY name LIMIT n) d
      LEFT JOIN public.employees e ON e.id = d.assigned_rep_id;
  WHEN 'date_but_uncommitted' THEN
    SELECT jsonb_agg(jsonb_build_object('name', d.name, 'detail', concat_ws(' · ', 'date ' || d.converted_date, e.name)))
      INTO v FROM (SELECT * FROM public.doctors WHERE tenant_id = p_tenant_id AND status = 'active' AND converted_date IS NOT NULL AND coalesce(prescribing_status, 'uncommitted') = 'uncommitted' ORDER BY name LIMIT n) d
      LEFT JOIN public.employees e ON e.id = d.assigned_rep_id;
  WHEN 'plans_bad_visit_link' THEN
    SELECT jsonb_agg(jsonb_build_object('name', coalesce(d.name, '(doctor removed)'), 'detail', concat_ws(' · ', p.plan_date, p.status, e.name)))
      INTO v FROM (SELECT * FROM public.daily_plans pp WHERE pp.tenant_id = p_tenant_id AND ((pp.visit_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.visits vv WHERE vv.id = pp.visit_id)) OR (pp.status = 'completed' AND pp.visit_id IS NULL)) ORDER BY pp.plan_date DESC LIMIT n) p
      LEFT JOIN public.doctors d ON d.id = p.doctor_id LEFT JOIN public.employees e ON e.id = p.rep_id;
  WHEN 'sales_total_mismatch' THEN
    SELECT jsonb_agg(jsonb_build_object('name', coalesce(d.name, '?'), 'detail', concat_ws(' · ', s.log_date, s.quantity || ' × ' || s.unit_price || ' ≠ ' || s.total_value)))
      INTO v FROM (SELECT * FROM public.sales_logs WHERE tenant_id = p_tenant_id AND abs(total_value - quantity * unit_price) > 0.01 ORDER BY log_date DESC LIMIT n) s
      LEFT JOIN public.doctors d ON d.id = s.doctor_id;
  WHEN 'secondary_total_mismatch' THEN
    SELECT jsonb_agg(jsonb_build_object('name', s.stockist_name, 'detail', concat_ws(' · ', s.month_year, s.product_name, s.sec_value || ' + ' || s.fo_value || ' ≠ ' || s.total_value)))
      INTO v FROM (SELECT * FROM public.secondary_sales WHERE tenant_id = p_tenant_id AND abs(total_value - (sec_value + fo_value)) > 0.01 ORDER BY month_year DESC LIMIT n) s;
  WHEN 'future_visits' THEN
    SELECT jsonb_agg(jsonb_build_object('name', coalesce(d.name, '?'), 'detail', concat_ws(' · ', vv.visit_date, e.name)))
      INTO v FROM (SELECT * FROM public.visits WHERE tenant_id = p_tenant_id AND visit_date > now() + interval '1 day' ORDER BY visit_date DESC LIMIT n) vv
      LEFT JOIN public.doctors d ON d.id = vv.doctor_id LEFT JOIN public.employees e ON e.id = vv.rep_id;
  ELSE
    v := '[]'::jsonb;
  END CASE;
  RETURN coalesce(v, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.ops_health_snapshot(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ops_check_details(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_health_snapshot(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ops_check_details(uuid, text, integer) TO service_role;
