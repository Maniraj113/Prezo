-- =============================================================================
-- Migration v26: Daily Planner pool pills (All / Overdue / Focus / Committed)
-- =============================================================================
-- Why: the Planner's Doctor Pool should offer the same pills as My Doctors.
-- Filtering stays in SQL (Zero Browser-Side Filtering Law).
--
-- What: app_planner_pool gains one optional parameter, p_chip. Everything else is
-- unchanged from migration v25. The app sends p_chip only when a pill other than
-- "All" is selected, so screens keep working before this migration is run.
--
-- Safe to re-run. Read-only function; no data is changed.
-- Run in the Supabase SQL editor after migration v25.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 5. Daily Planner pool: doctors not yet planned for the day, page of 10
--    p_sort = 'need'    : visits still owed this month for the planning role, then name
--    p_sort = 'suggest' : "Plan my day" ranking (same rules as before):
--        committed but not billed in 30 days, visits still owed, days overdue for the
--        doctor's priority (A/B/C days), Focus, priority; then the top pick's area; then the rest
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, int, int, int, int);
DROP FUNCTION IF EXISTS public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, int, int, int, int, text, date, jsonb);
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
  p_priority_days    jsonb   DEFAULT '{"A":14,"B":21,"C":30}',
  p_chip             text    DEFAULT NULL    -- NULL | 'overdue' | 'focus' | 'committed' (My Doctors pills)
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

GRANT EXECUTE ON FUNCTION public.app_planner_pool(uuid, uuid[], text, text, uuid[], text, uuid[], text, int, int, int, int, text, date, jsonb, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
