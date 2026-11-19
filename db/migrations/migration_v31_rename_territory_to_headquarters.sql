-- =============================================================================
-- Migration v31: Rename territory column to headquarters
-- =============================================================================
-- Enforces Headquarters Terminology Law (zero "territory" in schema and code).
--
-- 1. Rename columns:
--    - doctors.territory -> doctors.headquarters
--    - employees.territory -> employees.headquarters
-- 2. Update dependent SQL functions:
--    - public.app_pool_base
--    - public.app_team_roster
--    - public.rpt_continuity_page
--    - public.rpt_missing_details
--    - public.rpt_missing_details_doctors
-- =============================================================================

-- 1. Table Column Renames
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'doctors' AND column_name = 'territory'
  ) THEN
    ALTER TABLE public.doctors RENAME COLUMN territory TO headquarters;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'employees' AND column_name = 'territory'
  ) THEN
    ALTER TABLE public.employees RENAME COLUMN territory TO headquarters;
  END IF;
END $$;

-- 2. Function: app_pool_base
DROP FUNCTION IF EXISTS public.app_pool_base(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, integer, text, text, integer, integer);
CREATE FUNCTION public.app_pool_base(
  p_tenant_id uuid,
  p_scope_rep_ids uuid[] DEFAULT NULL::uuid[],
  p_visitor_ids uuid[] DEFAULT NULL::uuid[],
  p_month_start timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_month_end timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_sales_start date DEFAULT NULL::date,
  p_sales_end date DEFAULT NULL::date,
  p_today date DEFAULT NULL::date,
  p_overdue_days integer DEFAULT 15,
  p_default_division text DEFAULT NULL::text,
  p_cadence_month text DEFAULT NULL::text,
  p_rep_target integer DEFAULT 2,
  p_manager_target integer DEFAULT 1
)
RETURNS TABLE(
  doctor_id uuid,
  doc jsonb,
  name text,
  specialty text,
  clinic_name text,
  area text,
  city text,
  headquarter text,
  division text,
  classification text,
  prescribing text,
  is_committed boolean,
  converted_date date,
  follow_up_date date,
  dob date,
  created_at timestamp with time zone,
  assigned_rep_id uuid,
  rep_employee_id text,
  rep_name text,
  rep_role text,
  manager_id uuid,
  manager_name text,
  month_visit_days date[],
  month_visits integer,
  month_sales numeric,
  last_visit timestamp with time zone,
  days_since integer,
  is_overdue boolean,
  rep_need integer,
  am_need integer,
  dm_need integer
)
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
SET jit TO 'off'
SET plan_cache_mode TO 'force_custom_plan'
AS $function$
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
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.headquarters
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  d0 AS (
    SELECT d.*,
           r.name AS r_name, r.role AS r_role, r.manager_id AS r_manager_id, r.division AS r_division, r.headquarters AS r_headquarters,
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
  mv AS (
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
  lv AS (
    SELECT v.doctor_id, max(v.visit_date) AS last_visit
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
  cv AS (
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
      'id', d0.id, 'name', d0.name, 'specialty', d0.specialty,
      'clinic_name', d0.clinic_name, 'city', d0.city, 'area', d0.area, 'phone', d0.phone,
      'behavior_notes', d0.behavior_notes,
      'assigned_rep_id', d0.assigned_rep_id, 'follow_up_date', d0.follow_up_date, 'status', d0.status,
      'created_at', d0.created_at, 'dob', d0.dob, 'anniversary', d0.anniversary,
      'rep_employee_id', d0.rep_employee_id, 'division', d0.division,
      'headquarters', d0.headquarters, 'territory', d0.headquarters,
      'converted_date', d0.converted_date, 'prescribing_status', d0.prescribing_status,
      'classification', d0.classification),
    d0.name, d0.specialty, d0.clinic_name, d0.area, d0.city,
    coalesce(nullif(d0.headquarters, ''), nullif(d0.r_headquarters, ''), 'Unassigned'),
    coalesce(nullif(d0.division, ''), nullif(d0.r_division, ''), p_default_division),
    coalesce(nullif(d0.classification, ''), 'focus'),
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
$function$;

GRANT EXECUTE ON FUNCTION public.app_pool_base(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, integer, text, text, integer, integer) TO authenticated, service_role;

-- 3. Function: app_team_roster
CREATE OR REPLACE FUNCTION public.app_team_roster(
  p_tenant_id        uuid,
  p_viewer_id        uuid,
  p_role             text,
  p_focus_id         uuid        DEFAULT NULL,
  p_month_start      timestamptz DEFAULT NULL,
  p_month_end        timestamptz DEFAULT NULL,
  p_sales_start      date        DEFAULT NULL,
  p_sales_end        date        DEFAULT NULL,
  p_commit_start     date        DEFAULT NULL,
  p_commit_end       date        DEFAULT NULL,
  p_default_division text        DEFAULT NULL,
  p_division         text        DEFAULT NULL,
  p_manager_id       uuid        DEFAULT NULL,
  p_search           text        DEFAULT NULL,
  p_sort             text        DEFAULT 'never_desc',
  p_limit            int         DEFAULT 1000,
  p_offset           int         DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_scope  uuid[] := public.app_team_scope(p_tenant_id, p_viewer_id, p_role);
  v_q      text   := nullif(btrim(coalesce(p_search, '')), '');
  v_result jsonb;
BEGIN
  IF p_focus_id IS NOT NULL AND v_scope IS NOT NULL AND NOT (p_focus_id = ANY (v_scope)) THEN
    p_focus_id := NULL;
  END IF;
  IF p_focus_id IS NOT NULL THEN v_scope := ARRAY[p_focus_id]; END IF;

  WITH people AS (
    SELECT e.id, e.name, e.role::text AS role, e.division, e.headquarters, e.manager_id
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
  v AS (
    SELECT vv.doctor_id, vv.rep_id, (vv.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS vday
    FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id
      AND (p_month_start IS NULL OR vv.visit_date >= p_month_start)
      AND (p_month_end   IS NULL OR vv.visit_date <= p_month_end)
      AND (v_scope IS NULL OR vv.rep_id = ANY (v_scope))
  ),
  own AS (
    SELECT v.rep_id, v.doctor_id, count(*)::int AS n FROM v WHERE v.rep_id IN (SELECT id FROM people) GROUP BY 1, 2
  ),
  sales AS (
    SELECT d.assigned_rep_id, coalesce(sum(s.total_value), 0) AS total
    FROM docs d
    JOIN public.sales_logs s ON s.doctor_id = d.id AND s.tenant_id = p_tenant_id
    WHERE (p_sales_start IS NULL OR s.log_date >= p_sales_start)
      AND (p_sales_end   IS NULL OR s.log_date <= p_sales_end)
      AND (v_scope IS NULL OR s.rep_id = ANY (v_scope))
    GROUP BY d.assigned_rep_id
  ),
  mgrs AS (SELECT id, name FROM public.employees WHERE tenant_id = p_tenant_id),
  rows AS (
    SELECT
      p.id, p.name, p.role, p.manager_id, m.name AS manager_name,
      coalesce(nullif(p.division, ''), p_default_division) AS division,
      coalesce(nullif(p.headquarters, ''), 'Unassigned') AS headquarter,
      count(d.id)::int AS total_doctors,
      count(d.id) FILTER (WHERE coalesce(o.n, 0) >= 2)::int AS twice,
      count(d.id) FILTER (WHERE coalesce(o.n, 0) = 1)::int AS once,
      count(d.id) FILTER (WHERE coalesce(o.n, 0) = 0)::int AS never,
      count(d.id) FILTER (WHERE d.classification = 'focus')::int AS focus_doctors,
      count(d.id) FILTER (WHERE d.classification = 'focus' AND coalesce(o.n, 0) >= 2)::int AS focus_twice,
      count(d.id) FILTER (WHERE d.classification = 'focus' AND coalesce(o.n, 0) = 1)::int AS focus_once,
      count(d.id) FILTER (WHERE d.classification = 'focus' AND coalesce(o.n, 0) = 0)::int AS focus_never,
      count(d.id) FILTER (WHERE p_commit_start IS NOT NULL AND d.converted_date >= p_commit_start AND d.converted_date <= p_commit_end)::int AS newly_committed,
      count(d.id) FILTER (WHERE d.classification = 'focus' AND p_commit_start IS NOT NULL AND d.converted_date >= p_commit_start AND d.converted_date <= p_commit_end)::int AS focus_newly_committed,
      (SELECT count(*)::int FROM v WHERE v.doctor_id IN (SELECT id FROM docs WHERE assigned_rep_id = p.id)) AS pool_visits,
      coalesce(s.total, 0) AS sales,
      (SELECT count(*)::int FROM public.visits vv
       WHERE vv.tenant_id = p_tenant_id AND vv.rep_id = p.id
         AND (p_month_start IS NULL OR vv.visit_date >= p_month_start)
         AND (p_month_end   IS NULL OR vv.visit_date <= p_month_end)) AS own_visits
    FROM people p
    LEFT JOIN mgrs m ON m.id = p.manager_id
    LEFT JOIN docs d ON d.assigned_rep_id = p.id
    LEFT JOIN own o ON o.rep_id = p.id AND o.doctor_id = d.id
    LEFT JOIN sales s ON s.assigned_rep_id = p.id
    GROUP BY p.id, p.name, p.role, p.manager_id, m.name, p.division, p.headquarters, s.total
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

-- 4. Function: rpt_continuity_page
CREATE OR REPLACE FUNCTION public.rpt_continuity_page(
  p_tenant_id  uuid,
  p_to_month   text,
  p_division   text        DEFAULT NULL,
  p_tf_start   timestamptz DEFAULT NULL,
  p_tf_end     timestamptz DEFAULT NULL,
  p_manager    text        DEFAULT NULL,
  p_rep        text        DEFAULT NULL,
  p_territory  text        DEFAULT NULL,
  p_filter     text        DEFAULT 'ALL',
  p_limit      int         DEFAULT 10,
  p_offset     int         DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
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
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.headquarters
    FROM public.employees e WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  d AS (
    SELECT doc.id, doc.name, coalesce(doc.specialty, 'General') AS specialty,
           coalesce(nullif(doc.headquarters, ''), nullif(doc.city, ''), nullif(r.headquarters, ''), 'General') AS territory,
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
  cv AS (
    SELECT DISTINCT v.doctor_id FROM public.visits v
    WHERE v.tenant_id = p_tenant_id AND v.committed
      AND (p_tf_start IS NULL OR v.visit_date >= p_tf_start) AND (p_tf_end IS NULL OR v.visit_date <= p_tf_end)
  ),
  sales_m AS (
    SELECT s.doctor_id, to_char(s.log_date, 'YYYY-MM') AS mk,
           sum(s.total_value) AS rev, count(s.id)::int AS n
    FROM public.sales_logs s
    WHERE s.tenant_id = p_tenant_id AND s.doctor_id IN (SELECT id FROM scoped)
      AND s.log_date >= v_from AND s.log_date < v_to
    GROUP BY s.doctor_id, to_char(s.log_date, 'YYYY-MM')
  ),
  doc_m AS (
    SELECT sc.id AS doctor_id, m.mk, m.idx, m.label,
           coalesce(sm.rev, 0) AS rev, coalesce(sm.n, 0) AS n
    FROM scoped sc
    CROSS JOIN months m
    LEFT JOIN sales_m sm ON sm.doctor_id = sc.id AND sm.mk = m.mk
  ),
  doc_agg AS (
    SELECT
      dm.doctor_id,
      coalesce(sum(dm.rev), 0) AS lifetime_sales,
      count(*) FILTER (WHERE dm.rev > 0)::int AS billed_months_12,
      count(*) FILTER (WHERE dm.idx >= 10 AND dm.rev > 0)::int AS billed_last_3,
      count(*) FILTER (WHERE dm.idx >= 11 AND dm.rev > 0)::int AS billed_last_2,
      count(*) FILTER (WHERE dm.idx <= 10 AND dm.rev > 0)::int AS billed_prior,
      round(coalesce(avg(dm.rev) FILTER (WHERE dm.rev > 0), 0)) AS avg_active_rev,
      jsonb_agg(jsonb_build_object(
        'monthKey', dm.mk, 'monthLabel', dm.label, 'salesRevenue', round(dm.rev), 'visitsCount', dm.n
      ) ORDER BY dm.idx) AS months_arr
    FROM doc_m dm GROUP BY dm.doctor_id
  ),
  classified AS (
    SELECT
      sc.*, cv.doctor_id IS NOT NULL AS visit_committed,
      (sc.converted_date IS NOT NULL OR cv.doctor_id IS NOT NULL) AS is_committed,
      da.lifetime_sales, da.billed_months_12, da.billed_last_3, da.months_arr,
      CASE
        WHEN da.billed_months_12 = 0 THEN 'Never Prescribed'
        WHEN da.billed_last_2 = 0 AND da.billed_prior > 0 THEN 'Critical Slippage Risk'
        WHEN da.billed_months_12 >= 6 OR (da.billed_months_12 >= 3 AND da.billed_last_3 >= 2) THEN 'Consistent Prescriber'
        ELSE 'Fluctuating Prescriber'
      END AS status,
      CASE
        WHEN da.billed_last_2 = 0 AND da.billed_prior > 0 THEN da.avg_active_rev
        ELSE 0
      END AS risk_rev
    FROM scoped sc
    LEFT JOIN cv ON cv.doctor_id = sc.id
    JOIN doc_agg da ON da.doctor_id = sc.id
  ),
  filtered AS (
    SELECT * FROM classified c
    WHERE (p_manager   IS NULL OR c.manager_name = p_manager)
      AND (p_rep       IS NULL OR c.rep_name = p_rep)
      AND (p_territory IS NULL OR c.territory = p_territory)
      AND (
        p_filter = 'ALL'
        OR (p_filter = 'SLIPPING_ONLY'      AND c.status = 'Critical Slippage Risk')
        OR (p_filter = 'ACTIVE_COMMITTED'   AND c.is_committed AND c.billed_last_3 > 0)
        OR (p_filter = 'UNBILLED_COMMITTED' AND c.is_committed AND c.billed_months_12 = 0)
        OR (p_filter = 'ALL_COMMITTED'      AND c.is_committed)
      )
  ),
  stats_agg AS (
    SELECT
      count(*)::int AS total_doctors,
      count(*) FILTER (WHERE f.status = 'Critical Slippage Risk')::int AS slipping_count,
      coalesce(sum(f.risk_rev), 0) AS risk_monthly,
      coalesce(sum(f.risk_rev), 0) * 12 AS risk_annual,
      count(*) FILTER (WHERE f.is_committed AND f.billed_last_3 > 0)::int AS active_committed,
      count(*) FILTER (WHERE f.is_committed AND f.billed_months_12 = 0)::int AS unbilled_committed,
      count(*) FILTER (WHERE f.is_committed)::int AS all_committed
    FROM filtered f
  ),
  trend_agg AS (
    SELECT dm.mk, dm.label, round(coalesce(sum(dm.rev), 0)) AS total_sales,
           count(DISTINCT dm.doctor_id) FILTER (WHERE dm.rev > 0)::int AS active_prescribers
    FROM doc_m dm
    WHERE dm.doctor_id IN (SELECT id FROM filtered)
    GROUP BY dm.mk, dm.idx, dm.label
    ORDER BY dm.idx
  ),
  page AS (
    SELECT f.* FROM filtered f
    ORDER BY
      CASE f.status WHEN 'Critical Slippage Risk' THEN 1 WHEN 'Consistent Prescriber' THEN 2 WHEN 'Fluctuating Prescriber' THEN 3 ELSE 4 END ASC,
      f.risk_rev DESC, f.lifetime_sales DESC, f.name ASC
    LIMIT greatest(coalesce(p_limit, 10), 0) OFFSET greatest(coalesce(p_offset, 0), 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT total_doctors FROM stats_agg),
    'stats', (SELECT to_jsonb(s) FROM stats_agg s),
    'trend', coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM trend_agg t), '[]'::jsonb),
    'rows',  coalesce((SELECT jsonb_agg(jsonb_build_object(
      'doctorId', p.id, 'doctorName', p.name, 'specialty', p.specialty,
      'territory', p.territory, 'headquarters', p.territory, 'headquarter', p.territory,
      'division', p.division, 'repName', p.rep_name, 'areaManagerName', p.manager_name,
      'isCommitted', p.is_committed, 'convertedDate', p.converted_date,
      'months', p.months_arr, 'lifetimeSales', round(p.lifetime_sales),
      'recentMonthsBilledCount', p.billed_last_3, 'totalEvaluatedMonths', 12,
      'status', p.status, 'riskRevenueAtStake', round(p.risk_rev)
    )) FROM page p), '[]'::jsonb),
    'filters', jsonb_build_object(
      'managers',    coalesce((SELECT jsonb_agg(DISTINCT sc.manager_name ORDER BY sc.manager_name) FROM scoped sc), '[]'::jsonb),
      'reps',        coalesce((SELECT jsonb_agg(DISTINCT sc.rep_name ORDER BY sc.rep_name) FROM scoped sc), '[]'::jsonb),
      'territories', coalesce((SELECT jsonb_agg(DISTINCT sc.territory ORDER BY sc.territory) FROM scoped sc), '[]'::jsonb),
      'headquarters', coalesce((SELECT jsonb_agg(DISTINCT sc.territory ORDER BY sc.territory) FROM scoped sc), '[]'::jsonb)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- 5. Function: rpt_missing_details
CREATE OR REPLACE FUNCTION public.rpt_missing_details(
  p_tenant_id uuid,
  p_division  text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off
AS $$
  WITH emp AS (
    SELECT e.id, e.name, e.role::text AS role, e.manager_id, e.division, e.headquarters
    FROM public.employees e WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  reps AS (
    SELECT r.*, coalesce(m.name, 'Direct / General') AS manager_name
    FROM emp r LEFT JOIN emp m ON m.id = r.manager_id
    WHERE r.role = 'rep' AND (p_division IS NULL OR lower(r.division) = lower(p_division))
  ),
  agg AS (
    SELECT r.id, r.name, r.division, r.manager_name,
           coalesce(nullif(r.headquarters, ''), nullif(r.division, ''), 'General') AS headquarters,
           count(d.id)::int AS total,
           count(d.id) FILTER (WHERE d.dob IS NOT NULL)::int AS with_dob,
           count(d.id) FILTER (WHERE d.anniversary IS NOT NULL)::int AS with_anniv,
           count(d.id) FILTER (WHERE d.dob IS NULL OR d.anniversary IS NULL)::int AS missing_any
    FROM reps r
    LEFT JOIN public.doctors d ON d.assigned_rep_id = r.id AND d.tenant_id = p_tenant_id AND d.status = 'active'
    GROUP BY r.id, r.name, r.division, r.manager_name, r.headquarters
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'repId', a.id, 'repName', a.name, 'division', a.division, 'areaManagerName', a.manager_name,
    'headquarters', a.headquarters, 'headquarter', a.headquarters, 'territory', a.headquarters,
    'totalDoctors', a.total, 'withBirthday', a.with_dob, 'withAnniversary', a.with_anniv, 'missingCount', a.missing_any,
    'missingBirthdayPct', CASE WHEN a.total > 0 THEN round(((a.total - a.with_dob)::numeric / a.total) * 100) ELSE 0 END,
    'missingAnniversaryPct', CASE WHEN a.total > 0 THEN round(((a.total - a.with_anniv)::numeric / a.total) * 100) ELSE 0 END)
    ORDER BY CASE WHEN a.total > 0 THEN round(((a.total - a.with_dob)::numeric / a.total) * 100) ELSE 0 END DESC, a.name), '[]'::jsonb)
  FROM agg a
$$;

-- 6. Function: rpt_missing_details_doctors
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
SET jit = off
AS $$
  WITH docs AS (
    SELECT d.* FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND d.assigned_rep_id = p_rep_id
      AND (d.dob IS NULL OR d.anniversary IS NULL)
  ),
  v AS (
    SELECT v.doctor_id, count(*) FILTER (WHERE v.rep_id = p_rep_id)::int AS rep_calls,
           count(*) FILTER (WHERE v.rep_id <> p_rep_id)::int AS mgr_calls, count(*)::int AS total,
           bool_or(v.committed) AS committed_visit, max(v.visit_date) AS last_visit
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
    'doctorId', d.id, 'doctorName', d.name, 'specialty', coalesce(d.specialty, 'General'),
    'headquarters', coalesce(nullif(d.headquarters, ''), nullif(d.city, ''), 'General'),
    'headquarter', coalesce(nullif(d.headquarters, ''), nullif(d.city, ''), 'General'),
    'territory', coalesce(nullif(d.headquarters, ''), nullif(d.city, ''), 'General'),
    'division', d.division, 'isCommitted', (d.converted_date IS NOT NULL OR coalesce(v.committed_visit, false)),
    'repCalls', coalesce(v.rep_calls, 0), 'managerCalls', coalesce(v.mgr_calls, 0), 'totalCalls', coalesce(v.total, 0),
    'totalSales', round(coalesce(s.total, 0)),
    'lastVisitDate', v.last_visit, 'dob', d.dob, 'anniversary', d.anniversary,
    'statusLabel', CASE WHEN d.dob IS NULL AND d.anniversary IS NULL THEN 'Missing DOB & Anniv'
                        WHEN d.dob IS NULL THEN 'Missing DOB'
                        ELSE 'Missing Anniv' END)
    ORDER BY d.name), '[]'::jsonb)
  FROM docs d
  LEFT JOIN v ON v.doctor_id = d.id
  LEFT JOIN s ON s.doctor_id = d.id
$$;

NOTIFY pgrst, 'reload schema';

