-- =============================================================================
-- Migration v27: only active doctors count, everywhere
-- =============================================================================
-- Why: lists already showed only active doctors, but five functions still counted
-- visits (or commitments) on deactivated doctors, so totals on the CEO chart,
-- visits calendar, team roster, leaderboard and cadence scoreboard did not match
-- the doctor lists.
--
-- What: the same functions as before, with visits joined to active doctors:
--   app_person_points       leaderboard: daily-target days, newly committed
--   rpt_visits_by_day_role  CEO daily chart and 6-month trend
--   rpt_visits_by_day       Visits calendar
--   app_team_roster         Home team table / CEO people rows (own_visits, pool_visits)
--   rpt_cadence_scoreboard  cadence scoreboard (all_visits, streak)
--   rpt_daily_rep_counts    CEO daily per-rep visit table
--
-- Not changed on purpose: rpt_last_visit_by_employee (App Analytics "last active")
-- measures whether an employee used the app, not doctor coverage.
--
-- Run after v26. Safe to run more than once. No data is changed or deleted.
-- Signatures are unchanged, so existing GRANTs stay in place.
-- =============================================================================

-- 1. Leaderboard inputs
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
    JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
    WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    GROUP BY 1, 2
  ),
  td AS (SELECT rep_id, count(*) FILTER (WHERE n >= p_daily_target)::int AS days FROM daily GROUP BY 1),
  cm AS (
    SELECT d.assigned_rep_id AS rep_id, count(*)::int AS n
    FROM public.doctors d
    WHERE p_commit_start IS NOT NULL AND d.tenant_id = p_tenant_id AND d.status = 'active'
      AND d.converted_date BETWEEN p_commit_start AND p_commit_end AND d.assigned_rep_id IS NOT NULL
    GROUP BY 1
  )
  SELECT coalesce(td.rep_id, cm.rep_id), coalesce(td.days, 0), coalesce(cm.n, 0)
  FROM td FULL JOIN cm ON cm.rep_id = td.rep_id
$$;

-- 2. CEO daily chart / trend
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
  JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_division IS NULL OR lower(e.division) = lower(p_division))
  GROUP BY 1, 2
  ORDER BY 1, 2
$$;

-- 3. Visits calendar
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
  JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY 1
  ORDER BY 1
$$;

-- 4. Team roster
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
    JOIN public.doctors dd ON dd.id = vv.doctor_id AND dd.status = 'active'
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

-- 5. Cadence scoreboard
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
    FROM public.visits vv
    JOIN public.doctors dd ON dd.id = vv.doctor_id AND dd.status = 'active'
    CROSS JOIN bounds b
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
    JOIN public.doctors dd ON dd.id = vv.doctor_id AND dd.status = 'active'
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

-- 6. Daily rep counts (CEO daily table)
CREATE OR REPLACE FUNCTION public.rpt_daily_rep_counts(
  p_tenant_id uuid,
  p_start     timestamptz,
  p_end       timestamptz
)
RETURNS TABLE (
  rep_id          uuid,
  visit_day       date,
  visit_count     integer,
  committed_count integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT v.rep_id,
         (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS visit_day,
         count(*)::int,
         (count(*) FILTER (WHERE v.committed))::int
  FROM public.visits v
  JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
  WHERE v.tenant_id = p_tenant_id
    AND v.visit_date >= p_start
    AND v.visit_date <= p_end
  GROUP BY 1, 2
$$;

NOTIFY pgrst, 'reload schema';
