-- =============================================================================
-- Migration v28: index and function cleanup
-- =============================================================================
-- Why: a full review (Nov 2026) found 16 duplicate indexes, 7 missing indexes
-- (foreign keys + the planner's unique rule) and 4 database functions that no
-- code calls.
--
-- What:
--   1. Drop 16 indexes that are fully covered by a wider index with the same
--      leading columns (every insert paid for both).
--   2. Add the daily_plans unique rule (rep, doctor, day) that production has
--      and dev lost, plus indexes on 6 unindexed foreign keys.
--   3. Drop 4 functions no code calls. get_executive_kpi_summary was also a
--      SECURITY DEFINER function callable without login.
--
-- Kept on purpose:
--   rpt_doctor_month_series  used by scripts/verify/reports_eq.cjs as an
--                            independent cross-check
--   doctor_commitment_logs   written by the commitment actions (audit trail)
--   Old non-tenant indexes (e.g. idx_visits_doctor_date) are still heavily
--   used by queries that do not filter by tenant_id; drop them only once every
--   query does.
--
-- No data is changed or deleted. Safe to run more than once.
-- =============================================================================

-- 1. Duplicate indexes (covered by the index named in the comment)
DROP INDEX IF EXISTS public.idx_visits_doctor_id;            -- idx_visits_doctor_date (doctor_id, visit_date)
DROP INDEX IF EXISTS public.idx_visits_rep_id;               -- idx_visits_rep_date (rep_id, visit_date)
DROP INDEX IF EXISTS public.idx_visits_tenant_id;            -- idx_visits_tenant_* (tenant_id, ...)
DROP INDEX IF EXISTS public.idx_visits_tenant_visit_date;    -- idx_visits_tenant_visit_date_doctor (tenant_id, visit_date, ...)

DROP INDEX IF EXISTS public.idx_doctors_tenant_id;           -- idx_doctors_tenant_* (tenant_id, ...)
DROP INDEX IF EXISTS public.idx_doctors_assigned_rep;        -- idx_doctors_rep_status (assigned_rep_id, status)
DROP INDEX IF EXISTS public.idx_doctors_division;            -- idx_doctors_division_status (division, status)
DROP INDEX IF EXISTS public.idx_doctors_status;              -- 2 values only; idx_doctors_tenant_status_* lead with tenant + status
DROP INDEX IF EXISTS public.idx_doctors_prescribing_status;  -- 3 values only, 4 scans

DROP INDEX IF EXISTS public.idx_sales_logs_doctor_id;        -- idx_sales_doctor_date (doctor_id, log_date)
DROP INDEX IF EXISTS public.idx_sales_logs_rep_id;           -- idx_sales_rep_date (rep_id, log_date)
DROP INDEX IF EXISTS public.idx_sales_logs_tenant_id;        -- idx_sales_logs_tenant_* (tenant_id, ...)

DROP INDEX IF EXISTS public.idx_sec_sales_stockist;          -- idx_secondary_sales_stockist (stockist_name, month_year)
DROP INDEX IF EXISTS public.idx_secondary_sales_tenant_id;   -- idx_secondary_sales_tenant_month_division (tenant_id, ...)

DROP INDEX IF EXISTS public.idx_daily_plans_tenant_id;       -- idx_daily_plans_tenant_* (tenant_id, ...)
DROP INDEX IF EXISTS public.idx_employees_tenant_id;         -- idx_employees_tenant_status (tenant_id, status)

-- 2a. Planner unique rule: one plan per rep, doctor and day (production has it;
--     main's planner save uses ON CONFLICT on these columns)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.daily_plans'::regclass
                   AND conname = 'unique_rep_doctor_plan_date') THEN
    ALTER TABLE public.daily_plans
      ADD CONSTRAINT unique_rep_doctor_plan_date UNIQUE (rep_id, doctor_id, plan_date);
  END IF;
END $$;

-- 2b. Unindexed foreign keys
CREATE INDEX IF NOT EXISTS idx_daily_plans_doctor_id          ON public.daily_plans (doctor_id);
CREATE INDEX IF NOT EXISTS idx_sales_logs_product_id          ON public.sales_logs (product_id);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_stockist_id    ON public.secondary_sales (stockist_id);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_product_id     ON public.secondary_sales (product_id);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_entered_by     ON public.secondary_sales (entered_by);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by       ON public.announcements (created_by);

-- 3. Functions no code calls
DROP FUNCTION IF EXISTS public.get_executive_kpi_summary(text, date, date);
DROP FUNCTION IF EXISTS public.rpt_visit_rollup(uuid, timestamptz, timestamptz, uuid[]);
DROP FUNCTION IF EXISTS public.rpt_sales_rollup(uuid, date, date, uuid[]);
DROP FUNCTION IF EXISTS public.rpt_latest_visits(uuid, uuid[]);
