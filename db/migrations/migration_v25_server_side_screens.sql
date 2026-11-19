-- =============================================================================
-- Migration v25: one database call per screen, filtering and paging on the server
-- =============================================================================
-- Why: screens loaded every doctor in scope (and every visit summary, page by
-- page) and filtered in the browser. Report functions were also paged with
-- OFFSET, so Postgres recomputed the whole aggregation for every 1,000 rows.
--
-- What: functions that do the filtering, counting, sorting and paging in SQL and
-- return only what a screen shows:
--   app_team_scope        team of a viewer (one definition for every screen)
--   app_pool_base         per-doctor numbers for a scope (internal building block)
--   app_doctor_page       Home doctor pool, rep drill-down, My Doctors (page + totals)
--   app_doctor_birthdays  doctors with a birthday in a month (small list)
--   app_planner_pool      Daily Planner "add doctors" list (page + need this month)
--   app_team_roster       Home team table and CEO people rows (one row per person)
--   app_person_points     leaderboard inputs (days at daily target, newly committed)
--   rpt_visits_by_day_role  CEO daily chart and 6-month trend
--   rpt_secondary_totals  CEO secondary sales tile
--   rpt_visits_by_day     Visits calendar (per day, one team)
--   rpt_last_visit_by_employee  App Analytics last active
--   rpt_continuity_page   Executive Reports continuity (page + stats + trend)
--   rpt_missing_details   Executive Reports missing birthday / anniversary (+ drill-down)
--
-- JIT is turned off per function: for these queries Postgres spent ~1.5 s compiling
-- (estimated cost above jit_above_cost) and ~0.2 s running.
--
-- One overdue rule for every screen: a doctor is overdue when the last visit by
-- ANYONE was more than p_overdue_days IST days ago; never visited doctors are
-- overdue once they were added more than p_overdue_days ago.
--
-- Safe to run more than once. No data is changed or deleted.
-- Run in the Supabase SQL editor (dev first), then reload the app.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Indexes used by the new functions
-- -----------------------------------------------------------------------------
-- Follow-ups and "planned today" filter doctors by follow_up_date
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_follow_up ON public.doctors (tenant_id, follow_up_date) WHERE status = 'active';
-- Last visit by anyone per doctor (already covered by idx_visits_tenant_doctor_visit_date)

-- -----------------------------------------------------------------------------
-- 1. Team scope: who a viewer manages (same rule as getTeamMemberIds in the app)
--    rep -> self; area_manager -> self + direct reports;
--    division_manager -> self + direct reports + their reports; ceo/admin -> NULL (all)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_team_scope(
  p_tenant_id uuid,
  p_viewer_id uuid,
  p_role      text
)
RETURNS uuid[]
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT CASE
    WHEN p_role IN ('ceo', 'admin') THEN NULL
    WHEN p_role = 'rep' THEN ARRAY[p_viewer_id]
    WHEN p_role = 'area_manager' THEN ARRAY(
      SELECT p_viewer_id
      UNION
      SELECT e.id FROM public.employees e
      WHERE e.tenant_id = p_tenant_id AND e.status = 'active' AND e.manager_id = p_viewer_id AND e.id <> p_viewer_id)
    WHEN p_role = 'division_manager' THEN ARRAY(
      SELECT p_viewer_id
      UNION
      SELECT e.id FROM public.employees e
      WHERE e.tenant_id = p_tenant_id AND e.status = 'active' AND e.manager_id = p_viewer_id AND e.id <> p_viewer_id
      UNION
      SELECT e2.id FROM public.employees e1
      JOIN public.employees e2 ON e2.manager_id = e1.id AND e2.tenant_id = p_tenant_id AND e2.status = 'active' AND e2.id <> e1.id
      WHERE e1.tenant_id = p_tenant_id AND e1.status = 'active' AND e1.manager_id = p_viewer_id AND e1.id <> p_viewer_id)
    ELSE ARRAY[p_viewer_id]
  END
$$;

-- -----------------------------------------------------------------------------
-- 2. Per-doctor numbers for a scope (building block, not called by the app)
-- -----------------------------------------------------------------------------
--   p_scope_rep_ids  doctors assigned to these employees (NULL = whole tenant)
--   p_visitor_ids    whose visits / sales count in the month numbers (NULL = everyone)
--   p_month_start/end  visit window (inclusive, like rpt_visit_rollup); NULL = all time
--   p_sales_start/end  sales window (log_date, inclusive); NULL = all time
--   p_cadence_month  'YYYY-MM' for "visits still owed" (rep vs p_rep_target, AM / DM vs p_manager_target)
CREATE OR REPLACE FUNCTION public.app_pool_base(
  p_tenant_id        uuid,
  p_scope_rep_ids    uuid[]      DEFAULT NULL,
  p_visitor_ids      uuid[]      DEFAULT NULL,
  p_month_start      timestamptz DEFAULT NULL,
  p_month_end        timestamptz DEFAULT NULL,
  p_sales_start      date        DEFAULT NULL,
  p_sales_end        date        DEFAULT NULL,
  p_today            date        DEFAULT NULL,
  p_overdue_days     int         DEFAULT 15,
  p_default_division text        DEFAULT NULL,
  p_cadence_month    text        DEFAULT NULL,
  p_rep_target       int         DEFAULT 2,
  p_manager_target   int         DEFAULT 1
)
RETURNS TABLE (
  doctor_id          uuid,
  doc                jsonb,       -- doctor columns the screens show (Doctor shape)
  name               text,
  specialty          text,
  clinic_name        text,
  area               text,
  city               text,
  headquarter        text,
  division           text,        -- doctor division, else the assigned employee's, else the tenant default
  classification     text,        -- 'focus' when empty (same default as the app)
  priority           text,
  prescribing        text,        -- committed | partially_committed | uncommitted
  is_committed       boolean,
  converted_date     date,
  follow_up_date     date,
  dob                date,
  created_at         timestamptz,
  assigned_rep_id    uuid,
  rep_employee_id    text,
  rep_name           text,
  rep_role           text,
  manager_id         uuid,
  manager_name       text,
  month_visit_days   date[],      -- distinct IST days visited in the window by p_visitor_ids
  month_visits       int,         -- number of those days
  month_sales        numeric,
  last_visit         timestamptz, -- latest visit by anyone, all time
  days_since         int,         -- IST days since last visit (or since added when never visited)
  is_overdue         boolean,
  rep_need           int,         -- visits the assigned rep still owes this cadence month
  am_need            int,         -- 1 when the area manager still owes a visit
  dm_need            int          -- 1 when the division manager still owes a visit
)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
DECLARE
  v_c_start timestamptz;
  v_c_end   timestamptz;
BEGIN
  IF p_cadence_month IS NOT NULL THEN
    v_c_start := (to_date(p_cadence_month || '-01', 'YYYY-MM-DD')::timestamp AT TIME ZONE 'Asia/Kolkata');
    v_c_end   := ((to_date(p_cadence_month || '-01', 'YYYY-MM-DD') + interval '1 month')::timestamp AT TIME ZONE 'Asia/Kolkata');
  END IF;

  RETURN QUERY
  WITH emp AS (
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.territory
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status = 'active'   -- same as the app's employee list
  ),
  d0 AS (
    SELECT d.*,
           r.name AS r_name, r.role AS r_role, r.manager_id AS r_manager_id, r.division AS r_division, r.territory AS r_territory,
           m1.name AS m1_name, m1.role AS m1_role, m1.manager_id AS m1_manager_id,
           m2.role AS m2_role, m2.id AS m2_id
    FROM public.doctors d
    LEFT JOIN emp r  ON r.id  = d.assigned_rep_id
    LEFT JOIN emp m1 ON m1.id = r.manager_id AND m1.id <> r.id
    LEFT JOIN emp m2 ON m2.id = m1.manager_id AND m2.id <> m1.id
    WHERE d.tenant_id = p_tenant_id
      AND d.status = 'active'
      AND (p_scope_rep_ids IS NULL OR d.assigned_rep_id = ANY (p_scope_rep_ids))
  ),
  mv AS (   -- month visits by the counted visitors
    SELECT v.doctor_id,
           array_agg(DISTINCT (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date
                     ORDER BY (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date) AS days
    FROM public.visits v
    WHERE v.tenant_id = p_tenant_id
      AND v.doctor_id IN (SELECT id FROM d0)
      AND (p_month_start IS NULL OR v.visit_date >= p_month_start)
      AND (p_month_end   IS NULL OR v.visit_date <= p_month_end)
      AND (p_visitor_ids IS NULL OR v.rep_id = ANY (p_visitor_ids))
    GROUP BY v.doctor_id
  ),
  lv AS (   -- last visit by anyone, all time
    SELECT v.doctor_id, max(v.visit_date)::timestamptz AS last_visit
    FROM public.visits v
    WHERE v.tenant_id = p_tenant_id AND v.doctor_id IN (SELECT id FROM d0)
    GROUP BY v.doctor_id
  ),
  ms AS (
    SELECT s.doctor_id, coalesce(sum(s.total_value), 0) AS total
    FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id
      AND s.doctor_id IN (SELECT id FROM d0)
      AND (p_sales_start IS NULL OR s.log_date >= p_sales_start)
      AND (p_sales_end   IS NULL OR s.log_date <= p_sales_end)
      AND (p_visitor_ids IS NULL OR s.rep_id = ANY (p_visitor_ids))
    GROUP BY s.doctor_id
  ),
  cv AS (   -- cadence month: visits by the assigned rep, its area manager and division manager
    SELECT v.doctor_id,
      count(*) FILTER (WHERE v.rep_id = d0.assigned_rep_id)::int AS rep_v,
      count(*) FILTER (WHERE v.rep_id = CASE WHEN d0.r_role = 'area_manager' THEN d0.assigned_rep_id
                                              WHEN d0.m1_role = 'area_manager' THEN d0.r_manager_id END)::int AS am_v,
      count(*) FILTER (WHERE v.rep_id = CASE WHEN d0.r_role = 'division_manager' THEN d0.assigned_rep_id
                                              WHEN d0.m1_role = 'division_manager' THEN d0.r_manager_id
                                              WHEN d0.m2_role = 'division_manager' THEN d0.m2_id END)::int AS dm_v
    FROM public.visits v
    JOIN d0 ON d0.id = v.doctor_id
    WHERE p_cadence_month IS NOT NULL
      AND v.tenant_id = p_tenant_id
      AND v.visit_date >= v_c_start AND v.visit_date < v_c_end
    GROUP BY v.doctor_id
  )
  SELECT
    d0.id,
    jsonb_build_object(
      'id', d0.id, 'doctor_id', d0.doctor_id, 'name', d0.name, 'specialty', d0.specialty,
      'clinic_name', d0.clinic_name, 'city', d0.city, 'area', d0.area, 'phone', d0.phone,
      'priority', d0.priority::text, 'behavior_notes', d0.behavior_notes,
      'assigned_rep_id', d0.assigned_rep_id, 'follow_up_date', d0.follow_up_date, 'status', d0.status,
      'created_at', d0.created_at, 'dob', d0.dob, 'anniversary', d0.anniversary,
      'rep_employee_id', d0.rep_employee_id, 'division', d0.division, 'territory', d0.territory,
      'converted_date', d0.converted_date, 'prescribing_status', d0.prescribing_status,
      'classification', d0.classification),
    d0.name, d0.specialty, d0.clinic_name, d0.area, d0.city,
    coalesce(nullif(d0.territory, ''), nullif(d0.r_territory, ''), 'Unassigned'),
    coalesce(nullif(d0.division, ''), nullif(d0.r_division, ''), p_default_division),
    coalesce(nullif(d0.classification, ''), 'focus'),
    d0.priority::text,
    CASE WHEN d0.converted_date IS NOT NULL OR d0.prescribing_status = 'committed' THEN 'committed'
         WHEN d0.prescribing_status = 'partially_committed' THEN 'partially_committed'
         ELSE 'uncommitted' END,
    (d0.converted_date IS NOT NULL OR d0.prescribing_status = 'committed'),
    d0.converted_date, d0.follow_up_date, d0.dob, d0.created_at,
    d0.assigned_rep_id, d0.rep_employee_id, d0.r_name, d0.r_role,
    CASE WHEN d0.r_manager_id IS NOT NULL AND d0.r_manager_id <> d0.assigned_rep_id THEN d0.r_manager_id END,
    d0.m1_name,
    coalesce(mv.days, '{}'::date[]),
    coalesce(cardinality(mv.days), 0),
    coalesce(ms.total, 0),
    lv.last_visit,
    CASE WHEN p_today IS NULL THEN NULL
         ELSE p_today - coalesce((lv.last_visit AT TIME ZONE 'Asia/Kolkata')::date, (d0.created_at AT TIME ZONE 'Asia/Kolkata')::date) END,
    CASE WHEN p_today IS NULL THEN false
         ELSE coalesce(p_today - coalesce((lv.last_visit AT TIME ZONE 'Asia/Kolkata')::date, (d0.created_at AT TIME ZONE 'Asia/Kolkata')::date) > p_overdue_days, false) END,
    -- "visits still owed" (same as the planner need code): 0 when met
    CASE WHEN p_cadence_month IS NULL THEN 0
         ELSE greatest(0, least(9, p_rep_target - coalesce(cv.rep_v, 0))) END,
    CASE WHEN p_cadence_month IS NULL THEN 0
         WHEN (CASE WHEN d0.r_role = 'area_manager' THEN d0.assigned_rep_id WHEN d0.m1_role = 'area_manager' THEN d0.r_manager_id END) IS NULL
           OR (CASE WHEN d0.r_role = 'area_manager' THEN d0.assigned_rep_id WHEN d0.m1_role = 'area_manager' THEN d0.r_manager_id END) = d0.assigned_rep_id THEN 0
         WHEN coalesce(cv.am_v, 0) >= p_manager_target THEN 0 ELSE 1 END,
    CASE WHEN p_cadence_month IS NULL THEN 0
         WHEN (CASE WHEN d0.r_role = 'division_manager' THEN d0.assigned_rep_id WHEN d0.m1_role = 'division_manager' THEN d0.r_manager_id WHEN d0.m2_role = 'division_manager' THEN d0.m2_id END) IS NULL
           OR (CASE WHEN d0.r_role = 'division_manager' THEN d0.assigned_rep_id WHEN d0.m1_role = 'division_manager' THEN d0.r_manager_id WHEN d0.m2_role = 'division_manager' THEN d0.m2_id END) = d0.assigned_rep_id THEN 0
         WHEN coalesce(cv.dm_v, 0) >= p_manager_target THEN 0 ELSE 1 END
  FROM d0
  LEFT JOIN mv ON mv.doctor_id = d0.id
  LEFT JOIN lv ON lv.doctor_id = d0.id
  LEFT JOIN ms ON ms.doctor_id = d0.id
  LEFT JOIN cv ON cv.doctor_id = d0.id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Doctor page: Home doctor pool, rep drill-down and My Doctors
-- -----------------------------------------------------------------------------
--   Hierarchy filters (p_division, p_manager_id, p_rep_id) also scope the summary.
--   List filters: p_classification, p_status, p_search.
--   p_status: committed | visited | pending | overdue | planned_today
--   p_sort:   Home: name | never_desc | calls_desc | sales_desc | sales_asc
--             My Doctors: md_needs_attention | md_highest_sales | md_alphabetical | md_overdue
--             (planned today first, birthday today next, then the chosen order)
--   Returns { total, overdue, filteredVisits, filteredCommittedVisits, summary, rows } where
--     total   = rows matching every filter (what the pager shows)
--     overdue = rows matching every filter except p_status, that are overdue
--               (so the Overdue chip count always equals the Overdue list)
--     summary = hierarchy scope only: doctors, visits, committed, sales, todayVisits
CREATE OR REPLACE FUNCTION public.app_doctor_page(
  p_tenant_id        uuid,
  p_scope_rep_ids    uuid[]      DEFAULT NULL,
  p_visitor_ids      uuid[]      DEFAULT NULL,
  p_month_start      timestamptz DEFAULT NULL,
  p_month_end        timestamptz DEFAULT NULL,
  p_sales_start      date        DEFAULT NULL,
  p_sales_end        date        DEFAULT NULL,
  p_today            date        DEFAULT NULL,
  p_overdue_days     int         DEFAULT 15,
  p_default_division text        DEFAULT NULL,
  p_division         text        DEFAULT NULL,
  p_manager_id       uuid        DEFAULT NULL,
  p_rep_id           uuid        DEFAULT NULL,
  p_classification   text        DEFAULT NULL,
  p_status           text        DEFAULT NULL,
  p_search           text        DEFAULT NULL,
  p_sort             text        DEFAULT 'name',
  p_limit            int         DEFAULT 20,
  p_offset           int         DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_result jsonb;
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_md text := to_char(coalesce(p_today, current_date), 'MM-DD');
BEGIN
  WITH base AS (
    SELECT * FROM public.app_pool_base(
      p_tenant_id, p_scope_rep_ids, p_visitor_ids, p_month_start, p_month_end,
      p_sales_start, p_sales_end, p_today, p_overdue_days, p_default_division)
  ),
  hier AS (
    SELECT * FROM base b
    WHERE (p_division IS NULL OR lower(b.division) = lower(p_division))
      AND (p_manager_id IS NULL OR b.manager_id = p_manager_id)
      AND (p_rep_id IS NULL OR b.assigned_rep_id = p_rep_id)
  ),
  listed AS (   -- every filter except status
    SELECT * FROM hier h
    WHERE (p_classification IS NULL OR h.classification = p_classification)
      AND (v_q IS NULL OR h.name ILIKE '%' || v_q || '%'
                       OR h.clinic_name ILIKE '%' || v_q || '%'
                       OR h.area ILIKE '%' || v_q || '%'
                       OR h.city ILIKE '%' || v_q || '%'
                       OR h.specialty ILIKE '%' || v_q || '%'
                       OR h.headquarter ILIKE '%' || v_q || '%'
                       OR h.rep_name ILIKE '%' || v_q || '%')
  ),
  filtered AS (
    SELECT * FROM listed l
    WHERE p_status IS NULL
       OR (p_status = 'committed' AND l.is_committed)
       OR (p_status = 'visited' AND l.month_visits >= 1)
       OR (p_status = 'pending' AND l.month_visits = 0)
       OR (p_status = 'overdue' AND l.is_overdue)
       OR (p_status = 'planned_today' AND l.follow_up_date = p_today)
  ),
  page AS (
    SELECT f.* FROM filtered f
    ORDER BY
      -- Overdue list / sort: most days since the last visit first
      CASE WHEN p_status = 'overdue' OR p_sort IN ('overdue', 'md_overdue') THEN coalesce(f.days_since, 0) END DESC NULLS LAST,
      -- My Doctors (md_*): planned today, then birthday today, then (committed list) newest commitment
      CASE WHEN p_sort LIKE 'md\_%' THEN (f.follow_up_date IS NOT DISTINCT FROM p_today) END DESC NULLS LAST,
      CASE WHEN p_sort LIKE 'md\_%' THEN (to_char(f.dob, 'MM-DD') IS NOT DISTINCT FROM v_md) END DESC NULLS LAST,
      CASE WHEN p_sort LIKE 'md\_%' AND p_status = 'committed' THEN f.converted_date END DESC NULLS LAST,
      CASE WHEN p_sort = 'md_highest_sales' THEN f.month_sales END DESC NULLS LAST,
      CASE WHEN p_sort IN ('md_needs_attention', 'needs_attention') THEN coalesce(f.days_since, 9999) END DESC NULLS LAST,
      CASE WHEN p_sort LIKE 'md\_%' AND p_sort <> 'md_alphabetical' THEN f.follow_up_date END ASC NULLS LAST,
      -- Home: visits / sales this month
      CASE WHEN p_sort = 'never_desc' THEN f.month_visits END ASC NULLS LAST,
      CASE WHEN p_sort = 'calls_desc' THEN f.month_visits END DESC NULLS LAST,
      CASE WHEN p_sort = 'sales_desc' THEN f.month_sales END DESC NULLS LAST,
      CASE WHEN p_sort = 'sales_asc'  THEN f.month_sales END ASC NULLS LAST,
      f.name ASC, f.doctor_id ASC
    LIMIT greatest(coalesce(p_limit, 20), 0) OFFSET greatest(coalesce(p_offset, 0), 0)
  )
  SELECT jsonb_build_object(
    'total',   (SELECT count(*) FROM filtered),
    'overdue', (SELECT count(*) FROM listed WHERE listed.is_overdue),
    -- visits on the filtered list (daily report: all visits / visits to committed doctors)
    'filteredVisits', (SELECT coalesce(sum(f.month_visits), 0) FROM filtered f),
    'filteredCommittedVisits', (SELECT coalesce(sum(f.month_visits) FILTER (WHERE f.is_committed), 0) FROM filtered f),
    'summary', (SELECT jsonb_build_object(
                  'doctors', count(*),
                  'visits', coalesce(sum(h.month_visits), 0),
                  'committed', count(*) FILTER (WHERE h.is_committed),
                  'sales', coalesce(sum(h.month_sales), 0),
                  'todayVisits', count(*) FILTER (WHERE p_today = ANY (h.month_visit_days)),
                  'focus', count(*) FILTER (WHERE h.classification = 'focus'))
                FROM hier h),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
                  'doc', p.doc,
                  'headquarter', p.headquarter, 'division', p.division, 'classification', p.classification,
                  'prescribing', p.prescribing, 'isCommitted', p.is_committed,
                  'repName', p.rep_name, 'managerId', p.manager_id, 'managerName', p.manager_name,
                  'monthVisitDays', to_jsonb(p.month_visit_days), 'monthVisits', p.month_visits,
                  'monthSales', round(p.month_sales), 'lastVisit', p.last_visit,
                  'daysSince', p.days_since, 'isOverdue', p.is_overdue)
                ORDER BY rn) FROM (SELECT page.*, row_number() OVER () AS rn FROM page) p), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Birthdays in a month (My Doctors birthday banner): small list, scoped
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_doctor_birthdays(
  p_tenant_id        uuid,
  p_scope_rep_ids    uuid[] DEFAULT NULL,
  p_month            int    DEFAULT NULL,   -- 1..12
  p_division         text   DEFAULT NULL,
  p_rep_id           uuid   DEFAULT NULL,
  p_default_division text   DEFAULT NULL
)
RETURNS TABLE (
  id uuid, name text, dob date, specialty text, area text, city text, clinic_name text,
  converted_date date, prescribing_status text
)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT d.id, d.name, d.dob, d.specialty, d.area, d.city, d.clinic_name, d.converted_date, d.prescribing_status
  FROM public.doctors d
  LEFT JOIN public.employees r ON r.id = d.assigned_rep_id
  WHERE d.tenant_id = p_tenant_id
    AND d.status = 'active'
    AND d.dob IS NOT NULL
    AND extract(month FROM d.dob) = p_month
    AND (p_scope_rep_ids IS NULL OR d.assigned_rep_id = ANY (p_scope_rep_ids))
    AND (p_rep_id IS NULL OR d.assigned_rep_id = p_rep_id)
    AND (p_division IS NULL OR lower(coalesce(nullif(d.division, ''), nullif(r.division, ''), p_default_division)) = lower(p_division))
  ORDER BY extract(day FROM d.dob), d.name
$$;

-- -----------------------------------------------------------------------------
-- 5. Daily Planner pool: doctors not yet planned for the day, page of 10
--    p_sort = 'need'    : visits still owed this month for the planning role, then name
--    p_sort = 'suggest' : "Plan my day" ranking (same rules as before):
--        committed but not billed in 30 days, visits still owed, days overdue for the
--        doctor's priority (A/B/C days), Focus, priority; then the top pick's area; then the rest
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, int, int, int, int);
CREATE OR REPLACE FUNCTION public.app_planner_pool(
  p_tenant_id        uuid,
  p_scope_rep_ids    uuid[]  DEFAULT NULL,
  p_plan_month       text    DEFAULT NULL,   -- 'YYYY-MM' of the plan date
  p_need_role        text    DEFAULT 'rep',  -- rep | area_manager | division_manager
  p_owner_ids        uuid[]  DEFAULT NULL,   -- doctors assigned to these employees (rep / role filter)
  p_division         text    DEFAULT NULL,
  p_exclude_ids      uuid[]  DEFAULT NULL,   -- already planned
  p_search           text    DEFAULT NULL,
  p_rep_target       int     DEFAULT 2,
  p_manager_target   int     DEFAULT 1,
  p_limit            int     DEFAULT 10,
  p_offset           int     DEFAULT 0,
  p_sort             text    DEFAULT 'need',
  p_today            date    DEFAULT NULL,
  p_priority_days    jsonb   DEFAULT '{"A":14,"B":21,"C":30}'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_result jsonb;
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_today date := coalesce(p_today, (now() AT TIME ZONE 'Asia/Kolkata')::date);
BEGIN
  WITH base AS (
    SELECT b.*,
           CASE p_need_role WHEN 'area_manager' THEN b.am_need WHEN 'division_manager' THEN b.dm_need ELSE b.rep_need END AS need
    FROM public.app_pool_base(
      p_tenant_id, p_scope_rep_ids, p_scope_rep_ids,
      -- month window = plan month (an open window would aggregate every visit ever)
      (to_date(coalesce(p_plan_month, to_char(v_today, 'YYYY-MM')) || '-01', 'YYYY-MM-DD')::timestamp AT TIME ZONE 'Asia/Kolkata'),
      ((to_date(coalesce(p_plan_month, to_char(v_today, 'YYYY-MM')) || '-01', 'YYYY-MM-DD') + interval '1 month')::timestamp AT TIME ZONE 'Asia/Kolkata'),
      v_today - 30, v_today, v_today, 15, NULL,
      p_plan_month, p_rep_target, p_manager_target) b
  ),
  filtered AS (
    SELECT * FROM base b
    WHERE (p_owner_ids IS NULL OR b.assigned_rep_id = ANY (p_owner_ids)
           OR b.rep_employee_id = ANY (SELECT x::text FROM unnest(p_owner_ids) x))
      AND (p_division IS NULL OR lower(b.doc->>'division') = lower(p_division))
      AND (p_exclude_ids IS NULL OR NOT (b.doctor_id = ANY (p_exclude_ids)))
      AND (v_q IS NULL OR b.name ILIKE '%' || v_q || '%'
                       OR b.clinic_name ILIKE '%' || v_q || '%'
                       OR b.city ILIKE '%' || v_q || '%')
  ),
  ranked AS (   -- "Plan my day" ranking
    SELECT f.*,
      (f.is_committed AND f.month_sales <= 0) AS promised_not_billed,
      CASE WHEN f.last_visit IS NULL THEN 0
           ELSE greatest(0, (v_today - (f.last_visit AT TIME ZONE 'Asia/Kolkata')::date)
                            - coalesce((p_priority_days ->> upper(coalesce(f.priority, 'C')))::int, 30)) END AS overdue_days,
      (f.classification = 'focus') AS is_focus,
      CASE upper(coalesce(f.priority, 'C')) WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END AS p_weight,
      lower(btrim(coalesce(nullif(f.area, ''), f.city, ''))) AS area_key
    FROM filtered f
  ),
  ordered AS (
    SELECT r.*, row_number() OVER (ORDER BY r.promised_not_billed DESC, r.need DESC, r.overdue_days DESC,
                                           r.is_focus DESC, r.p_weight ASC, r.name ASC, r.doctor_id ASC) AS rank_no
    FROM ranked r
  ),
  top_area AS (SELECT area_key FROM ordered WHERE rank_no = 1),
  page AS (
    SELECT o.* FROM ordered o
    ORDER BY
      CASE WHEN p_sort = 'suggest' THEN
        CASE WHEN o.promised_not_billed OR o.need > 0 OR o.overdue_days > 0 OR o.is_focus THEN 0
             WHEN o.area_key <> '' AND o.area_key = (SELECT area_key FROM top_area) THEN 1
             ELSE 2 END END ASC NULLS LAST,
      CASE WHEN p_sort = 'suggest' THEN o.rank_no END ASC NULLS LAST,
      o.need DESC, o.name ASC, o.doctor_id ASC
    LIMIT greatest(coalesce(p_limit, 10), 0) OFFSET greatest(coalesce(p_offset, 0), 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('doc', p.doc, 'need', p.need) ORDER BY rn)
                      FROM (SELECT page.*, row_number() OVER () AS rn FROM page) p), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_team_scope(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_pool_base(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, int, text, text, int, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_doctor_page(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, int, text, text, uuid, uuid, text, text, text, text, int, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_doctor_birthdays(uuid, uuid[], int, text, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, int, int, int, int, text, date, jsonb) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Team roster: one row per rep / area manager (Home team table, CEO people)
-- -----------------------------------------------------------------------------
--   People shown: rep -> self; area_manager -> self + direct reports;
--   division_manager -> team without the DM; ceo/admin -> everyone; p_focus_id -> only that person.
--   twice / once / never use the person's OWN visits to the doctors assigned to them.
--   own_visits = every visit by the person in the window (any doctor).
--   pool_visits / sales = visit days and sales on the person's doctors by the viewer's team.
CREATE OR REPLACE FUNCTION public.app_team_roster(
  p_tenant_id        uuid,
  p_viewer_id        uuid,
  p_role             text,
  p_focus_id         uuid        DEFAULT NULL,
  p_month_start      timestamptz DEFAULT NULL,
  p_month_end        timestamptz DEFAULT NULL,
  p_sales_start      date        DEFAULT NULL,
  p_sales_end        date        DEFAULT NULL,
  p_commit_start     date        DEFAULT NULL,   -- newly committed window (NULL = none counted)
  p_commit_end       date        DEFAULT NULL,
  p_default_division text        DEFAULT NULL,
  p_division         text        DEFAULT NULL,
  p_manager_id       uuid        DEFAULT NULL,
  p_search           text        DEFAULT NULL,   -- person name contains
  p_sort             text        DEFAULT 'never_desc',
  p_limit            int         DEFAULT 1000,
  p_offset           int         DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_scope  uuid[] := public.app_team_scope(p_tenant_id, p_viewer_id, p_role);
  v_q      text   := nullif(btrim(coalesce(p_search, '')), '');
  v_result jsonb;
BEGIN
  IF p_focus_id IS NOT NULL AND v_scope IS NOT NULL AND NOT (p_focus_id = ANY (v_scope)) THEN
    p_focus_id := NULL;   -- outside the viewer's team: ignore
  END IF;
  IF p_focus_id IS NOT NULL THEN v_scope := ARRAY[p_focus_id]; END IF;

  WITH people AS (
    SELECT e.id, e.name, e.role::text AS role, e.division, e.territory, e.manager_id
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
      AND e.role::text IN ('rep', 'area_manager')
      AND CASE
            WHEN p_focus_id IS NOT NULL THEN e.id = p_focus_id
            WHEN p_role = 'rep' THEN e.id = p_viewer_id
            WHEN p_role = 'area_manager' THEN e.manager_id = p_viewer_id OR e.id = p_viewer_id
            WHEN p_role = 'division_manager' THEN e.id = ANY (v_scope) AND e.id <> p_viewer_id
            ELSE true
          END
      AND (p_division IS NULL OR lower(coalesce(nullif(e.division, ''), p_default_division)) = lower(p_division))
      AND (p_manager_id IS NULL OR e.manager_id = p_manager_id)
      AND (v_q IS NULL OR e.name ILIKE '%' || v_q || '%')
  ),
  docs AS (
    SELECT d.id, d.assigned_rep_id, coalesce(nullif(d.classification, ''), 'focus') AS classification, d.converted_date
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active'
      AND d.assigned_rep_id IN (SELECT id FROM people)
  ),
  v AS (   -- visits in the window by the viewer's team (people are always inside it)
    SELECT vv.doctor_id, vv.rep_id, (vv.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS vday
    FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id
      AND (p_month_start IS NULL OR vv.visit_date >= p_month_start)
      AND (p_month_end   IS NULL OR vv.visit_date <= p_month_end)
      AND (v_scope IS NULL OR vv.rep_id = ANY (v_scope))
  ),
  own AS (   -- the person's own visits per doctor
    SELECT v.rep_id, v.doctor_id, count(*)::int AS n FROM v WHERE v.rep_id IN (SELECT id FROM people) GROUP BY 1, 2
  ),
  own_all AS (SELECT rep_id, sum(n)::int AS n FROM own GROUP BY 1),
  pool_days AS (   -- distinct visit days per doctor by the team
    SELECT v.doctor_id, count(DISTINCT v.vday)::int AS days FROM v WHERE v.doctor_id IN (SELECT id FROM docs) GROUP BY 1
  ),
  sal AS (
    SELECT s.doctor_id, coalesce(sum(s.total_value), 0) AS total
    FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id AND s.doctor_id IN (SELECT id FROM docs)
      AND (p_sales_start IS NULL OR s.log_date >= p_sales_start)
      AND (p_sales_end   IS NULL OR s.log_date <= p_sales_end)
      AND (v_scope IS NULL OR s.rep_id = ANY (v_scope))
    GROUP BY 1
  ),
  per_doc AS (
    SELECT d.*, coalesce(o.n, 0) AS own_n, coalesce(pd.days, 0) AS pool_days, coalesce(sl.total, 0) AS sales,
           (p_commit_start IS NOT NULL AND d.converted_date BETWEEN p_commit_start AND p_commit_end) AS is_new
    FROM docs d
    LEFT JOIN own o ON o.rep_id = d.assigned_rep_id AND o.doctor_id = d.id
    LEFT JOIN pool_days pd ON pd.doctor_id = d.id
    LEFT JOIN sal sl ON sl.doctor_id = d.id
  ),
  rows AS (
    SELECT p.id, p.name, p.role, p.manager_id, m.name AS manager_name,
           coalesce(nullif(p.division, ''), p_default_division) AS division,
           coalesce(nullif(p.territory, ''), 'Headquarter') AS headquarter,
           count(pd.id)::int AS total_doctors,
           count(pd.id) FILTER (WHERE pd.own_n >= 2)::int AS twice,
           count(pd.id) FILTER (WHERE pd.own_n = 1)::int AS once,
           count(pd.id) FILTER (WHERE pd.own_n = 0)::int AS never,
           count(pd.id) FILTER (WHERE pd.classification = 'focus')::int AS focus_doctors,
           count(pd.id) FILTER (WHERE pd.classification = 'focus' AND pd.own_n >= 2)::int AS focus_twice,
           count(pd.id) FILTER (WHERE pd.classification = 'focus' AND pd.own_n = 1)::int AS focus_once,
           count(pd.id) FILTER (WHERE pd.classification = 'focus' AND pd.own_n = 0)::int AS focus_never,
           count(pd.id) FILTER (WHERE pd.is_new)::int AS newly_committed,
           count(pd.id) FILTER (WHERE pd.is_new AND pd.classification = 'focus')::int AS focus_newly_committed,
           coalesce(sum(pd.pool_days), 0)::int AS pool_visits,
           round(coalesce(sum(pd.sales), 0)) AS sales,
           coalesce(max(oa.n), 0) AS own_visits
    FROM people p
    LEFT JOIN public.employees m ON m.id = p.manager_id AND m.id <> p.id AND m.status = 'active'
    LEFT JOIN per_doc pd ON pd.assigned_rep_id = p.id
    LEFT JOIN own_all oa ON oa.rep_id = p.id
    GROUP BY p.id, p.name, p.role, p.manager_id, m.name, p.division, p.territory
  ),
  page AS (
    SELECT * FROM rows r
    ORDER BY
      CASE WHEN p_sort = 'never_desc' THEN r.never END DESC NULLS LAST,
      CASE WHEN p_sort = 'calls_desc' THEN r.pool_visits END DESC NULLS LAST,
      CASE WHEN p_sort = 'sales_desc' THEN r.sales END DESC NULLS LAST,
      CASE WHEN p_sort = 'sales_asc'  THEN r.sales END ASC NULLS LAST,
      r.name ASC, r.id ASC
    LIMIT greatest(coalesce(p_limit, 1000), 0) OFFSET greatest(coalesce(p_offset, 0), 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM rows),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'repId', p.id, 'repName', p.name, 'role', p.role, 'managerId', p.manager_id, 'managerName', p.manager_name,
        'division', p.division, 'headquarter', p.headquarter, 'totalDoctors', p.total_doctors,
        'doctorsTwice', p.twice, 'doctorsOnce', p.once, 'doctorsNever', p.never,
        'focusOnlyCount', p.focus_doctors, 'focusTwice', p.focus_twice, 'focusOnce', p.focus_once, 'focusNever', p.focus_never,
        'newlyCommitted', p.newly_committed, 'focusNewlyCommitted', p.focus_newly_committed,
        'poolVisits', p.pool_visits, 'sales', p.sales, 'ownVisits', p.own_visits) ORDER BY rn)
      FROM (SELECT page.*, row_number() OVER () AS rn FROM page) p), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Leaderboard inputs per employee: days at the daily target, newly committed doctors
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_person_points(
  p_tenant_id     uuid,
  p_start         timestamptz,
  p_end           timestamptz,
  p_daily_target  int,
  p_commit_start  date DEFAULT NULL,
  p_commit_end    date DEFAULT NULL
)
RETURNS TABLE (employee_id uuid, target_days int, committed_doctors int)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  WITH daily AS (
    SELECT v.rep_id, (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS day, count(*) AS n
    FROM public.visits v
    WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    GROUP BY 1, 2
  ),
  td AS (SELECT rep_id, count(*) FILTER (WHERE n >= p_daily_target)::int AS days FROM daily GROUP BY 1),
  cm AS (
    SELECT d.assigned_rep_id AS rep_id, count(*)::int AS n
    FROM public.doctors d
    WHERE p_commit_start IS NOT NULL AND d.tenant_id = p_tenant_id
      AND d.converted_date BETWEEN p_commit_start AND p_commit_end AND d.assigned_rep_id IS NOT NULL
    GROUP BY 1
  )
  SELECT coalesce(td.rep_id, cm.rep_id), coalesce(td.days, 0), coalesce(cm.n, 0)
  FROM td FULL JOIN cm ON cm.rep_id = td.rep_id
$$;

-- -----------------------------------------------------------------------------
-- 8. Visits per IST day and role (CEO daily chart + monthly trend), active employees
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_visits_by_day_role(
  p_tenant_id uuid,
  p_start     timestamptz,
  p_end       timestamptz,
  p_division  text DEFAULT NULL
)
RETURNS TABLE (visit_day date, role text, visits int)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date, e.role::text, count(*)::int
  FROM public.visits v
  JOIN public.employees e ON e.id = v.rep_id AND e.status = 'active'
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_division IS NULL OR lower(e.division) = lower(p_division))
  GROUP BY 1, 2
  ORDER BY 1, 2
$$;

-- -----------------------------------------------------------------------------
-- 9. Secondary sales totals for a month (CEO tile)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_secondary_totals(
  p_tenant_id uuid,
  p_month     text,
  p_division  text DEFAULT NULL
)
RETURNS TABLE (sec numeric, fo numeric, total numeric)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT coalesce(sum(s.sec_value), 0), coalesce(sum(s.fo_value), 0), coalesce(sum(s.total_value), 0)
  FROM public.secondary_sales s
  WHERE s.tenant_id = p_tenant_id AND s.month_year = p_month
    AND (p_division IS NULL OR s.division = p_division)
$$;

GRANT EXECUTE ON FUNCTION public.app_team_roster(uuid, uuid, text, uuid, timestamptz, timestamptz, date, date, date, date, text, text, uuid, text, text, int, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_person_points(uuid, timestamptz, timestamptz, int, date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_visits_by_day_role(uuid, timestamptz, timestamptz, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_secondary_totals(uuid, text, text) TO authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 9b. Visits per IST day for a team (Visits calendar), one row per day
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_visits_by_day(
  p_tenant_id uuid,
  p_start     timestamptz,
  p_end       timestamptz,
  p_rep_ids   uuid[] DEFAULT NULL   -- NULL = whole tenant
)
RETURNS TABLE (visit_day date, visits int)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date, count(*)::int
  FROM public.visits v
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY 1
  ORDER BY 1
$$;
GRANT EXECUTE ON FUNCTION public.rpt_visits_by_day(uuid, timestamptz, timestamptz, uuid[]) TO authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 9c. Last visit per employee since a date (App Analytics "last active")
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_last_visit_by_employee(
  p_tenant_id uuid,
  p_since     timestamptz
)
RETURNS TABLE (employee_id uuid, last_visit timestamptz)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  SELECT v.rep_id, max(coalesce(v.visit_date, v.created_at))
  FROM public.visits v
  WHERE v.tenant_id = p_tenant_id AND v.created_at >= p_since AND v.rep_id IS NOT NULL
  GROUP BY v.rep_id
$$;
GRANT EXECUTE ON FUNCTION public.rpt_last_visit_by_employee(uuid, timestamptz) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 10. Executive Reports: prescription continuity page (12 months to p_to_month)
-- -----------------------------------------------------------------------------
--   Same rules as before (reportsService): committed = converted_date or a visit marked
--   committed in the selected timeframe; status Critical Slippage Risk = sales before the
--   last two months and none in the last two; Consistent = billed 6+ months, or 3+ with
--   sales in the latest month; Fluctuating = billed at least once; else Never Prescribed.
--   Every number (stats, chips, trend) follows the division filter.
CREATE OR REPLACE FUNCTION public.rpt_continuity_page(
  p_tenant_id  uuid,
  p_to_month   text,                    -- 'YYYY-MM' (current IST month)
  p_division   text        DEFAULT NULL,
  p_tf_start   timestamptz DEFAULT NULL,  -- timeframe for "committed on a visit"
  p_tf_end     timestamptz DEFAULT NULL,
  p_manager    text        DEFAULT NULL,  -- area manager name ('Direct / General' when none)
  p_rep        text        DEFAULT NULL,  -- rep name
  p_territory  text        DEFAULT NULL,
  p_filter     text        DEFAULT 'ALL', -- ALL | SLIPPING_ONLY | ACTIVE_COMMITTED | UNBILLED_COMMITTED | ALL_COMMITTED
  p_limit      int         DEFAULT 10,
  p_offset     int         DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_from  date := (to_date(p_to_month || '-01', 'YYYY-MM-DD') - interval '11 months')::date;
  v_to    date := (to_date(p_to_month || '-01', 'YYYY-MM-DD') + interval '1 month')::date;
  v_result jsonb;
BEGIN
  WITH months AS (
    SELECT to_char(gs, 'YYYY-MM') AS mk, row_number() OVER (ORDER BY gs)::int AS idx,
           to_char(gs, 'Mon') || ' ''' || to_char(gs, 'YY') AS label
    FROM generate_series(v_from, v_to - 1, interval '1 month') gs
  ),
  emp AS (
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.territory
    FROM public.employees e WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  d AS (
    SELECT doc.id, doc.name, coalesce(doc.specialty, 'General') AS specialty,
           coalesce(nullif(doc.city, ''), nullif(r.territory, ''), 'General') AS territory,
           coalesce(nullif(doc.division, ''), nullif(r.division, ''), 'General') AS division,
           coalesce(r.name, 'Unassigned') AS rep_name,
           coalesce(m.name, 'Direct / General') AS manager_name,
           doc.converted_date
    FROM public.doctors doc
    LEFT JOIN emp r ON r.id = doc.assigned_rep_id
    LEFT JOIN emp m ON m.id = r.manager_id
    WHERE doc.tenant_id = p_tenant_id AND doc.status = 'active'
  ),
  scoped AS (SELECT * FROM d WHERE p_division IS NULL OR lower(d.division) = lower(p_division)),
  cv AS (   -- committed on a visit in the timeframe
    SELECT DISTINCT v.doctor_id FROM public.visits v
    WHERE v.tenant_id = p_tenant_id AND v.committed
      AND (p_tf_start IS NULL OR v.visit_date >= p_tf_start) AND (p_tf_end IS NULL OR v.visit_date <= p_tf_end)
  ),
  vm AS (
    SELECT v.doctor_id, to_char(v.visit_date AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS mk, count(*)::int AS n
    FROM public.visits v
    WHERE v.tenant_id = p_tenant_id
      AND v.visit_date >= (v_from::timestamp AT TIME ZONE 'Asia/Kolkata') AND v.visit_date < (v_to::timestamp AT TIME ZONE 'Asia/Kolkata')
    GROUP BY 1, 2
  ),
  sm AS (
    SELECT s.doctor_id, to_char(s.log_date, 'YYYY-MM') AS mk, coalesce(sum(s.total_value), 0) AS total
    FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id AND s.doctor_id IS NOT NULL AND s.log_date >= v_from AND s.log_date < v_to
    GROUP BY 1, 2
  ),
  smr AS (   -- monthly sales rounded the same way the screen shows them
    SELECT sm.doctor_id, sm.mk, round(sm.total) AS total FROM sm
  ),
  per AS (
    SELECT sc.id,
      coalesce(sum(x.total), 0) AS lifetime,
      count(x.total) FILTER (WHERE x.total > 0)::int AS billed,
      coalesce(max(x.total) FILTER (WHERE x.mk = p_to_month), 0) AS latest,
      coalesce(max(x.total) FILTER (WHERE x.mk = to_char(v_to - interval '2 months', 'YYYY-MM')), 0) AS prev,
      coalesce(bool_or(x.total > 0) FILTER (WHERE x.mk < to_char(v_to - interval '2 months', 'YYYY-MM')), false) AS prior,
      coalesce(round(avg(x.total) FILTER (WHERE x.total > 0)), 0) AS avg_active
    FROM scoped sc LEFT JOIN smr x ON x.doctor_id = sc.id
    GROUP BY sc.id
  ),
  rows AS (
    SELECT sc.*, per.lifetime, per.billed,
      (sc.converted_date IS NOT NULL OR cv.doctor_id IS NOT NULL) AS is_committed,
      CASE
        WHEN per.prior AND per.latest = 0 AND per.prev = 0 THEN 'Critical Slippage Risk'
        WHEN per.billed >= 6 OR (per.billed >= 3 AND per.latest > 0) THEN 'Consistent Prescriber'
        WHEN per.billed > 0 THEN 'Fluctuating Prescriber'
        ELSE 'Never Prescribed' END AS status,
      per.avg_active
    FROM scoped sc JOIN per ON per.id = sc.id LEFT JOIN cv ON cv.doctor_id = sc.id
  ),
  listed AS (
    SELECT * FROM rows r
    WHERE (p_manager IS NULL OR r.manager_name = p_manager)
      AND (p_rep IS NULL OR r.rep_name = p_rep)
      AND (p_territory IS NULL OR r.territory = p_territory)
  ),
  filtered AS (
    SELECT * FROM listed l
    WHERE coalesce(p_filter, 'ALL') = 'ALL'
       OR (p_filter = 'SLIPPING_ONLY' AND l.status = 'Critical Slippage Risk')
       OR (p_filter = 'ACTIVE_COMMITTED' AND l.is_committed AND l.status <> 'Critical Slippage Risk' AND l.lifetime > 0)
       OR (p_filter = 'UNBILLED_COMMITTED' AND l.is_committed AND l.lifetime = 0)
       OR (p_filter = 'ALL_COMMITTED' AND l.is_committed)
  ),
  page AS (
    SELECT * FROM filtered f
    ORDER BY (f.status = 'Critical Slippage Risk') DESC, f.is_committed DESC, f.lifetime DESC, f.id ASC
    LIMIT greatest(coalesce(p_limit, 10), 0) OFFSET greatest(coalesce(p_offset, 0), 0)
  ),
  trend AS (   -- last 6 months, doctors in the division scope
    SELECT m.idx, m.mk, m.label,
      coalesce((SELECT sum(x.total) FROM smr x JOIN scoped sc ON sc.id = x.doctor_id WHERE x.mk = m.mk), 0) AS sales,
      coalesce((SELECT sum(v.n) FROM vm v JOIN scoped sc ON sc.id = v.doctor_id WHERE v.mk = m.mk), 0)::int AS visits
    FROM months m WHERE m.idx > 6
  ),
  page_months AS (   -- the 12-month detail only for the rows on this page
    SELECT p.id, jsonb_agg(jsonb_build_object('monthKey', m.mk, 'monthLabel', m.label,
             'salesRevenue', coalesce(x.total, 0), 'visitsCount', coalesce(v.n, 0)) ORDER BY m.idx) AS months
    FROM page p CROSS JOIN months m
    LEFT JOIN smr x ON x.doctor_id = p.id AND x.mk = m.mk
    LEFT JOIN vm v ON v.doctor_id = p.id AND v.mk = m.mk
    GROUP BY p.id
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'stats', (SELECT jsonb_build_object(
        'all', count(*),
        'committed', count(*) FILTER (WHERE r.is_committed),
        'slipping', count(*) FILTER (WHERE r.status = 'Critical Slippage Risk'),
        'activeCommitted', count(*) FILTER (WHERE r.is_committed AND r.status <> 'Critical Slippage Risk' AND r.lifetime > 0),
        'unbilledCommitted', count(*) FILTER (WHERE r.is_committed AND r.lifetime = 0),
        'riskAnnual', coalesce(sum(r.avg_active * 12) FILTER (WHERE r.status = 'Critical Slippage Risk'), 0))
      FROM rows r),
    'trend', coalesce((SELECT jsonb_agg(jsonb_build_object('monthKey', t.mk, 'monthLabel', t.label, 'totalSales', t.sales, 'totalVisits', t.visits) ORDER BY t.idx) FROM trend t), '[]'::jsonb),
    'filters', jsonb_build_object(
        'managers', coalesce((SELECT jsonb_agg(DISTINCT coalesce(m.name, 'Direct / General')) FROM emp r LEFT JOIN emp m ON m.id = r.manager_id WHERE r.role = 'rep' AND (p_division IS NULL OR lower(r.division) = lower(p_division))), '[]'::jsonb),
        'reps', coalesce((SELECT jsonb_agg(DISTINCT r.name) FROM emp r WHERE r.role = 'rep' AND (p_division IS NULL OR lower(r.division) = lower(p_division))), '[]'::jsonb),
        'territories', coalesce((SELECT jsonb_agg(DISTINCT r.territory) FROM emp r WHERE r.role = 'rep' AND r.territory IS NOT NULL AND (p_division IS NULL OR lower(r.division) = lower(p_division))), '[]'::jsonb)),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'doctorId', p.id, 'doctorName', p.name, 'specialty', p.specialty, 'territory', p.territory, 'division', p.division,
        'repName', p.rep_name, 'areaManagerName', p.manager_name, 'isCommitted', p.is_committed,
        'convertedDate', p.converted_date, 'months', pm.months, 'lifetimeSales', p.lifetime,
        'recentMonthsBilledCount', p.billed, 'totalEvaluatedMonths', 12, 'status', p.status,
        'riskRevenueAtStake', CASE WHEN p.status = 'Critical Slippage Risk' THEN p.avg_active ELSE 0 END) ORDER BY rn)
      FROM (SELECT page.*, row_number() OVER () AS rn FROM page) p JOIN page_months pm ON pm.id = p.id), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 11. Executive Reports: missing birthday / anniversary per rep (one row per rep)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_missing_details(
  p_tenant_id uuid,
  p_division  text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  WITH emp AS (
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.territory
    FROM public.employees e WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  reps AS (
    SELECT r.*, coalesce(m.name, 'Direct / General') AS manager_name
    FROM emp r LEFT JOIN emp m ON m.id = r.manager_id
    WHERE r.role = 'rep' AND (p_division IS NULL OR lower(r.division) = lower(p_division))
  ),
  agg AS (
    SELECT r.id, r.name, r.division, r.manager_name,
           coalesce(nullif(r.territory, ''), nullif(r.division, ''), 'General') AS territory,
           count(d.id)::int AS total,
           count(d.id) FILTER (WHERE d.dob IS NOT NULL)::int AS with_dob,
           count(d.id) FILTER (WHERE d.anniversary IS NOT NULL)::int AS with_anniv,
           count(d.id) FILTER (WHERE d.dob IS NULL OR d.anniversary IS NULL)::int AS missing_any
    FROM reps r
    LEFT JOIN public.doctors d ON d.assigned_rep_id = r.id AND d.tenant_id = p_tenant_id AND d.status = 'active'
    GROUP BY r.id, r.name, r.division, r.manager_name, r.territory
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'repId', a.id, 'repName', a.name, 'division', a.division, 'areaManagerName', a.manager_name, 'territory', a.territory,
    'totalDoctors', a.total, 'withBirthday', a.with_dob, 'withAnniversary', a.with_anniv, 'missingCount', a.missing_any,
    'missingBirthdayPct', CASE WHEN a.total > 0 THEN round(((a.total - a.with_dob)::numeric / a.total) * 100) ELSE 0 END,
    'missingAnniversaryPct', CASE WHEN a.total > 0 THEN round(((a.total - a.with_anniv)::numeric / a.total) * 100) ELSE 0 END)
    ORDER BY CASE WHEN a.total > 0 THEN round(((a.total - a.with_dob)::numeric / a.total) * 100) ELSE 0 END DESC, a.name), '[]'::jsonb)
  FROM agg a
$$;

-- Doctors of one rep missing a birthday or anniversary (drill-down, loaded when opened)
CREATE OR REPLACE FUNCTION public.rpt_missing_details_doctors(
  p_tenant_id   uuid,
  p_rep_id      uuid,
  p_tf_start    timestamptz DEFAULT NULL,
  p_tf_end      timestamptz DEFAULT NULL,
  p_sales_start date        DEFAULT NULL,
  p_sales_end   date        DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off   -- compiling these queries costs more than running them (1.8 s vs 0.2 s measured)
AS $$
  WITH docs AS (
    SELECT d.* FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND d.assigned_rep_id = p_rep_id
      AND (d.dob IS NULL OR d.anniversary IS NULL)
  ),
  v AS (
    SELECT v.doctor_id, count(*) FILTER (WHERE v.rep_id = p_rep_id)::int AS rep_calls,
           count(*) FILTER (WHERE v.rep_id <> p_rep_id)::int AS mgr_calls, count(*)::int AS total,
           bool_or(v.committed) AS committed_visit, max(v.visit_date)::timestamptz AS last_visit
    FROM public.visits v
    WHERE v.tenant_id = p_tenant_id AND v.doctor_id IN (SELECT id FROM docs)
      AND (p_tf_start IS NULL OR v.visit_date >= p_tf_start) AND (p_tf_end IS NULL OR v.visit_date <= p_tf_end)
    GROUP BY 1
  ),
  s AS (
    SELECT s.doctor_id, coalesce(sum(s.total_value), 0) AS total FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id AND s.doctor_id IN (SELECT id FROM docs)
      AND (p_sales_start IS NULL OR s.log_date >= p_sales_start) AND (p_sales_end IS NULL OR s.log_date <= p_sales_end)
    GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'doctorId', d.id, 'doctorName', d.name, 'specialty', coalesce(d.specialty, 'General'), 'territory', coalesce(nullif(d.city, ''), 'General'),
    'division', d.division, 'isCommitted', (d.converted_date IS NOT NULL OR coalesce(v.committed_visit, false)),
    'repCalls', coalesce(v.rep_calls, 0), 'managerCalls', coalesce(v.mgr_calls, 0), 'totalCalls', coalesce(v.total, 0),
    'totalSales', round(coalesce(s.total, 0)),
    'lastVisitDate', CASE WHEN v.last_visit IS NULL THEN NULL ELSE to_char(v.last_visit AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') END,
    'dob', d.dob, 'anniversary', d.anniversary,
    'statusLabel', CASE WHEN d.dob IS NULL AND d.anniversary IS NULL THEN 'Missing DOB & Anniv' WHEN d.dob IS NULL THEN 'Missing DOB' ELSE 'Missing Anniv' END)
    ORDER BY d.name), '[]'::jsonb)
  FROM docs d LEFT JOIN v ON v.doctor_id = d.id LEFT JOIN s ON s.doctor_id = d.id
$$;

GRANT EXECUTE ON FUNCTION public.rpt_continuity_page(uuid, text, text, timestamptz, timestamptz, text, text, text, text, int, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_missing_details(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_missing_details_doctors(uuid, uuid, timestamptz, timestamptz, date, date) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 12. RLS: evaluate the tenant lookup once per query, not once per row
-- -----------------------------------------------------------------------------
-- Policies written as  tenant_id = get_user_tenant_id()  may run the function (a
-- lookup in employees) for every row scanned. Wrapping it as (SELECT get_user_tenant_id())
-- lets Postgres compute it once per statement (Supabase "auth_rls_initplan" advice).
-- Same rule, same result: only the evaluation changes. Policies already wrapped are skipped.
DO $rls$
DECLARE
  pol record;
  new_qual  text;
  new_check text;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (qual ~ '(^|[^.])get_user_tenant_id\(\)' OR with_check ~ '(^|[^.])get_user_tenant_id\(\)')
  LOOP
    new_qual  := CASE WHEN pol.qual IS NULL OR pol.qual ILIKE '%SELECT get_user_tenant_id()%' THEN pol.qual
                      ELSE replace(pol.qual, 'get_user_tenant_id()', '(SELECT get_user_tenant_id())') END;
    new_check := CASE WHEN pol.with_check IS NULL OR pol.with_check ILIKE '%SELECT get_user_tenant_id()%' THEN pol.with_check
                      ELSE replace(pol.with_check, 'get_user_tenant_id()', '(SELECT get_user_tenant_id())') END;
    IF new_qual IS DISTINCT FROM pol.qual THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', pol.policyname, pol.schemaname, pol.tablename, new_qual);
    END IF;
    IF new_check IS DISTINCT FROM pol.with_check THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)', pol.policyname, pol.schemaname, pol.tablename, new_check);
    END IF;
    IF new_qual IS DISTINCT FROM pol.qual OR new_check IS DISTINCT FROM pol.with_check THEN
      RAISE NOTICE 'RLS policy % on % now evaluates the tenant once per query', pol.policyname, pol.tablename;
    END IF;
  END LOOP;
END
$rls$;

-- Make the new functions visible to the API immediately
NOTIFY pgrst, 'reload schema';
