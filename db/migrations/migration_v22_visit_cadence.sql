-- =============================================================================
-- Migration v22: Visit Cadence Tracking, Scoreboard & Pharmacy Details
-- Requires:  migrations v18 (tenant_id), v19 (indexes), v20 (rollups)
--
-- Thumb rule (per calendar month, IST):
--   * the doctor's assigned rep visits the doctor at least 2 times
--   * the rep's area manager visits the doctor at least 1 time
--   * the division manager visits the doctor at least 1 time
--
-- rpt_doctor_cadence    one row per doctor: who visited, how often, on which
--                       days; filtering, search and paging happen here so the
--                       app fetches exactly one page in one round trip.
-- rpt_cadence_scoreboard one row per employee: doctors in scope, doctors whose
--                       monthly target is met, own visits, focus/core
--                       progress and current visit streak (gamification).
--
-- Both are SECURITY INVOKER (row level security applies), search_path pinned,
-- plpgsql with plan_cache_mode = force_custom_plan (see note on the function).
-- Safe & idempotent: CREATE OR REPLACE / ADD COLUMN IF NOT EXISTS only.
-- DEPLOY ORDER: run after v21 and BEFORE deploying app version 1.38.0+.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Pharmacy details captured with "Record sales"
-- -----------------------------------------------------------------------------
ALTER TABLE public.sales_logs ADD COLUMN IF NOT EXISTS pharmacy_area     TEXT;
ALTER TABLE public.sales_logs ADD COLUMN IF NOT EXISTS pharmacy_contact  TEXT;
ALTER TABLE public.sales_logs ADD COLUMN IF NOT EXISTS interaction_notes TEXT;

-- Doctor-level cadence reads visits per doctor inside a month
CREATE INDEX IF NOT EXISTS idx_visits_tenant_visit_date_doctor
  ON public.visits (tenant_id, visit_date, doctor_id, rep_id);

-- -----------------------------------------------------------------------------
-- 2. Per-doctor visit cadence for one IST month
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_doctor_cadence(
  p_tenant_id        uuid,
  p_month            text,                 -- 'YYYY-MM'
  p_assigned_rep_ids uuid[]  DEFAULT NULL, -- scope: doctors assigned to these employees
  p_division         text    DEFAULT NULL, -- scope: doctors of this division
  p_doctor_ids       uuid[]  DEFAULT NULL, -- scope: exactly these doctors
  p_classification   text    DEFAULT NULL, -- 'focus' | 'core' | 'non_prescriber'
  p_unmet            text    DEFAULT NULL, -- 'rep' | 'area_manager' | 'division_manager' | 'any' | 'met'
  p_search           text    DEFAULT NULL, -- doctor name / clinic / area contains
  p_rep_target       int     DEFAULT 2,
  p_manager_target   int     DEFAULT 1,
  p_limit            int     DEFAULT NULL,
  p_offset           int     DEFAULT 0
)
RETURNS TABLE (
  doctor_id          uuid,
  doctor_name        text,
  classification     text,
  specialty          text,
  area               text,
  city               text,
  division           text,
  dob                date,
  anniversary        date,
  converted_date     date,
  prescribing_status text,
  assigned_rep_id    uuid,
  area_manager_id    uuid,
  division_manager_id uuid,
  rep_visits         int,
  rep_visit_days     date[],
  am_visits          int,
  am_visit_days      date[],
  dm_visits          int,
  dm_visit_days      date[],
  other_visits       int,
  last_visit         timestamptz,
  last_sale_date     date,
  rep_met            boolean,
  am_met             boolean,   -- NULL when the doctor's rep has no area manager
  dm_met             boolean,   -- NULL when no division manager is in the reporting line
  total_count        bigint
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
    SELECT (to_date(p_month || '-01', 'YYYY-MM-DD')::timestamp AT TIME ZONE 'Asia/Kolkata') AS start_ts,
           ((to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month')::timestamp AT TIME ZONE 'Asia/Kolkata') AS end_ts
  ),
  emp AS (
    SELECT id, role::text AS role, manager_id
    FROM public.employees
    WHERE tenant_id = p_tenant_id
  ),
  doc AS (
    SELECT d.id, d.name, d.classification, d.specialty, d.area, d.city, d.division,
           d.dob, d.anniversary, d.converted_date, d.prescribing_status, d.assigned_rep_id,
           -- responsible area manager: the rep's manager, or the assignee itself when an AM owns the doctor
           CASE
             WHEN r.role = 'area_manager' THEN r.id
             WHEN m1.role = 'area_manager' THEN m1.id
           END AS am_id,
           -- responsible division manager: first division_manager up the reporting line
           CASE
             WHEN r.role = 'division_manager' THEN r.id
             WHEN m1.role = 'division_manager' THEN m1.id
             WHEN m2.role = 'division_manager' THEN m2.id
           END AS dm_id
    FROM public.doctors d
    LEFT JOIN emp r  ON r.id  = d.assigned_rep_id
    LEFT JOIN emp m1 ON m1.id = r.manager_id
    LEFT JOIN emp m2 ON m2.id = m1.manager_id
    WHERE d.tenant_id = p_tenant_id
      AND d.status = 'active'
      AND (p_assigned_rep_ids IS NULL OR d.assigned_rep_id = ANY (p_assigned_rep_ids))
      AND (p_division IS NULL OR lower(d.division) = lower(p_division))
      AND (p_doctor_ids IS NULL OR d.id = ANY (p_doctor_ids))
      AND (p_classification IS NULL OR coalesce(d.classification, 'focus') = p_classification)
      AND (p_search IS NULL OR d.name ILIKE '%' || p_search || '%'
                            OR d.clinic_name ILIKE '%' || p_search || '%'
                            OR d.area ILIKE '%' || p_search || '%')
  ),
  -- One pass over the month's visits: tag each visit with who made it relative to the doctor
  vb AS (
    SELECT doc.id AS doctor_id, vv.visit_date,
           (vv.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS vday,
           CASE
             WHEN vv.rep_id = doc.assigned_rep_id THEN 'r'
             WHEN vv.rep_id = doc.am_id THEN 'a'
             WHEN vv.rep_id = doc.dm_id THEN 'd'
             ELSE 'o'
           END AS who
    FROM doc
    JOIN public.visits vv ON vv.doctor_id = doc.id
    CROSS JOIN bounds b
    WHERE vv.tenant_id = p_tenant_id
      AND vv.visit_date >= b.start_ts AND vv.visit_date < b.end_ts
  ),
  vagg AS (
    SELECT vb.doctor_id,
      count(*) FILTER (WHERE who = 'r')::int AS rep_visits,
      array_agg(DISTINCT vday) FILTER (WHERE who = 'r') AS rep_visit_days,
      count(*) FILTER (WHERE who = 'a')::int AS am_visits,
      array_agg(DISTINCT vday) FILTER (WHERE who = 'a') AS am_visit_days,
      count(*) FILTER (WHERE who = 'd')::int AS dm_visits,
      array_agg(DISTINCT vday) FILTER (WHERE who = 'd') AS dm_visit_days,
      count(*) FILTER (WHERE who = 'o')::int AS other_visits,
      max(visit_date)::timestamptz AS last_visit
    FROM vb
    GROUP BY vb.doctor_id
  ),
  last_sale AS (
    SELECT s.doctor_id, max(s.log_date) AS last_sale_date
    FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id AND s.doctor_id IN (SELECT id FROM doc)
    GROUP BY s.doctor_id
  ),
  agg AS (
    SELECT doc.*,
      coalesce(va.rep_visits, 0)   AS rep_visits,   va.rep_visit_days,
      coalesce(va.am_visits, 0)    AS am_visits,    va.am_visit_days,
      coalesce(va.dm_visits, 0)    AS dm_visits,    va.dm_visit_days,
      coalesce(va.other_visits, 0) AS other_visits,
      va.last_visit
    FROM doc
    LEFT JOIN vagg va ON va.doctor_id = doc.id
  ),
  scored AS (
    SELECT agg.*,
      (agg.rep_visits >= p_rep_target) AS rep_met_v,
      CASE WHEN agg.am_id IS NULL OR agg.am_id = agg.assigned_rep_id THEN NULL ELSE agg.am_visits >= p_manager_target END AS am_met_v,
      CASE WHEN agg.dm_id IS NULL OR agg.dm_id = agg.assigned_rep_id THEN NULL ELSE agg.dm_visits >= p_manager_target END AS dm_met_v
    FROM agg
  ),
  filtered AS (
    SELECT * FROM scored s
    WHERE p_unmet IS NULL
       OR (p_unmet = 'rep' AND NOT s.rep_met_v)
       OR (p_unmet = 'area_manager' AND s.am_met_v = false)
       OR (p_unmet = 'division_manager' AND s.dm_met_v = false)
       OR (p_unmet = 'any' AND (NOT s.rep_met_v OR s.am_met_v = false OR s.dm_met_v = false))
       OR (p_unmet = 'met' AND s.rep_met_v AND s.am_met_v IS NOT FALSE AND s.dm_met_v IS NOT FALSE)
  )
  SELECT f.id, f.name, coalesce(f.classification, 'focus'), f.specialty, f.area, f.city, f.division,
         f.dob, f.anniversary, f.converted_date, f.prescribing_status, f.assigned_rep_id,
         f.am_id, f.dm_id,
         f.rep_visits, coalesce(f.rep_visit_days, '{}'), f.am_visits, coalesce(f.am_visit_days, '{}'),
         f.dm_visits, coalesce(f.dm_visit_days, '{}'), f.other_visits, f.last_visit, ls.last_sale_date,
         f.rep_met_v, f.am_met_v, f.dm_met_v,
         count(*) OVER () AS total_count
  FROM filtered f
  LEFT JOIN last_sale ls ON ls.doctor_id = f.id
  -- Least-visited first, so the follow-up list starts with the doctors that need it most
  ORDER BY (f.rep_visits + f.am_visits + f.dm_visits) ASC, f.last_visit ASC NULLS FIRST, f.name ASC, f.id ASC
  LIMIT p_limit OFFSET p_offset;
END;
$$;

COMMENT ON FUNCTION public.rpt_doctor_cadence IS
  'Per-doctor visit cadence for an IST month (assigned rep vs 2, area manager vs 1, division manager vs 1) with server-side filter, search and paging.';

-- -----------------------------------------------------------------------------
-- 3. Per-employee scoreboard for one IST month (targets, focus/core, streak)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_cadence_scoreboard(
  p_tenant_id      uuid,
  p_month          text,          -- 'YYYY-MM'
  p_as_of          date,          -- IST "today" (streak end); clipped to the month end by the caller
  p_rep_target     int DEFAULT 2,
  p_manager_target int DEFAULT 1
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
  streak_days      int    -- consecutive working days (Mon-Sat) with at least one visit, ending at p_as_of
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
  -- Streak: working days (Mon-Sat) back from p_as_of; today counts once visited, a gap today is not a break
  days AS (
    SELECT gs::date AS day
    FROM generate_series(p_as_of - 90, p_as_of, interval '1 day') gs
    WHERE extract(isodow FROM gs) < 7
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

COMMENT ON FUNCTION public.rpt_cadence_scoreboard(uuid, text, date, int, int) IS
  'Per-employee monthly visit targets (rep 2, managers 1 per doctor in scope), focus/core progress and visit streak.';

GRANT EXECUTE ON FUNCTION public.rpt_doctor_cadence(uuid, text, uuid[], text, uuid[], text, text, text, int, int, int, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_cadence_scoreboard(uuid, text, date, int, int) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
