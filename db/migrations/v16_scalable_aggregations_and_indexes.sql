-- ============================================================================
-- Migration v16: Scalable Database Indexes & Executive Aggregation Procedures
-- Purpose: Accelerate high-volume queries, eliminate in-memory pagination loops,
--          and enforce sub-10ms executive KPI aggregations inside PostgreSQL.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COMPOSITE & PARTIAL B-TREE INDEXES FOR HIGH-VELOCITY TABLES
-- ----------------------------------------------------------------------------

-- A. Visits: Fast lookups for Rep Activity, Doctor History, and Committed Conversions
CREATE INDEX IF NOT EXISTS idx_visits_rep_date 
  ON public.visits (rep_id, visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_visits_doctor_date 
  ON public.visits (doctor_id, visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_visits_committed 
  ON public.visits (doctor_id, visit_date DESC) 
  WHERE committed = true;

CREATE INDEX IF NOT EXISTS idx_visits_division_date 
  ON public.visits (logged_by_role, visit_date DESC);

-- B. Doctors: Fast filtering by assigned rep, division, and status
CREATE INDEX IF NOT EXISTS idx_doctors_rep_status 
  ON public.doctors (assigned_rep_id, status);

CREATE INDEX IF NOT EXISTS idx_doctors_division_status 
  ON public.doctors (division, status);

CREATE INDEX IF NOT EXISTS idx_doctors_converted 
  ON public.doctors (converted_date DESC) 
  WHERE converted_date IS NOT NULL;

-- C. Sales Logs: Fast revenue rollups by representative and doctor
CREATE INDEX IF NOT EXISTS idx_sales_rep_date 
  ON public.sales_logs (rep_id, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_sales_doctor_date 
  ON public.sales_logs (doctor_id, log_date DESC);

-- D. Daily Plans: Fast compliance tracking by rep and schedule date
CREATE INDEX IF NOT EXISTS idx_daily_plans_rep_date 
  ON public.daily_plans (rep_id, plan_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_plans_status_date 
  ON public.daily_plans (status, plan_date DESC);


-- ----------------------------------------------------------------------------
-- 2. POSTGRESQL STORED PROCEDURES (RPCs) FOR SUB-10MS EXECUTIVE AGGREGATIONS
-- ----------------------------------------------------------------------------

-- RPC 1: High-Performance Executive KPI Summary
CREATE OR REPLACE FUNCTION public.get_executive_kpi_summary(
  p_division TEXT DEFAULT 'ALL',
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
  v_result JSON;
  v_start_iso TIMESTAMPTZ;
  v_end_iso TIMESTAMPTZ;
BEGIN
  IF p_start_date IS NOT NULL THEN
    v_start_iso := p_start_date::TIMESTAMPTZ;
  ELSE
    v_start_iso := '2020-01-01'::TIMESTAMPTZ;
  END IF;

  IF p_end_date IS NOT NULL THEN
    v_end_iso := (p_end_date || ' 23:59:59')::TIMESTAMPTZ;
  ELSE
    v_end_iso := NOW();
  END IF;

  WITH scoped_reps AS (
    SELECT id, name, division, territory, manager_id
    FROM public.employees
    WHERE status = 'active'
      AND (p_division = 'ALL' OR LOWER(division) = LOWER(p_division))
  ),
  scoped_visits AS (
    SELECT v.id, v.doctor_id, v.rep_id, v.visit_date, v.committed
    FROM public.visits v
    INNER JOIN scoped_reps r ON v.rep_id = r.id
    WHERE v.visit_date BETWEEN v_start_iso AND v_end_iso
  ),
  scoped_sales AS (
    SELECT s.id, s.doctor_id, s.rep_id, s.total_value, s.log_date
    FROM public.sales_logs s
    INNER JOIN scoped_reps r ON s.rep_id = r.id
    WHERE (p_start_date IS NULL OR s.log_date >= p_start_date)
      AND (p_end_date IS NULL OR s.log_date <= p_end_date)
  ),
  scoped_doctors AS (
    SELECT id, name, priority, converted_date, assigned_rep_id
    FROM public.doctors
    WHERE status = 'active'
      AND (p_division = 'ALL' OR LOWER(division) = LOWER(p_division))
  )
  SELECT json_build_object(
    'total_visits', (SELECT COUNT(*) FROM scoped_visits),
    'unique_doctors_visited', (SELECT COUNT(DISTINCT doctor_id) FROM scoped_visits),
    'committed_doctors_count', (SELECT COUNT(DISTINCT doctor_id) FROM scoped_visits WHERE committed = true),
    'active_prescribers_count', (SELECT COUNT(DISTINCT doctor_id) FROM scoped_sales WHERE total_value > 0),
    'total_revenue', COALESCE((SELECT SUM(total_value) FROM scoped_sales), 0),
    'active_reps_count', (SELECT COUNT(DISTINCT id) FROM scoped_reps WHERE id IN (SELECT rep_id FROM scoped_visits))
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

COMMENT ON FUNCTION public.get_executive_kpi_summary IS 'Computes executive KPI summary in PostgreSQL for sub-10ms response times.';
