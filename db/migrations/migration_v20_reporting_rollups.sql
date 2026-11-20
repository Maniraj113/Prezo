-- =============================================================================
-- Migration v20: Database-Side Reporting Rollups & Atomic Visit Sync
-- Requires:  migration_v18 (tenant_id columns) and migration_v19 (indexes)
-- Purpose:
--   Dashboards, Command Center and Executive Reports used to download every
--   visit / sales row in a period and aggregate in Node. At real volume
--   (~100k visits per 6 months) that is either silently truncated by the
--   1,000-row API cap or exceeds memory/time limits. These functions return
--   one row per doctor (or per rep per day) instead.
--
--   All functions are SECURITY INVOKER (the default): Row Level Security of
--   the calling user still applies. search_path is pinned.
--   All calendar bucketing uses the IST calendar (Asia/Kolkata).
--
-- Safe & idempotent: CREATE OR REPLACE FUNCTION only. No data is modified
-- except by sync_visit_links(), which the app calls after saving a visit.
--
-- DEPLOY ORDER: run this migration BEFORE deploying app version 1.37.0+.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Visit rollup per (doctor, rep) for a time window
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_visit_rollup(
  p_tenant_id uuid,
  p_start     timestamptz DEFAULT NULL,
  p_end       timestamptz DEFAULT NULL,
  p_rep_ids   uuid[]      DEFAULT NULL
)
RETURNS TABLE (
  doctor_id       uuid,
  rep_id          uuid,
  visit_count     integer,
  committed_count integer,
  last_visit      timestamptz,
  visit_days      date[]
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    v.doctor_id,
    v.rep_id,
    count(*)::int                                   AS visit_count,
    (count(*) FILTER (WHERE v.committed))::int       AS committed_count,
    max(v.visit_date)::timestamptz                    AS last_visit,
    array_agg(DISTINCT (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date
              ORDER BY (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date) AS visit_days
  FROM public.visits v
  WHERE v.tenant_id = p_tenant_id
    AND (p_start   IS NULL OR v.visit_date >= p_start)
    AND (p_end     IS NULL OR v.visit_date <= p_end)
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY v.doctor_id, v.rep_id
$$;

COMMENT ON FUNCTION public.rpt_visit_rollup IS
  'Visits per (doctor, rep) in a window: count, committed count, last visit, distinct IST visit days.';

-- -----------------------------------------------------------------------------
-- 2. Sales rollup per (doctor, rep) for a date window
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_sales_rollup(
  p_tenant_id uuid,
  p_start     date  DEFAULT NULL,
  p_end       date  DEFAULT NULL,
  p_rep_ids   uuid[] DEFAULT NULL
)
RETURNS TABLE (
  doctor_id   uuid,
  rep_id      uuid,
  sales_total numeric,
  log_count   integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    s.doctor_id,
    s.rep_id,
    coalesce(sum(s.total_value), 0) AS sales_total,
    count(*)::int                   AS log_count
  FROM public.sales_logs s
  WHERE s.tenant_id = p_tenant_id
    AND (p_start   IS NULL OR s.log_date >= p_start)
    AND (p_end     IS NULL OR s.log_date <= p_end)
    AND (p_rep_ids IS NULL OR s.rep_id = ANY (p_rep_ids))
  GROUP BY s.doctor_id, s.rep_id
$$;

COMMENT ON FUNCTION public.rpt_sales_rollup IS
  'Sales value per (doctor, rep) in an inclusive date window.';

-- -----------------------------------------------------------------------------
-- 3. Monthly series per doctor (IST months 'YYYY-MM', inclusive)
--    One row per doctor; visits[i] / sales[i] align with the months from
--    p_from_month to p_to_month. Doctors with no activity are omitted.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_doctor_month_series(
  p_tenant_id  uuid,
  p_from_month text,
  p_to_month   text,
  p_rep_ids    uuid[] DEFAULT NULL
)
RETURNS TABLE (
  doctor_id uuid,
  visits    integer[],
  sales     numeric[]
)
LANGUAGE sql
STABLE
SET search_path = public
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

COMMENT ON FUNCTION public.rpt_doctor_month_series IS
  'Per doctor: visit counts and sales totals for each IST month in a range, as aligned arrays (trend charts, 12-month continuity matrix).';

-- -----------------------------------------------------------------------------
-- 4. Latest visit per doctor (all time)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpt_latest_visits(
  p_tenant_id uuid,
  p_rep_ids   uuid[] DEFAULT NULL
)
RETURNS TABLE (
  doctor_id  uuid,
  last_visit timestamptz
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT v.doctor_id, max(v.visit_date)::timestamptz AS last_visit
  FROM public.visits v
  WHERE v.tenant_id = p_tenant_id
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY v.doctor_id
$$;

COMMENT ON FUNCTION public.rpt_latest_visits IS
  'Most recent visit timestamp per doctor (used for overdue / neglected-doctor checks).';

-- -----------------------------------------------------------------------------
-- 5. Visits per rep per IST day (daily trend charts)
-- -----------------------------------------------------------------------------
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
  WHERE v.tenant_id = p_tenant_id
    AND v.visit_date >= p_start
    AND v.visit_date <= p_end
  GROUP BY 1, 2
$$;

COMMENT ON FUNCTION public.rpt_daily_rep_counts IS
  'Visits and committed visits per rep per IST day in a window.';

-- -----------------------------------------------------------------------------
-- 6. Atomic post-save sync for a visit
--    - daily_plans: the plan for (rep, doctor, IST visit day) is marked
--      completed and linked; any other plan still linked to this visit is
--      reset to pending.
--    - doctors.converted_date: earliest IST day of a committed visit.
--    Replaces 3-6 sequential API round trips per visit save.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_visit_links(p_visit_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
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

COMMENT ON FUNCTION public.sync_visit_links IS
  'After a visit is inserted or edited: re-link its daily plan and recompute the doctor''s converted_date atomically.';

-- -----------------------------------------------------------------------------
-- 7. Allow API roles to call the functions (RLS still applies inside them)
-- -----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.rpt_visit_rollup(uuid, timestamptz, timestamptz, uuid[])      TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_sales_rollup(uuid, date, date, uuid[])                    TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_doctor_month_series(uuid, text, text, uuid[])             TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_latest_visits(uuid, uuid[])                               TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpt_daily_rep_counts(uuid, timestamptz, timestamptz)          TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_visit_links(uuid)                                        TO authenticated, service_role;

-- Make the new functions visible to the API immediately
NOTIFY pgrst, 'reload schema';
