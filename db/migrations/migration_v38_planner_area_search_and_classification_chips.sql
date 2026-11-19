-- ==============================================================================
-- Migration V38: Planner Area Search, Explicit Area Filter & Classification Chips
-- Description:
--   1. Enables doctor search by Area in app_planner_pool (b.area ILIKE %v_q%).
--   2. Adds optional p_area parameter to filter specifically by area.
--   3. Adds 'core' and 'non_prescriber' support to p_chip in app_planner_pool.
--
-- Author: Tetraedge Tech (Meu Amor Field Intelligence System)
-- Date: 2026-11-16
-- ==============================================================================

-- Drop previous overloaded signatures to ensure PostgREST unambiguously resolves app_planner_pool
DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text);
DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text, text);

CREATE OR REPLACE FUNCTION public.app_planner_pool(
  p_tenant_id uuid,
  p_scope_rep_ids uuid[] DEFAULT NULL::uuid[],
  p_plan_month text DEFAULT NULL::text,
  p_need_role text DEFAULT 'rep'::text,
  p_owner_ids uuid[] DEFAULT NULL::uuid[],
  p_division text DEFAULT NULL::text,
  p_exclude_ids uuid[] DEFAULT NULL::uuid[],
  p_search text DEFAULT NULL::text,
  p_rep_target integer DEFAULT 2,
  p_manager_target integer DEFAULT 1,
  p_limit integer DEFAULT 10,
  p_offset integer DEFAULT 0,
  p_sort text DEFAULT 'need'::text,
  p_today date DEFAULT NULL::date,
  p_class_days jsonb DEFAULT '{"focus": 14, "core": 21, "non_prescriber": 30}'::jsonb,
  p_chip text DEFAULT NULL::text,
  p_area text DEFAULT NULL::text
)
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
  v_area text := nullif(btrim(coalesce(p_area, '')), '');
  v_today date := coalesce(p_today, (now() AT TIME ZONE 'Asia/Kolkata')::date);
BEGIN
  WITH base AS (
    SELECT b.*,
           CASE p_need_role WHEN 'area_manager' THEN b.am_need WHEN 'division_manager' THEN b.dm_need ELSE b.rep_need END AS need
    FROM public.app_pool_base(
      p_tenant_id, p_scope_rep_ids, p_scope_rep_ids,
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
                       OR b.city ILIKE '%' || v_q || '%'
                       OR b.area ILIKE '%' || v_q || '%')
      AND (v_area IS NULL OR b.area ILIKE '%' || v_area || '%')
      -- Pill rules
      AND (p_chip IS NULL
           OR (p_chip = 'overdue'         AND b.is_overdue)
           OR (p_chip = 'focus'           AND b.classification = 'focus')
           OR (p_chip = 'core'            AND b.classification = 'core')
           OR (p_chip = 'non_prescriber'  AND b.classification = 'non_prescriber')
           OR (p_chip = 'committed'       AND b.is_committed))
  ),
  ranked AS (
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

GRANT EXECUTE ON FUNCTION public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, integer, integer, integer, integer, text, date, jsonb, text, text) TO authenticated, service_role;
