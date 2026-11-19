-- =============================================================================
-- Migration v24: Fill missing tenant_id on visits, daily plans and sales logs
--                + safety net so it cannot happen again
-- Requires:  migration v18 (tenant_id columns)
--
-- Why: the production code (main branch) inserts visits, daily_plans and
-- sales_logs WITHOUT tenant_id. Every report filters by tenant_id, so those
-- rows are invisible: wrong last-visit dates, wrong overdue counts, missing
-- visits in Overview and reports. On the dev database (3 Nov 2026):
--   visits 208 rows (since 6 Oct), daily_plans 113, sales_logs 16.
--
-- What it does:
--   1. Sets tenant_id from the row's doctor, ONLY where tenant_id IS NULL.
--      No other column or row is changed. Nothing is deleted.
--   2. Adds a BEFORE INSERT trigger on the three tables: when tenant_id is
--      missing, it is taken from the doctor. Old app versions keep working.
-- Safe to re-run. Run in: Supabase SQL Editor (dev first, then production).
-- =============================================================================

-- Before: how many rows are missing tenant_id
SELECT 'visits' AS table_name, count(*) AS missing_tenant FROM public.visits WHERE tenant_id IS NULL
UNION ALL SELECT 'daily_plans', count(*) FROM public.daily_plans WHERE tenant_id IS NULL
UNION ALL SELECT 'sales_logs', count(*) FROM public.sales_logs WHERE tenant_id IS NULL;

-- 1. Backfill from the doctor
UPDATE public.visits v      SET tenant_id = d.tenant_id FROM public.doctors d WHERE v.doctor_id = d.id AND v.tenant_id IS NULL AND d.tenant_id IS NOT NULL;
UPDATE public.daily_plans p SET tenant_id = d.tenant_id FROM public.doctors d WHERE p.doctor_id = d.id AND p.tenant_id IS NULL AND d.tenant_id IS NOT NULL;
UPDATE public.sales_logs s  SET tenant_id = d.tenant_id FROM public.doctors d WHERE s.doctor_id = d.id AND s.tenant_id IS NULL AND d.tenant_id IS NOT NULL;

-- 2. Safety net for inserts that omit tenant_id
CREATE OR REPLACE FUNCTION public.fill_tenant_from_doctor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.tenant_id IS NULL AND NEW.doctor_id IS NOT NULL THEN
    SELECT d.tenant_id INTO NEW.tenant_id FROM public.doctors d WHERE d.id = NEW.doctor_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_visits_fill_tenant      ON public.visits;
DROP TRIGGER IF EXISTS trg_daily_plans_fill_tenant ON public.daily_plans;
DROP TRIGGER IF EXISTS trg_sales_logs_fill_tenant  ON public.sales_logs;

CREATE TRIGGER trg_visits_fill_tenant      BEFORE INSERT ON public.visits      FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();
CREATE TRIGGER trg_daily_plans_fill_tenant BEFORE INSERT ON public.daily_plans FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();
CREATE TRIGGER trg_sales_logs_fill_tenant  BEFORE INSERT ON public.sales_logs  FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_from_doctor();

-- After: all three should be 0
SELECT 'visits' AS table_name, count(*) AS missing_tenant FROM public.visits WHERE tenant_id IS NULL
UNION ALL SELECT 'daily_plans', count(*) FROM public.daily_plans WHERE tenant_id IS NULL
UNION ALL SELECT 'sales_logs', count(*) FROM public.sales_logs WHERE tenant_id IS NULL;
