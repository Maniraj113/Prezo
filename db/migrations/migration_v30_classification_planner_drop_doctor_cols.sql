-- =============================================================================
-- Migration v30: planner uses classification; drop unused doctor columns
-- =============================================================================
-- Why: doctor priority (A/B/C) is retired. The planner now orders and flags
-- overdue doctors by classification (focus / core / non_prescriber).
-- doctors.doctor_id (old external code) and doctors.clinic_type are not used.
--
-- What:
--   1. app_pool_base: drops the priority output column and the doctor_id /
--      priority keys from the doc JSON. (Return type changes -> DROP + CREATE.)
--   2. app_planner_pool: p_priority_days -> p_class_days
--      ({"focus":14,"core":21,"non_prescriber":30}); overdue days and the
--      "Plan my day" order use classification (focus, core, non_prescriber).
--   3. Drop doctors.priority, doctors.doctor_id, doctors.clinic_type and the
--      doctor_priority enum.
--
-- Deploy together with the app code that passes p_class_days (screenData.ts).
-- Production: run only after the new code is live (main still reads priority).
-- =============================================================================

DROP FUNCTION IF EXISTS public.app_pool_base(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, integer, text, text, integer, integer);
CREATE FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_visitor_ids uuid[] DEFAULT NULL::uuid[], p_month_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_month_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sales_start date DEFAULT NULL::date, p_sales_end date DEFAULT NULL::date, p_today date DEFAULT NULL::date, p_overdue_days integer DEFAULT 15, p_default_division text DEFAULT NULL::text, p_cadence_month text DEFAULT NULL::text, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1)
 RETURNS TABLE(doctor_id uuid, doc jsonb, name text, specialty text, clinic_name text, area text, city text, headquarter text, division text, classification text, prescribing text, is_committed boolean, converted_date date, follow_up_date date, dob date, created_at timestamp with time zone, assigned_rep_id uuid, rep_employee_id text, rep_name text, rep_role text, manager_id uuid, manager_name text, month_visit_days date[], month_visits integer, month_sales numeric, last_visit timestamp with time zone, days_since integer, is_overdue boolean, rep_need integer, am_need integer, dm_need integer)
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
      'id', d0.id, 'name', d0.name, 'specialty', d0.specialty,
      'clinic_name', d0.clinic_name, 'city', d0.city, 'area', d0.area, 'phone', d0.phone,
      'behavior_notes', d0.behavior_notes,
      'assigned_rep_id', d0.assigned_rep_id, 'follow_up_date', d0.follow_up_date, 'status', d0.status,
      'created_at', d0.created_at, 'dob', d0.dob, 'anniversary', d0.anniversary,
      'rep_employee_id', d0.rep_employee_id, 'division', d0.division, 'territory', d0.territory,
      'converted_date', d0.converted_date, 'prescribing_status', d0.prescribing_status,
      'classification', d0.classification),
    d0.name, d0.specialty, d0.clinic_name, d0.area, d0.city,
    coalesce(nullif(d0.territory, ''), nullif(d0.r_territory, ''), 'Unassigned'),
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
$function$;

DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text);
CREATE FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_plan_month text DEFAULT NULL::text, p_need_role text DEFAULT 'rep'::text, p_owner_ids uuid[] DEFAULT NULL::uuid[], p_division text DEFAULT NULL::text, p_exclude_ids uuid[] DEFAULT NULL::uuid[], p_search text DEFAULT NULL::text, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0, p_sort text DEFAULT 'need'::text, p_today date DEFAULT NULL::date, p_class_days jsonb DEFAULT '{"focus": 14, "core": 21, "non_prescriber": 30}'::jsonb, p_chip text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
 SET jit TO 'off'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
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
      -- Same pill rules as My Doctors (app_pool_base: one overdue rule, focus, committed)
      AND (p_chip IS NULL
           OR (p_chip = 'overdue'   AND b.is_overdue)
           OR (p_chip = 'focus'     AND b.classification = 'focus')
           OR (p_chip = 'committed' AND b.is_committed))
  ),
  ranked AS (   -- "Plan my day" ranking
    SELECT f.*,
      (f.is_committed AND f.month_sales <= 0) AS promised_not_billed,
      CASE WHEN f.last_visit IS NULL THEN 0
           ELSE greatest(0, (v_today - (f.last_visit AT TIME ZONE 'Asia/Kolkata')::date)
                            - coalesce((p_class_days ->> coalesce(f.classification, 'non_prescriber'))::int, 30)) END AS overdue_days,
      (f.classification = 'focus') AS is_focus,
      CASE f.classification WHEN 'focus' THEN 1 WHEN 'core' THEN 2 ELSE 3 END AS class_weight,
      lower(btrim(coalesce(nullif(f.area, ''), f.city, ''))) AS area_key
    FROM filtered f
  ),
  ordered AS (
    SELECT r.*, row_number() OVER (ORDER BY r.promised_not_billed DESC, r.need DESC, r.overdue_days DESC,
                                           r.class_weight ASC, r.name ASC, r.doctor_id ASC) AS rank_no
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
$function$;

GRANT EXECUTE ON FUNCTION public.app_pool_base(uuid, uuid[], uuid[], timestamptz, timestamptz, date, date, date, integer, text, text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text) TO authenticated, service_role;

-- 3. Unused doctor columns
ALTER TABLE public.doctors DROP CONSTRAINT IF EXISTS doctors_doctor_id_division_key;
ALTER TABLE public.doctors DROP COLUMN IF EXISTS priority;
ALTER TABLE public.doctors DROP COLUMN IF EXISTS doctor_id;
ALTER TABLE public.doctors DROP COLUMN IF EXISTS clinic_type;
DROP TYPE IF EXISTS public.doctor_priority;
