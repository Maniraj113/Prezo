--
-- PostgreSQL database dump
--


-- Dumped from database version 17.11
-- Dumped by pg_dump version 18.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: pg_database_owner
--

CREATE SCHEMA public;


ALTER SCHEMA public OWNER TO pg_database_owner;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: pg_database_owner
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: user_role; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.user_role AS ENUM (
    'admin',
    'division_manager',
    'area_manager',
    'rep',
    'ceo'
);


ALTER TYPE public.user_role OWNER TO postgres;

--
-- Name: visit_reaction; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.visit_reaction AS ENUM (
    'interested',
    'neutral',
    'resistant'
);


ALTER TYPE public.visit_reaction OWNER TO postgres;

--
-- Name: app_doctor_birthdays(uuid, uuid[], integer, text, uuid, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_month integer DEFAULT NULL::integer, p_division text DEFAULT NULL::text, p_rep_id uuid DEFAULT NULL::uuid, p_default_division text DEFAULT NULL::text) RETURNS TABLE(id uuid, name text, dob date, specialty text, area text, city text, clinic_name text, converted_date date, prescribing_status text)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[], p_month integer, p_division text, p_rep_id uuid, p_default_division text) OWNER TO postgres;

--
-- Name: app_doctor_page(uuid, uuid[], uuid[], timestamp with time zone, timestamp with time zone, date, date, date, integer, text, text, uuid, uuid, text, text, text, text, integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_visitor_ids uuid[] DEFAULT NULL::uuid[], p_month_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_month_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sales_start date DEFAULT NULL::date, p_sales_end date DEFAULT NULL::date, p_today date DEFAULT NULL::date, p_overdue_days integer DEFAULT 15, p_default_division text DEFAULT NULL::text, p_division text DEFAULT NULL::text, p_manager_id uuid DEFAULT NULL::uuid, p_rep_id uuid DEFAULT NULL::uuid, p_classification text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_sort text DEFAULT 'name'::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    SET plan_cache_mode TO 'force_custom_plan'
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


ALTER FUNCTION public.app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_division text, p_manager_id uuid, p_rep_id uuid, p_classification text, p_status text, p_search text, p_sort text, p_limit integer, p_offset integer) OWNER TO postgres;

--
-- Name: app_person_points(uuid, timestamp with time zone, timestamp with time zone, integer, date, date); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date DEFAULT NULL::date, p_commit_end date DEFAULT NULL::date) RETURNS TABLE(employee_id uuid, target_days integer, committed_doctors integer)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date, p_commit_end date) OWNER TO postgres;

--
-- Name: app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_plan_month text DEFAULT NULL::text, p_need_role text DEFAULT 'rep'::text, p_owner_ids uuid[] DEFAULT NULL::uuid[], p_division text DEFAULT NULL::text, p_exclude_ids uuid[] DEFAULT NULL::uuid[], p_search text DEFAULT NULL::text, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0, p_sort text DEFAULT 'need'::text, p_today date DEFAULT NULL::date, p_class_days jsonb DEFAULT '{"core": 21, "focus": 14, "non_prescriber": 30}'::jsonb, p_chip text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    SET plan_cache_mode TO 'force_custom_plan'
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
$$;


ALTER FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[], p_plan_month text, p_need_role text, p_owner_ids uuid[], p_division text, p_exclude_ids uuid[], p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer, p_sort text, p_today date, p_class_days jsonb, p_chip text) OWNER TO postgres;

--
-- Name: app_pool_base(uuid, uuid[], uuid[], timestamp with time zone, timestamp with time zone, date, date, date, integer, text, text, integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[] DEFAULT NULL::uuid[], p_visitor_ids uuid[] DEFAULT NULL::uuid[], p_month_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_month_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sales_start date DEFAULT NULL::date, p_sales_end date DEFAULT NULL::date, p_today date DEFAULT NULL::date, p_overdue_days integer DEFAULT 15, p_default_division text DEFAULT NULL::text, p_cadence_month text DEFAULT NULL::text, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1) RETURNS TABLE(doctor_id uuid, doc jsonb, name text, specialty text, clinic_name text, area text, city text, headquarter text, division text, classification text, prescribing text, is_committed boolean, converted_date date, follow_up_date date, dob date, created_at timestamp with time zone, assigned_rep_id uuid, rep_employee_id text, rep_name text, rep_role text, manager_id uuid, manager_name text, month_visit_days date[], month_visits integer, month_sales numeric, last_visit timestamp with time zone, days_since integer, is_overdue boolean, rep_need integer, am_need integer, dm_need integer)
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    SET plan_cache_mode TO 'force_custom_plan'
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
$$;


ALTER FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_cadence_month text, p_rep_target integer, p_manager_target integer) OWNER TO postgres;

--
-- Name: app_team_roster(uuid, uuid, text, uuid, timestamp with time zone, timestamp with time zone, date, date, date, date, text, text, uuid, text, text, integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid DEFAULT NULL::uuid, p_month_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_month_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sales_start date DEFAULT NULL::date, p_sales_end date DEFAULT NULL::date, p_commit_start date DEFAULT NULL::date, p_commit_end date DEFAULT NULL::date, p_default_division text DEFAULT NULL::text, p_division text DEFAULT NULL::text, p_manager_id uuid DEFAULT NULL::uuid, p_search text DEFAULT NULL::text, p_sort text DEFAULT 'never_desc'::text, p_limit integer DEFAULT 1000, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    SET plan_cache_mode TO 'force_custom_plan'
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


ALTER FUNCTION public.app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid, p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_commit_start date, p_commit_end date, p_default_division text, p_division text, p_manager_id uuid, p_search text, p_sort text, p_limit integer, p_offset integer) OWNER TO postgres;

--
-- Name: app_team_scope(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text) OWNER TO postgres;

--
-- Name: fill_tenant_from_doctor(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fill_tenant_from_doctor() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.tenant_id IS NULL AND NEW.doctor_id IS NOT NULL THEN
    SELECT d.tenant_id INTO NEW.tenant_id FROM public.doctors d WHERE d.id = NEW.doctor_id;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.fill_tenant_from_doctor() OWNER TO postgres;

--
-- Name: rls_auto_enable(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION public.rls_auto_enable() OWNER TO postgres;

--
-- Name: rpt_cadence_scoreboard(uuid, text, date, integer, integer, integer[]); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1, p_working_dows integer[] DEFAULT ARRAY[1, 2, 3, 4, 5]) RETURNS TABLE(employee_id uuid, role text, scope_doctors integer, doctors_met integer, doctors_visited integer, own_visits integer, all_visits integer, focus_doctors integer, focus_committed integer, core_doctors integer, core_met integer, streak_days integer)
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET plan_cache_mode TO 'force_custom_plan'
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


ALTER FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]) OWNER TO postgres;

--
-- Name: FUNCTION rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]) IS 'Per-employee monthly visit targets (rep 2, managers 1 per doctor in scope), focus/core progress and visit streak over the given working weekdays (default Mon-Fri).';


--
-- Name: rpt_continuity_page(uuid, text, text, timestamp with time zone, timestamp with time zone, text, text, text, text, integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text DEFAULT NULL::text, p_tf_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tf_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_manager text DEFAULT NULL::text, p_rep text DEFAULT NULL::text, p_territory text DEFAULT NULL::text, p_filter text DEFAULT 'ALL'::text, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    SET plan_cache_mode TO 'force_custom_plan'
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


ALTER FUNCTION public.rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_manager text, p_rep text, p_territory text, p_filter text, p_limit integer, p_offset integer) OWNER TO postgres;

--
-- Name: rpt_daily_rep_counts(uuid, timestamp with time zone, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) RETURNS TABLE(rep_id uuid, visit_day date, visit_count integer, committed_count integer)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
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


ALTER FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) OWNER TO postgres;

--
-- Name: FUNCTION rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) IS 'Visits and committed visits per rep per IST day in a window.';


--
-- Name: rpt_doctor_cadence(uuid, text, uuid[], text, uuid[], text, text, text, integer, integer, integer, integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[] DEFAULT NULL::uuid[], p_division text DEFAULT NULL::text, p_doctor_ids uuid[] DEFAULT NULL::uuid[], p_classification text DEFAULT NULL::text, p_unmet text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_rep_target integer DEFAULT 2, p_manager_target integer DEFAULT 1, p_limit integer DEFAULT NULL::integer, p_offset integer DEFAULT 0) RETURNS TABLE(doctor_id uuid, doctor_name text, classification text, specialty text, area text, city text, division text, dob date, anniversary date, converted_date date, prescribing_status text, assigned_rep_id uuid, area_manager_id uuid, division_manager_id uuid, rep_visits integer, rep_visit_days date[], am_visits integer, am_visit_days date[], dm_visits integer, dm_visit_days date[], other_visits integer, last_visit timestamp with time zone, last_sale_date date, rep_met boolean, am_met boolean, dm_met boolean, total_count bigint)
    LANGUAGE plpgsql STABLE
    SET search_path TO 'public'
    SET plan_cache_mode TO 'force_custom_plan'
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
      max(visit_date) AS last_visit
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


ALTER FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer) OWNER TO postgres;

--
-- Name: FUNCTION rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer) IS 'Per-doctor visit cadence for an IST month (assigned rep vs 2, area manager vs 1, division manager vs 1) with server-side filter, search and paging.';


--
-- Name: rpt_doctor_month_series(uuid, text, text, uuid[]); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[] DEFAULT NULL::uuid[]) RETURNS TABLE(doctor_id uuid, visits integer[], sales numeric[])
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  WITH bounds AS (
    SELECT to_date(p_from_month || '-01', 'YYYY-MM-DD')                         AS from_day,
           to_date(p_to_month   || '-01', 'YYYY-MM-DD')                         AS last_month_day,
           (to_date(p_to_month || '-01', 'YYYY-MM-DD') + interval '1 month')::date AS to_day_excl
  ),
  months AS (
    SELECT to_char(gs, 'YYYY-MM') AS month_key, row_number() OVER (ORDER BY gs) AS idx
    FROM bounds b, generate_series(b.from_day, b.last_month_day, interval '1 month') gs
  ),
  v AS (
    SELECT vv.doctor_id,
           to_char(vv.visit_date AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month_key,
           count(*)::int AS visit_count
    FROM public.visits vv, bounds b
    WHERE vv.tenant_id = p_tenant_id
      AND vv.visit_date >= (b.from_day::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND vv.visit_date <  (b.to_day_excl::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND (p_rep_ids IS NULL OR vv.rep_id = ANY (p_rep_ids))
    GROUP BY 1, 2
  ),
  s AS (
    SELECT ss.doctor_id,
           to_char(ss.log_date, 'YYYY-MM') AS month_key,
           coalesce(sum(ss.total_value), 0) AS sales_total
    FROM public.sales_logs ss, bounds b
    WHERE ss.tenant_id = p_tenant_id
      AND ss.log_date >= b.from_day
      AND ss.log_date <  b.to_day_excl
      AND ss.doctor_id IS NOT NULL
      AND (p_rep_ids IS NULL OR ss.rep_id = ANY (p_rep_ids))
    GROUP BY 1, 2
  ),
  active AS (
    SELECT doctor_id FROM v UNION SELECT doctor_id FROM s
  )
  SELECT a.doctor_id,
         array_agg(coalesce(v.visit_count, 0) ORDER BY m.idx) AS visits,
         array_agg(coalesce(s.sales_total, 0) ORDER BY m.idx) AS sales
  FROM active a
  CROSS JOIN months m
  LEFT JOIN v ON v.doctor_id = a.doctor_id AND v.month_key = m.month_key
  LEFT JOIN s ON s.doctor_id = a.doctor_id AND s.month_key = m.month_key
  GROUP BY a.doctor_id
$$;


ALTER FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]) OWNER TO postgres;

--
-- Name: FUNCTION rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]) IS 'Per doctor: visit counts and sales totals for each IST month in a range, as aligned arrays (trend charts, 12-month continuity matrix).';


--
-- Name: rpt_last_visit_by_employee(uuid, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone) RETURNS TABLE(employee_id uuid, last_visit timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    AS $$
  SELECT v.rep_id, max(coalesce(v.visit_date, v.created_at))
  FROM public.visits v
  WHERE v.tenant_id = p_tenant_id AND v.created_at >= p_since AND v.rep_id IS NOT NULL
  GROUP BY v.rep_id
$$;


ALTER FUNCTION public.rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone) OWNER TO postgres;

--
-- Name: rpt_missing_details(uuid, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_missing_details(p_tenant_id uuid, p_division text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.rpt_missing_details(p_tenant_id uuid, p_division text) OWNER TO postgres;

--
-- Name: rpt_missing_details_doctors(uuid, uuid, timestamp with time zone, timestamp with time zone, date, date); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tf_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sales_start date DEFAULT NULL::date, p_sales_end date DEFAULT NULL::date) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_sales_start date, p_sales_end date) OWNER TO postgres;

--
-- Name: rpt_secondary_totals(uuid, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text DEFAULT NULL::text) RETURNS TABLE(sec numeric, fo numeric, total numeric)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    AS $$
  SELECT coalesce(sum(s.sec_value), 0), coalesce(sum(s.fo_value), 0), coalesce(sum(s.total_value), 0)
  FROM public.secondary_sales s
  WHERE s.tenant_id = p_tenant_id AND s.month_year = p_month
    AND (p_division IS NULL OR s.division = p_division)
$$;


ALTER FUNCTION public.rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text) OWNER TO postgres;

--
-- Name: rpt_visits_by_day(uuid, timestamp with time zone, timestamp with time zone, uuid[]); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[] DEFAULT NULL::uuid[]) RETURNS TABLE(visit_day date, visits integer)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
    AS $$
  SELECT (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date, count(*)::int
  FROM public.visits v
  JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY 1
  ORDER BY 1
$$;


ALTER FUNCTION public.rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[]) OWNER TO postgres;

--
-- Name: rpt_visits_by_day_role(uuid, timestamp with time zone, timestamp with time zone, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text DEFAULT NULL::text) RETURNS TABLE(visit_day date, role text, visits integer)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    SET jit TO 'off'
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


ALTER FUNCTION public.rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text) OWNER TO postgres;

--
-- Name: sync_visit_links(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.sync_visit_links(p_visit_id uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  v_rep_id    uuid;
  v_doctor_id uuid;
  v_visit_at  timestamptz;
  v_day       date;
BEGIN
  SELECT rep_id, doctor_id, visit_date
    INTO v_rep_id, v_doctor_id, v_visit_at
  FROM public.visits
  WHERE id = p_visit_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_day := (v_visit_at AT TIME ZONE 'Asia/Kolkata')::date;

  -- Detach plans that point at this visit but no longer match its day
  UPDATE public.daily_plans
     SET status = 'pending', visited_at = NULL, visit_id = NULL
   WHERE visit_id = p_visit_id
     AND NOT (rep_id = v_rep_id AND doctor_id = v_doctor_id AND plan_date = v_day);

  -- Attach the matching pre-planned visit, if any
  UPDATE public.daily_plans
     SET status = 'completed', visited_at = v_visit_at, visit_id = p_visit_id
   WHERE rep_id = v_rep_id
     AND doctor_id = v_doctor_id
     AND plan_date = v_day;

  -- Earliest committed visit day drives the doctor's converted_date
  UPDATE public.doctors d
     SET converted_date = (
       SELECT min((cv.visit_date AT TIME ZONE 'Asia/Kolkata')::date)
       FROM public.visits cv
       WHERE cv.doctor_id = v_doctor_id AND cv.committed = true
     )
   WHERE d.id = v_doctor_id;
END;
$$;


ALTER FUNCTION public.sync_visit_links(p_visit_id uuid) OWNER TO postgres;

--
-- Name: FUNCTION sync_visit_links(p_visit_id uuid); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.sync_visit_links(p_visit_id uuid) IS 'After a visit is inserted or edited: re-link its daily plan and recompute the doctor''s converted_date atomically.';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: announcements; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.announcements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    content text,
    priority character varying(50) DEFAULT 'normal'::character varying,
    category character varying(50) DEFAULT 'general'::character varying,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    expires_at timestamp with time zone,
    is_active boolean DEFAULT true,
    created_by uuid,
    banner_type character varying(50),
    icon_type character varying(50),
    link_url text,
    link_text character varying(100),
    start_date timestamp with time zone DEFAULT now(),
    display_priority integer DEFAULT 0,
    target_role text DEFAULT 'all'::text,
    target_division character varying(50) DEFAULT 'all'::character varying,
    tenant_id uuid
);


ALTER TABLE public.announcements OWNER TO postgres;

--
-- Name: daily_plans; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.daily_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rep_id uuid NOT NULL,
    doctor_id uuid NOT NULL,
    plan_date date NOT NULL,
    planned_by_role text DEFAULT 'rep'::text,
    status text DEFAULT 'pending'::text,
    visited_at timestamp with time zone,
    visit_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.daily_plans OWNER TO postgres;

--
-- Name: doctor_commitment_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.doctor_commitment_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    doctor_id uuid NOT NULL,
    changed_by uuid,
    old_tier text,
    new_tier text,
    old_converted_date date,
    new_converted_date date,
    reason text,
    created_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.doctor_commitment_logs OWNER TO postgres;

--
-- Name: doctors; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.doctors (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    specialty text,
    clinic_name text,
    city text,
    area text,
    phone text,
    prescribing_status text DEFAULT 'uncommitted'::text,
    interests text[],
    behavior_notes text,
    assigned_rep_id uuid,
    rep_employee_id text,
    follow_up_date date,
    dob date,
    anniversary date,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    division text DEFAULT 'Beta'::text,
    converted_date date,
    classification text DEFAULT 'focus'::text NOT NULL,
    headquarters text,
    source_system text,
    tenant_id uuid,
    CONSTRAINT chk_doctor_classification CHECK ((classification = ANY (ARRAY['focus'::text, 'core'::text, 'non_prescriber'::text])))
);


ALTER TABLE public.doctors OWNER TO postgres;

--
-- Name: employees; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.employees (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    role public.user_role DEFAULT 'rep'::public.user_role NOT NULL,
    manager_id uuid,
    headquarters text,
    phone text,
    email text,
    employee_id text,
    created_at timestamp with time zone DEFAULT now(),
    auth_user_id uuid,
    manager_employee_id text,
    division text DEFAULT 'Beta'::text,
    status text DEFAULT 'active'::text,
    last_active_at timestamp with time zone,
    tenant_id uuid
);


ALTER TABLE public.employees OWNER TO postgres;

--
-- Name: products; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    category text,
    form text,
    mrp numeric,
    is_high_selling boolean DEFAULT false,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    division text DEFAULT 'Beta'::text,
    tenant_id uuid
);


ALTER TABLE public.products OWNER TO postgres;

--
-- Name: sales_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sales_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    doctor_id uuid,
    rep_id uuid,
    pharmacy_name text,
    product_id uuid,
    quantity integer DEFAULT 0,
    unit_price numeric DEFAULT 0,
    total_value numeric DEFAULT 0,
    log_date date DEFAULT CURRENT_DATE,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    tenant_id uuid,
    pharmacy_area text,
    pharmacy_contact text,
    interaction_notes text
);


ALTER TABLE public.sales_logs OWNER TO postgres;

--
-- Name: secondary_sales; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.secondary_sales (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    division text NOT NULL,
    headquarters text NOT NULL,
    stockist_id uuid,
    stockist_name text NOT NULL,
    product_id uuid,
    product_name text NOT NULL,
    category text NOT NULL,
    nrv numeric(10,2) NOT NULL,
    sec_qty integer DEFAULT 0 NOT NULL,
    fo_qty integer DEFAULT 0 NOT NULL,
    sec_value numeric(14,2) DEFAULT 0.00 NOT NULL,
    fo_value numeric(14,2) DEFAULT 0.00 NOT NULL,
    total_value numeric(14,2) DEFAULT 0.00 NOT NULL,
    month_year text NOT NULL,
    entered_by uuid,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.secondary_sales OWNER TO postgres;

--
-- Name: stockists; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.stockists (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    code text,
    headquarters text NOT NULL,
    division text NOT NULL,
    contact_person text,
    phone text,
    email text,
    address text,
    is_placeholder boolean DEFAULT false,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.stockists OWNER TO postgres;

--
-- Name: tenant_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tenant_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.tenant_settings OWNER TO postgres;

--
-- Name: tenants; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tenants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    logo_url text,
    primary_color text DEFAULT '#3B6FFF'::text NOT NULL,
    plan text DEFAULT 'growth'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.tenants OWNER TO postgres;

--
-- Name: visits; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.visits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    doctor_id uuid NOT NULL,
    rep_id uuid NOT NULL,
    visit_date timestamp with time zone DEFAULT now() NOT NULL,
    products_pushed uuid[],
    reaction public.visit_reaction,
    promises text,
    personal_notes text,
    next_action text,
    follow_up_date date,
    committed boolean DEFAULT false,
    committed_at timestamp with time zone,
    committed_product_ids uuid[],
    logged_by_role character varying(50) DEFAULT 'rep'::character varying,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    tenant_id uuid
);


ALTER TABLE public.visits OWNER TO postgres;

--
-- Name: announcements announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_pkey PRIMARY KEY (id);


--
-- Name: daily_plans daily_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_pkey PRIMARY KEY (id);


--
-- Name: doctor_commitment_logs doctor_commitment_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctor_commitment_logs
    ADD CONSTRAINT doctor_commitment_logs_pkey PRIMARY KEY (id);


--
-- Name: doctors doctors_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctors
    ADD CONSTRAINT doctors_pkey PRIMARY KEY (id);


--
-- Name: employees employees_employee_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_employee_id_key UNIQUE (employee_id);


--
-- Name: employees employees_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_pkey PRIMARY KEY (id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: sales_logs sales_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_logs
    ADD CONSTRAINT sales_logs_pkey PRIMARY KEY (id);


--
-- Name: secondary_sales secondary_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT secondary_sales_pkey PRIMARY KEY (id);


--
-- Name: stockists stockists_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.stockists
    ADD CONSTRAINT stockists_pkey PRIMARY KEY (id);


--
-- Name: tenant_settings tenant_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_settings
    ADD CONSTRAINT tenant_settings_pkey PRIMARY KEY (id);


--
-- Name: tenant_settings tenant_settings_tenant_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_settings
    ADD CONSTRAINT tenant_settings_tenant_id_key UNIQUE (tenant_id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_slug_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_slug_key UNIQUE (slug);


--
-- Name: daily_plans unique_rep_doctor_plan_date; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT unique_rep_doctor_plan_date UNIQUE (rep_id, doctor_id, plan_date);


--
-- Name: secondary_sales uq_sec_sales_entry; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT uq_sec_sales_entry UNIQUE (division, headquarters, stockist_name, product_name, month_year);


--
-- Name: stockists uq_stockist_name_hq_div; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.stockists
    ADD CONSTRAINT uq_stockist_name_hq_div UNIQUE (name, headquarters, division);


--
-- Name: visits visits_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_pkey PRIMARY KEY (id);


--
-- Name: idx_announcements_created_by; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_announcements_created_by ON public.announcements USING btree (created_by);


--
-- Name: idx_announcements_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_announcements_tenant_id ON public.announcements USING btree (tenant_id);


--
-- Name: idx_commitment_logs_tenant_doctor; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_commitment_logs_tenant_doctor ON public.doctor_commitment_logs USING btree (tenant_id, doctor_id, created_at DESC);


--
-- Name: idx_daily_plans_doctor_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_doctor_id ON public.daily_plans USING btree (doctor_id);


--
-- Name: idx_daily_plans_rep_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_rep_date ON public.daily_plans USING btree (rep_id, plan_date);


--
-- Name: idx_daily_plans_status_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_status_date ON public.daily_plans USING btree (status, plan_date DESC);


--
-- Name: idx_daily_plans_tenant_plan_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_tenant_plan_date ON public.daily_plans USING btree (tenant_id, plan_date DESC);


--
-- Name: idx_daily_plans_tenant_rep_plan_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_tenant_rep_plan_date ON public.daily_plans USING btree (tenant_id, rep_id, plan_date DESC);


--
-- Name: idx_daily_plans_visit_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_daily_plans_visit_id ON public.daily_plans USING btree (visit_id) WHERE (visit_id IS NOT NULL);


--
-- Name: idx_doctors_converted; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_converted ON public.doctors USING btree (converted_date DESC) WHERE (converted_date IS NOT NULL);


--
-- Name: idx_doctors_division_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_division_status ON public.doctors USING btree (division, status);


--
-- Name: idx_doctors_name_search; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_name_search ON public.doctors USING gin (name public.gin_trgm_ops);


--
-- Name: idx_doctors_rep_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_rep_status ON public.doctors USING btree (assigned_rep_id, status);


--
-- Name: idx_doctors_tenant_converted_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_tenant_converted_date ON public.doctors USING btree (tenant_id, converted_date) WHERE (converted_date IS NOT NULL);


--
-- Name: idx_doctors_tenant_follow_up; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_tenant_follow_up ON public.doctors USING btree (tenant_id, follow_up_date) WHERE (status = 'active'::text);


--
-- Name: idx_doctors_tenant_status_division; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_tenant_status_division ON public.doctors USING btree (tenant_id, status, division);


--
-- Name: idx_doctors_tenant_status_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_tenant_status_name ON public.doctors USING btree (tenant_id, status, name);


--
-- Name: idx_doctors_tenant_status_rep; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_doctors_tenant_status_rep ON public.doctors USING btree (tenant_id, status, assigned_rep_id);


--
-- Name: idx_employees_auth_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employees_auth_user_id ON public.employees USING btree (auth_user_id) WHERE (auth_user_id IS NOT NULL);


--
-- Name: idx_employees_manager_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employees_manager_id ON public.employees USING btree (manager_id) WHERE (manager_id IS NOT NULL);


--
-- Name: idx_employees_tenant_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_employees_tenant_status ON public.employees USING btree (tenant_id, status);


--
-- Name: idx_products_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_products_tenant_id ON public.products USING btree (tenant_id);


--
-- Name: idx_sales_doctor_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_doctor_date ON public.sales_logs USING btree (doctor_id, log_date DESC);


--
-- Name: idx_sales_logs_log_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_logs_log_date ON public.sales_logs USING btree (log_date);


--
-- Name: idx_sales_logs_product_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_logs_product_id ON public.sales_logs USING btree (product_id);


--
-- Name: idx_sales_logs_tenant_doctor_log_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_logs_tenant_doctor_log_date ON public.sales_logs USING btree (tenant_id, doctor_id, log_date DESC);


--
-- Name: idx_sales_logs_tenant_log_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_logs_tenant_log_date ON public.sales_logs USING btree (tenant_id, log_date DESC);


--
-- Name: idx_sales_logs_tenant_rep_log_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_logs_tenant_rep_log_date ON public.sales_logs USING btree (tenant_id, rep_id, log_date DESC);


--
-- Name: idx_sales_rep_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_rep_date ON public.sales_logs USING btree (rep_id, log_date DESC);


--
-- Name: idx_sec_sales_div_month; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sec_sales_div_month ON public.secondary_sales USING btree (division, month_year);


--
-- Name: idx_sec_sales_hq; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sec_sales_hq ON public.secondary_sales USING btree (headquarters);


--
-- Name: idx_sec_sales_product; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sec_sales_product ON public.secondary_sales USING btree (product_name);


--
-- Name: idx_secondary_sales_entered_by; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_entered_by ON public.secondary_sales USING btree (entered_by);


--
-- Name: idx_secondary_sales_month_div; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_month_div ON public.secondary_sales USING btree (month_year, division);


--
-- Name: idx_secondary_sales_product_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_product_id ON public.secondary_sales USING btree (product_id);


--
-- Name: idx_secondary_sales_stockist; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_stockist ON public.secondary_sales USING btree (stockist_name, month_year);


--
-- Name: idx_secondary_sales_stockist_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_stockist_id ON public.secondary_sales USING btree (stockist_id);


--
-- Name: idx_secondary_sales_tenant_month_division; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_secondary_sales_tenant_month_division ON public.secondary_sales USING btree (tenant_id, month_year, division);


--
-- Name: idx_stockists_division; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_stockists_division ON public.stockists USING btree (division);


--
-- Name: idx_stockists_hq; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_stockists_hq ON public.stockists USING btree (headquarters);


--
-- Name: idx_stockists_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_stockists_tenant_id ON public.stockists USING btree (tenant_id);


--
-- Name: idx_visits_committed; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_committed ON public.visits USING btree (doctor_id, visit_date DESC) WHERE (committed = true);


--
-- Name: idx_visits_doctor_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_doctor_date ON public.visits USING btree (doctor_id, visit_date DESC);


--
-- Name: idx_visits_logged_role; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_logged_role ON public.visits USING btree (logged_by_role, visit_date DESC);


--
-- Name: idx_visits_rep_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_rep_date ON public.visits USING btree (rep_id, visit_date DESC);


--
-- Name: idx_visits_tenant_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_tenant_created_at ON public.visits USING btree (tenant_id, created_at DESC);


--
-- Name: idx_visits_tenant_doctor_visit_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_tenant_doctor_visit_date ON public.visits USING btree (tenant_id, doctor_id, visit_date DESC);


--
-- Name: idx_visits_tenant_rep_visit_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_tenant_rep_visit_date ON public.visits USING btree (tenant_id, rep_id, visit_date DESC);


--
-- Name: idx_visits_tenant_visit_date_doctor; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_tenant_visit_date_doctor ON public.visits USING btree (tenant_id, visit_date, doctor_id, rep_id);


--
-- Name: idx_visits_visit_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_visits_visit_date ON public.visits USING btree (visit_date);


--
-- Name: daily_plans trg_daily_plans_fill_tenant; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_daily_plans_fill_tenant BEFORE INSERT ON public.daily_plans FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();


--
-- Name: sales_logs trg_sales_logs_fill_tenant; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_sales_logs_fill_tenant BEFORE INSERT ON public.sales_logs FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();


--
-- Name: visits trg_visits_fill_tenant; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_visits_fill_tenant BEFORE INSERT ON public.visits FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();


--
-- Name: announcements announcements_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.employees(id);


--
-- Name: announcements announcements_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: daily_plans daily_plans_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id) ON DELETE CASCADE;


--
-- Name: daily_plans daily_plans_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.employees(id) ON DELETE CASCADE;


--
-- Name: daily_plans daily_plans_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: daily_plans daily_plans_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.visits(id);


--
-- Name: doctor_commitment_logs doctor_commitment_logs_changed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctor_commitment_logs
    ADD CONSTRAINT doctor_commitment_logs_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.employees(id);


--
-- Name: doctor_commitment_logs doctor_commitment_logs_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctor_commitment_logs
    ADD CONSTRAINT doctor_commitment_logs_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id) ON DELETE CASCADE;


--
-- Name: doctor_commitment_logs doctor_commitment_logs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctor_commitment_logs
    ADD CONSTRAINT doctor_commitment_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: doctors doctors_assigned_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctors
    ADD CONSTRAINT doctors_assigned_rep_id_fkey FOREIGN KEY (assigned_rep_id) REFERENCES public.employees(id);


--
-- Name: doctors doctors_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.doctors
    ADD CONSTRAINT doctors_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: employees employees_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES public.employees(id);


--
-- Name: employees employees_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: products products_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: sales_logs sales_logs_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_logs
    ADD CONSTRAINT sales_logs_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id) ON DELETE SET NULL;


--
-- Name: sales_logs sales_logs_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_logs
    ADD CONSTRAINT sales_logs_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: sales_logs sales_logs_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_logs
    ADD CONSTRAINT sales_logs_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.employees(id) ON DELETE SET NULL;


--
-- Name: sales_logs sales_logs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_logs
    ADD CONSTRAINT sales_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: secondary_sales secondary_sales_entered_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT secondary_sales_entered_by_fkey FOREIGN KEY (entered_by) REFERENCES public.employees(id) ON DELETE SET NULL;


--
-- Name: secondary_sales secondary_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT secondary_sales_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: secondary_sales secondary_sales_stockist_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT secondary_sales_stockist_id_fkey FOREIGN KEY (stockist_id) REFERENCES public.stockists(id) ON DELETE SET NULL;


--
-- Name: secondary_sales secondary_sales_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.secondary_sales
    ADD CONSTRAINT secondary_sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: stockists stockists_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.stockists
    ADD CONSTRAINT stockists_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tenant_settings tenant_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_settings
    ADD CONSTRAINT tenant_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: visits visits_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id) ON DELETE CASCADE;


--
-- Name: visits visits_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.employees(id);


--
-- Name: visits visits_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: secondary_sales Allow public insert secondary_sales; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public insert secondary_sales" ON public.secondary_sales FOR INSERT WITH CHECK (true);


--
-- Name: stockists Allow public insert stockists; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public insert stockists" ON public.stockists FOR INSERT WITH CHECK (true);


--
-- Name: secondary_sales Allow public read secondary_sales; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public read secondary_sales" ON public.secondary_sales FOR SELECT USING (true);


--
-- Name: stockists Allow public read stockists; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public read stockists" ON public.stockists FOR SELECT USING (true);


--
-- Name: secondary_sales Allow public update secondary_sales; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public update secondary_sales" ON public.secondary_sales FOR UPDATE USING (true);


--
-- Name: stockists Allow public update stockists; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Allow public update stockists" ON public.stockists FOR UPDATE USING (true);


--
-- Name: announcements Dev Full Access Announcements; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Announcements" ON public.announcements USING (true) WITH CHECK (true);


--
-- Name: doctor_commitment_logs Dev Full Access Commitment Logs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Commitment Logs" ON public.doctor_commitment_logs USING (true) WITH CHECK (true);


--
-- Name: daily_plans Dev Full Access Daily Plans; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Daily Plans" ON public.daily_plans USING (true) WITH CHECK (true);


--
-- Name: doctors Dev Full Access Doctors; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Doctors" ON public.doctors USING (true) WITH CHECK (true);


--
-- Name: employees Dev Full Access Employees; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Employees" ON public.employees USING (true) WITH CHECK (true);


--
-- Name: products Dev Full Access Products; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Products" ON public.products USING (true) WITH CHECK (true);


--
-- Name: sales_logs Dev Full Access Sales; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Sales" ON public.sales_logs USING (true) WITH CHECK (true);


--
-- Name: visits Dev Full Access Visits; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Dev Full Access Visits" ON public.visits USING (true) WITH CHECK (true);


--
-- Name: announcements; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_plans; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: doctor_commitment_logs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.doctor_commitment_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: doctors; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;

--
-- Name: employees; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_logs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.sales_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: secondary_sales; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.secondary_sales ENABLE ROW LEVEL SECURITY;

--
-- Name: stockists; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.stockists ENABLE ROW LEVEL SECURITY;

--
-- Name: tenant_settings; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: tenants; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

--
-- Name: visits; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[], p_month integer, p_division text, p_rep_id uuid, p_default_division text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[], p_month integer, p_division text, p_rep_id uuid, p_default_division text) TO anon;
GRANT ALL ON FUNCTION public.app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[], p_month integer, p_division text, p_rep_id uuid, p_default_division text) TO authenticated;
GRANT ALL ON FUNCTION public.app_doctor_birthdays(p_tenant_id uuid, p_scope_rep_ids uuid[], p_month integer, p_division text, p_rep_id uuid, p_default_division text) TO service_role;


--
-- Name: FUNCTION app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_division text, p_manager_id uuid, p_rep_id uuid, p_classification text, p_status text, p_search text, p_sort text, p_limit integer, p_offset integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_division text, p_manager_id uuid, p_rep_id uuid, p_classification text, p_status text, p_search text, p_sort text, p_limit integer, p_offset integer) TO anon;
GRANT ALL ON FUNCTION public.app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_division text, p_manager_id uuid, p_rep_id uuid, p_classification text, p_status text, p_search text, p_sort text, p_limit integer, p_offset integer) TO authenticated;
GRANT ALL ON FUNCTION public.app_doctor_page(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_division text, p_manager_id uuid, p_rep_id uuid, p_classification text, p_status text, p_search text, p_sort text, p_limit integer, p_offset integer) TO service_role;


--
-- Name: FUNCTION app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date, p_commit_end date); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date, p_commit_end date) TO anon;
GRANT ALL ON FUNCTION public.app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date, p_commit_end date) TO authenticated;
GRANT ALL ON FUNCTION public.app_person_points(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_daily_target integer, p_commit_start date, p_commit_end date) TO service_role;


--
-- Name: FUNCTION app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[], p_plan_month text, p_need_role text, p_owner_ids uuid[], p_division text, p_exclude_ids uuid[], p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer, p_sort text, p_today date, p_class_days jsonb, p_chip text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[], p_plan_month text, p_need_role text, p_owner_ids uuid[], p_division text, p_exclude_ids uuid[], p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer, p_sort text, p_today date, p_class_days jsonb, p_chip text) TO anon;
GRANT ALL ON FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[], p_plan_month text, p_need_role text, p_owner_ids uuid[], p_division text, p_exclude_ids uuid[], p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer, p_sort text, p_today date, p_class_days jsonb, p_chip text) TO authenticated;
GRANT ALL ON FUNCTION public.app_planner_pool(p_tenant_id uuid, p_scope_rep_ids uuid[], p_plan_month text, p_need_role text, p_owner_ids uuid[], p_division text, p_exclude_ids uuid[], p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer, p_sort text, p_today date, p_class_days jsonb, p_chip text) TO service_role;


--
-- Name: FUNCTION app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_cadence_month text, p_rep_target integer, p_manager_target integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_cadence_month text, p_rep_target integer, p_manager_target integer) TO anon;
GRANT ALL ON FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_cadence_month text, p_rep_target integer, p_manager_target integer) TO authenticated;
GRANT ALL ON FUNCTION public.app_pool_base(p_tenant_id uuid, p_scope_rep_ids uuid[], p_visitor_ids uuid[], p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_today date, p_overdue_days integer, p_default_division text, p_cadence_month text, p_rep_target integer, p_manager_target integer) TO service_role;


--
-- Name: FUNCTION app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid, p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_commit_start date, p_commit_end date, p_default_division text, p_division text, p_manager_id uuid, p_search text, p_sort text, p_limit integer, p_offset integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid, p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_commit_start date, p_commit_end date, p_default_division text, p_division text, p_manager_id uuid, p_search text, p_sort text, p_limit integer, p_offset integer) TO anon;
GRANT ALL ON FUNCTION public.app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid, p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_commit_start date, p_commit_end date, p_default_division text, p_division text, p_manager_id uuid, p_search text, p_sort text, p_limit integer, p_offset integer) TO authenticated;
GRANT ALL ON FUNCTION public.app_team_roster(p_tenant_id uuid, p_viewer_id uuid, p_role text, p_focus_id uuid, p_month_start timestamp with time zone, p_month_end timestamp with time zone, p_sales_start date, p_sales_end date, p_commit_start date, p_commit_end date, p_default_division text, p_division text, p_manager_id uuid, p_search text, p_sort text, p_limit integer, p_offset integer) TO service_role;


--
-- Name: FUNCTION app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text) TO anon;
GRANT ALL ON FUNCTION public.app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text) TO authenticated;
GRANT ALL ON FUNCTION public.app_team_scope(p_tenant_id uuid, p_viewer_id uuid, p_role text) TO service_role;


--
-- Name: FUNCTION fill_tenant_from_doctor(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.fill_tenant_from_doctor() TO anon;
GRANT ALL ON FUNCTION public.fill_tenant_from_doctor() TO authenticated;
GRANT ALL ON FUNCTION public.fill_tenant_from_doctor() TO service_role;


--
-- Name: FUNCTION rls_auto_enable(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rls_auto_enable() TO anon;
GRANT ALL ON FUNCTION public.rls_auto_enable() TO authenticated;
GRANT ALL ON FUNCTION public.rls_auto_enable() TO service_role;


--
-- Name: FUNCTION rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]) TO anon;
GRANT ALL ON FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_cadence_scoreboard(p_tenant_id uuid, p_month text, p_as_of date, p_rep_target integer, p_manager_target integer, p_working_dows integer[]) TO service_role;


--
-- Name: FUNCTION rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_manager text, p_rep text, p_territory text, p_filter text, p_limit integer, p_offset integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_manager text, p_rep text, p_territory text, p_filter text, p_limit integer, p_offset integer) TO anon;
GRANT ALL ON FUNCTION public.rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_manager text, p_rep text, p_territory text, p_filter text, p_limit integer, p_offset integer) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_continuity_page(p_tenant_id uuid, p_to_month text, p_division text, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_manager text, p_rep text, p_territory text, p_filter text, p_limit integer, p_offset integer) TO service_role;


--
-- Name: FUNCTION rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) TO anon;
GRANT ALL ON FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_daily_rep_counts(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone) TO service_role;


--
-- Name: FUNCTION rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer) TO anon;
GRANT ALL ON FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_doctor_cadence(p_tenant_id uuid, p_month text, p_assigned_rep_ids uuid[], p_division text, p_doctor_ids uuid[], p_classification text, p_unmet text, p_search text, p_rep_target integer, p_manager_target integer, p_limit integer, p_offset integer) TO service_role;


--
-- Name: FUNCTION rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]) TO anon;
GRANT ALL ON FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_doctor_month_series(p_tenant_id uuid, p_from_month text, p_to_month text, p_rep_ids uuid[]) TO service_role;


--
-- Name: FUNCTION rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone) TO anon;
GRANT ALL ON FUNCTION public.rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_last_visit_by_employee(p_tenant_id uuid, p_since timestamp with time zone) TO service_role;


--
-- Name: FUNCTION rpt_missing_details(p_tenant_id uuid, p_division text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_missing_details(p_tenant_id uuid, p_division text) TO anon;
GRANT ALL ON FUNCTION public.rpt_missing_details(p_tenant_id uuid, p_division text) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_missing_details(p_tenant_id uuid, p_division text) TO service_role;


--
-- Name: FUNCTION rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_sales_start date, p_sales_end date); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_sales_start date, p_sales_end date) TO anon;
GRANT ALL ON FUNCTION public.rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_sales_start date, p_sales_end date) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_missing_details_doctors(p_tenant_id uuid, p_rep_id uuid, p_tf_start timestamp with time zone, p_tf_end timestamp with time zone, p_sales_start date, p_sales_end date) TO service_role;


--
-- Name: FUNCTION rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text) TO anon;
GRANT ALL ON FUNCTION public.rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_secondary_totals(p_tenant_id uuid, p_month text, p_division text) TO service_role;


--
-- Name: FUNCTION rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[]); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[]) TO anon;
GRANT ALL ON FUNCTION public.rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[]) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_visits_by_day(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_rep_ids uuid[]) TO service_role;


--
-- Name: FUNCTION rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text) TO anon;
GRANT ALL ON FUNCTION public.rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text) TO authenticated;
GRANT ALL ON FUNCTION public.rpt_visits_by_day_role(p_tenant_id uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_division text) TO service_role;


--
-- Name: FUNCTION sync_visit_links(p_visit_id uuid); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.sync_visit_links(p_visit_id uuid) TO anon;
GRANT ALL ON FUNCTION public.sync_visit_links(p_visit_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.sync_visit_links(p_visit_id uuid) TO service_role;


--
-- Name: TABLE announcements; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.announcements TO anon;
GRANT ALL ON TABLE public.announcements TO authenticated;
GRANT ALL ON TABLE public.announcements TO service_role;


--
-- Name: TABLE daily_plans; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.daily_plans TO anon;
GRANT ALL ON TABLE public.daily_plans TO authenticated;
GRANT ALL ON TABLE public.daily_plans TO service_role;


--
-- Name: TABLE doctor_commitment_logs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.doctor_commitment_logs TO anon;
GRANT ALL ON TABLE public.doctor_commitment_logs TO authenticated;
GRANT ALL ON TABLE public.doctor_commitment_logs TO service_role;


--
-- Name: TABLE doctors; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.doctors TO anon;
GRANT ALL ON TABLE public.doctors TO authenticated;
GRANT ALL ON TABLE public.doctors TO service_role;


--
-- Name: TABLE employees; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.employees TO anon;
GRANT ALL ON TABLE public.employees TO authenticated;
GRANT ALL ON TABLE public.employees TO service_role;


--
-- Name: TABLE products; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.products TO anon;
GRANT ALL ON TABLE public.products TO authenticated;
GRANT ALL ON TABLE public.products TO service_role;


--
-- Name: TABLE sales_logs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.sales_logs TO anon;
GRANT ALL ON TABLE public.sales_logs TO authenticated;
GRANT ALL ON TABLE public.sales_logs TO service_role;


--
-- Name: TABLE secondary_sales; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.secondary_sales TO anon;
GRANT ALL ON TABLE public.secondary_sales TO authenticated;
GRANT ALL ON TABLE public.secondary_sales TO service_role;


--
-- Name: TABLE stockists; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.stockists TO anon;
GRANT ALL ON TABLE public.stockists TO authenticated;
GRANT ALL ON TABLE public.stockists TO service_role;


--
-- Name: TABLE tenant_settings; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.tenant_settings TO anon;
GRANT ALL ON TABLE public.tenant_settings TO authenticated;
GRANT ALL ON TABLE public.tenant_settings TO service_role;


--
-- Name: TABLE tenants; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.tenants TO anon;
GRANT ALL ON TABLE public.tenants TO authenticated;
GRANT ALL ON TABLE public.tenants TO service_role;


--
-- Name: TABLE visits; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.visits TO anon;
GRANT ALL ON TABLE public.visits TO authenticated;
GRANT ALL ON TABLE public.visits TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--


