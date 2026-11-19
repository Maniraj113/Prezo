-- =============================================================================
-- Migration v34: leaderboard points restart (visits counted in the points window)
-- =============================================================================
-- Why: points restart from the tenant's pointsCountFrom date (src/lib/config/tenant.ts).
-- Days at the daily target and newly committed doctors already use the window
-- passed to app_person_points; visit points did not (they used all visits of the
-- month from rpt_cadence_scoreboard).
--
-- What: app_person_points also returns `visits` = visits by the person in the window
-- (active doctors only, same rule as target days). The app uses it for visit points.
--
-- Backward compatible: callers that ignore the new column keep working.
-- The return type changes, so DROP + CREATE in one transaction. No data is changed.
-- =============================================================================

DROP FUNCTION IF EXISTS public.app_person_points(uuid, timestamptz, timestamptz, integer, date, date);

CREATE FUNCTION public.app_person_points(
  p_tenant_id     uuid,
  p_start         timestamptz,
  p_end           timestamptz,
  p_daily_target  integer,
  p_commit_start  date DEFAULT NULL,
  p_commit_end    date DEFAULT NULL
)
RETURNS TABLE (employee_id uuid, target_days integer, committed_doctors integer, visits integer)
LANGUAGE sql
STABLE
SET search_path = public
SET jit = off
AS $$
  WITH daily AS (
    SELECT v.rep_id, (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS day, count(*) AS n
    FROM public.visits v
    JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
    WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    GROUP BY 1, 2
  ),
  td AS (
    SELECT rep_id,
           count(*) FILTER (WHERE n >= p_daily_target)::int AS days,
           sum(n)::int AS visits
    FROM daily GROUP BY 1
  ),
  cm AS (
    SELECT d.assigned_rep_id AS rep_id, count(*)::int AS n
    FROM public.doctors d
    WHERE p_commit_start IS NOT NULL AND d.tenant_id = p_tenant_id AND d.status = 'active'
      AND d.converted_date BETWEEN p_commit_start AND p_commit_end AND d.assigned_rep_id IS NOT NULL
    GROUP BY 1
  )
  SELECT coalesce(td.rep_id, cm.rep_id), coalesce(td.days, 0), coalesce(cm.n, 0), coalesce(td.visits, 0)
  FROM td FULL JOIN cm ON cm.rep_id = td.rep_id
$$;

REVOKE ALL ON FUNCTION public.app_person_points(uuid, timestamptz, timestamptz, integer, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_person_points(uuid, timestamptz, timestamptz, integer, date, date) TO authenticated, service_role;
