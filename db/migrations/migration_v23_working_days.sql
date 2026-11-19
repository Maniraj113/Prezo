-- =============================================================================
-- Migration v23: Working days for the visit streak (default Monday-Friday)
-- Requires:  migration v22 (rpt_cadence_scoreboard)
--
-- v22 counted Monday-Saturday as working days for the visit streak. The work
-- week is a company setting, so the scoreboard now takes the working weekdays
-- as a parameter (ISO: 1 = Monday ... 7 = Sunday), default Monday-Friday.
-- The app passes the tenant setting (src/lib/config/tenant.ts: workingDays).
--
-- Changes: replaces rpt_cadence_scoreboard (one extra optional parameter).
-- No table or data changes. Safe to re-run.
-- Run in: Supabase SQL Editor, dev first.
-- =============================================================================

-- The parameter list changes, so the v22 version is dropped first (it holds no data)
DROP FUNCTION IF EXISTS public.rpt_cadence_scoreboard(uuid, text, date, int, int);

CREATE OR REPLACE FUNCTION public.rpt_cadence_scoreboard(
  p_tenant_id      uuid,
  p_month          text,          -- 'YYYY-MM'
  p_as_of          date,          -- IST "today" (streak end); clipped to the month end by the caller
  p_rep_target     int DEFAULT 2,
  p_manager_target int DEFAULT 1,
  p_working_dows   int[] DEFAULT ARRAY[1,2,3,4,5]  -- ISO weekdays that count for the streak (1 = Mon … 7 = Sun)
)
RETURNS TABLE (
  employee_id      uuid,
  role             text,
  scope_doctors    int,   -- doctors this person is responsible for visiting
  doctors_met      int,   -- of those, doctors where this person reached the monthly target
  doctors_visited  int,   -- of those, doctors this person visited at least once
  own_visits       int,   -- visits by this person to doctors in scope this month
  all_visits       int,   -- every visit by this person this month
  focus_doctors    int,
  focus_committed  int,   -- focus doctors in scope with converted_date in this month
  core_doctors     int,
  core_met         int,   -- core doctors in scope where the target is met
  streak_days      int    -- consecutive working days (p_working_dows) with at least one visit, ending at p_as_of
)
LANGUAGE plpgsql
STABLE
SET search_path = public
-- plpgsql + custom plans: each call is planned with the real parameter values,
-- so the optional "p_x IS NULL OR ..." filters fold away (a LANGUAGE sql body is
-- planned generically on PG16 and fell back to nested loops: 11 s vs 0.1 s).
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH bounds AS (
    SELECT to_date(p_month || '-01', 'YYYY-MM-DD') AS m_start,
           (to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month')::date AS m_end
  ),
  emp AS (
    SELECT id, role::text AS role, manager_id
    FROM public.employees
    WHERE tenant_id = p_tenant_id AND status = 'active'
  ),
  doc AS (
    SELECT d.id, coalesce(d.classification, 'focus') AS classification, d.converted_date, d.assigned_rep_id
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active'
  ),
  -- Who is responsible for each doctor, and with which target
  resp AS (
    SELECT doc.id AS doctor_id, r.id AS emp_id, r.role, CASE WHEN r.role = 'rep' THEN p_rep_target ELSE p_manager_target END AS target
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
    UNION
    SELECT doc.id, m1.id, m1.role, p_manager_target
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
             JOIN emp m1 ON m1.id = r.manager_id AND m1.role IN ('area_manager', 'division_manager')
    UNION
    SELECT doc.id, m2.id, m2.role, p_manager_target
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
             JOIN emp m1 ON m1.id = r.manager_id
             JOIN emp m2 ON m2.id = m1.manager_id AND m2.role = 'division_manager'
  ),
  v AS (
    SELECT vv.doctor_id, vv.rep_id, count(*)::int AS cnt
    FROM public.visits vv, bounds b
    WHERE vv.tenant_id = p_tenant_id
      AND vv.visit_date >= (b.m_start::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND vv.visit_date <  (b.m_end::timestamp AT TIME ZONE 'Asia/Kolkata')
    GROUP BY vv.doctor_id, vv.rep_id
  ),
  scope AS (
    SELECT resp.emp_id, resp.role,
      count(*)::int AS scope_doctors,
      count(*) FILTER (WHERE coalesce(v.cnt, 0) >= resp.target)::int AS doctors_met,
      count(*) FILTER (WHERE coalesce(v.cnt, 0) > 0)::int AS doctors_visited,
      coalesce(sum(v.cnt), 0)::int AS own_visits,
      count(*) FILTER (WHERE doc.classification = 'focus')::int AS focus_doctors,
      count(*) FILTER (WHERE doc.classification = 'focus' AND doc.converted_date >= b.m_start AND doc.converted_date < b.m_end)::int AS focus_committed,
      count(*) FILTER (WHERE doc.classification = 'core')::int AS core_doctors,
      count(*) FILTER (WHERE doc.classification = 'core' AND coalesce(v.cnt, 0) >= resp.target)::int AS core_met
    FROM resp
    JOIN doc ON doc.id = resp.doctor_id
    CROSS JOIN bounds b
    LEFT JOIN v ON v.doctor_id = resp.doctor_id AND v.rep_id = resp.emp_id
    GROUP BY resp.emp_id, resp.role
  ),
  all_v AS (
    SELECT rep_id, sum(cnt)::int AS all_visits FROM v GROUP BY rep_id
  ),
  -- Streak: working days (p_working_dows, default Mon-Fri) back from p_as_of;
  -- today counts once visited, a gap today is not a break
  days AS (
    SELECT gs::date AS day
    FROM generate_series(p_as_of - 90, p_as_of, interval '1 day') gs
    WHERE extract(isodow FROM gs)::int = ANY (p_working_dows)
  ),
  visit_days AS (
    SELECT DISTINCT vv.rep_id, (vv.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS day
    FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id
      AND vv.visit_date >= ((p_as_of - 91)::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND vv.visit_date <  ((p_as_of + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')
  ),
  grid AS (
    SELECT e.id, d.day, (vd.rep_id IS NOT NULL) AS visited
    FROM emp e CROSS JOIN days d
    LEFT JOIN visit_days vd ON vd.rep_id = e.id AND vd.day = d.day
  ),
  last_gap AS (
    SELECT id, max(day) FILTER (WHERE NOT visited AND day < p_as_of) AS gap_day
    FROM grid GROUP BY id
  ),
  streaks AS (
    SELECT g.id, count(*) FILTER (WHERE g.visited AND (lg.gap_day IS NULL OR g.day > lg.gap_day))::int AS streak_days
    FROM grid g JOIN last_gap lg ON lg.id = g.id
    GROUP BY g.id
  )
  SELECT e.id, e.role,
         coalesce(s.scope_doctors, 0), coalesce(s.doctors_met, 0), coalesce(s.doctors_visited, 0),
         coalesce(s.own_visits, 0), coalesce(a.all_visits, 0),
         coalesce(s.focus_doctors, 0), coalesce(s.focus_committed, 0),
         coalesce(s.core_doctors, 0), coalesce(s.core_met, 0),
         coalesce(st.streak_days, 0)
  FROM emp e
  LEFT JOIN scope s ON s.emp_id = e.id
  LEFT JOIN all_v a ON a.rep_id = e.id
  LEFT JOIN streaks st ON st.id = e.id
  ORDER BY e.id;
END;
$$;

COMMENT ON FUNCTION public.rpt_cadence_scoreboard IS
  'Per-employee monthly visit targets (rep 2, managers 1 per doctor in scope), focus/core progress and visit streak over the given working weekdays (default Mon-Fri).';

GRANT EXECUTE ON FUNCTION public.rpt_cadence_scoreboard(uuid, text, date, int, int, int[]) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Check: should return 1 row
-- SELECT pg_get_function_identity_arguments(oid) FROM pg_proc WHERE proname = 'rpt_cadence_scoreboard';
