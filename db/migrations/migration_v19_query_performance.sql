-- =============================================================================
-- Migration v19: Tenant-Leading Composite Indexes (Query Performance)
-- Requires:  migration_v18_enterprise_hardening.sql (tenant_id on all tables)
-- Purpose:   Every application query filters on tenant_id FIRST, then on a
--            scope column (rep / doctor / division / status) and a date range.
--            The v16/v18 indexes start with rep_id / doctor_id / division, so
--            the planner cannot use them for the tenant-scoped date-range reads
--            issued by the CEO dashboard, Command Center, reports, planner and
--            follow-ups. These composite indexes match those query shapes.
--
-- Safe & idempotent: additive only (CREATE INDEX IF NOT EXISTS + ANALYZE).
-- Nothing is dropped, rewritten or deleted.
--
-- Locking: plain CREATE INDEX blocks writes on the table while it builds
-- (seconds at current volumes). For large production tables, run each
-- statement on its own as CREATE INDEX CONCURRENTLY IF NOT EXISTS ... outside
-- a transaction block instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. VISITS
-- -----------------------------------------------------------------------------
-- CEO dashboard / reports: all visits in a date range for one tenant
CREATE INDEX IF NOT EXISTS idx_visits_tenant_visit_date
  ON public.visits (tenant_id, visit_date DESC);

-- Command Center / planner / drilldowns: a rep's (or team's) visits in a range
CREATE INDEX IF NOT EXISTS idx_visits_tenant_rep_visit_date
  ON public.visits (tenant_id, rep_id, visit_date DESC);

-- Doctor 360 / doctors roster: a doctor's recent visits
CREATE INDEX IF NOT EXISTS idx_visits_tenant_doctor_visit_date
  ON public.visits (tenant_id, doctor_id, visit_date DESC);

-- Admin analytics: activity by insertion time
CREATE INDEX IF NOT EXISTS idx_visits_tenant_created_at
  ON public.visits (tenant_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. SALES LOGS
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sales_logs_tenant_log_date
  ON public.sales_logs (tenant_id, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_sales_logs_tenant_rep_log_date
  ON public.sales_logs (tenant_id, rep_id, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_sales_logs_tenant_doctor_log_date
  ON public.sales_logs (tenant_id, doctor_id, log_date DESC);

-- -----------------------------------------------------------------------------
-- 3. DOCTORS
-- -----------------------------------------------------------------------------
-- Division-scoped active rosters (managers, CEO division filter)
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_status_division
  ON public.doctors (tenant_id, status, division);

-- Rep / team rosters (assigned_rep_id IN (...))
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_status_rep
  ON public.doctors (tenant_id, status, assigned_rep_id);

-- Alphabetical paginated roster (ORDER BY name with range())
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_status_name
  ON public.doctors (tenant_id, status, name);

-- Committed-doctor counts in a date range
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_converted_date
  ON public.doctors (tenant_id, converted_date)
  WHERE converted_date IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. DAILY PLANS
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_daily_plans_tenant_plan_date
  ON public.daily_plans (tenant_id, plan_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_plans_tenant_rep_plan_date
  ON public.daily_plans (tenant_id, rep_id, plan_date DESC);

-- updateVisitAction looks up the plan linked to a visit (no index existed)
CREATE INDEX IF NOT EXISTS idx_daily_plans_visit_id
  ON public.daily_plans (visit_id)
  WHERE visit_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. SECONDARY SALES
-- -----------------------------------------------------------------------------
-- Month dashboards and the CEO rolling-12-month trend (month_year range)
CREATE INDEX IF NOT EXISTS idx_secondary_sales_tenant_month_division
  ON public.secondary_sales (tenant_id, month_year, division);

-- -----------------------------------------------------------------------------
-- 6. EMPLOYEES (read on every request by session resolution)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_employees_auth_user_id
  ON public.employees (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employees_tenant_status
  ON public.employees (tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_employees_manager_id
  ON public.employees (manager_id)
  WHERE manager_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Refresh planner statistics so the new indexes are used immediately
-- -----------------------------------------------------------------------------
ANALYZE public.visits;
ANALYZE public.sales_logs;
ANALYZE public.doctors;
ANALYZE public.daily_plans;
ANALYZE public.secondary_sales;
ANALYZE public.employees;

-- -----------------------------------------------------------------------------
-- VERIFICATION (read-only): list the indexes created by this migration
-- -----------------------------------------------------------------------------
SELECT tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'idx_visits_tenant_visit_date', 'idx_visits_tenant_rep_visit_date',
    'idx_visits_tenant_doctor_visit_date', 'idx_visits_tenant_created_at',
    'idx_sales_logs_tenant_log_date', 'idx_sales_logs_tenant_rep_log_date',
    'idx_sales_logs_tenant_doctor_log_date', 'idx_doctors_tenant_status_division',
    'idx_doctors_tenant_status_rep', 'idx_doctors_tenant_status_name',
    'idx_doctors_tenant_converted_date', 'idx_daily_plans_tenant_plan_date',
    'idx_daily_plans_tenant_rep_plan_date', 'idx_daily_plans_visit_id',
    'idx_secondary_sales_tenant_month_division', 'idx_employees_auth_user_id',
    'idx_employees_tenant_status', 'idx_employees_manager_id'
  )
ORDER BY tablename, indexname;
