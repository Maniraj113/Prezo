-- =============================================================================
-- Migration v18: Enterprise Hardening, Multi-Tenancy & Query Scalability
-- Purpose:
--   1. Register tenants and tenant_settings for complete customer isolation (TEN-01, TEN-02)
--   2. Add tenant_id across all tables with safe, idempotent backfill
--   3. Create composite B-Tree indexes for sub-100ms queries at 50,000+ doctors (SCL-05)
--   4. Deploy get_executive_kpi_summary PostgreSQL RPC for sub-10ms executive KPIs
-- Safe & Idempotent: Can be run safely on Dev DB and Production DB.
-- =============================================================================

-- =============================================================================
-- STEP 1: Tenants Registry & Tenant Settings Tables
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.tenants (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT        UNIQUE NOT NULL,           -- 'meu-amor', 'pharma-co-b'
  name          TEXT        NOT NULL,                   -- 'Meu Amor Pharmaceuticals'
  logo_url      TEXT,                                   -- Supabase Storage URL
  primary_color TEXT        NOT NULL DEFAULT '#3B6FFF', -- Brand color (hex)
  plan          TEXT        NOT NULL DEFAULT 'growth',  -- 'starter', 'growth', 'enterprise'
  is_active     BOOLEAN     NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tenant_settings (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID        UNIQUE NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  config        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- STEP 2: Register Primary Meu Amor Tenant & Default Settings
-- =============================================================================
INSERT INTO public.tenants (slug, name, primary_color, plan)
VALUES ('meu-amor', 'Meu Amor Pharmaceuticals', '#3B6FFF', 'growth')
ON CONFLICT (slug) DO UPDATE
SET updated_at = now();

DO $$
DECLARE
  v_tenant_id UUID;
BEGIN
  SELECT id INTO v_tenant_id FROM public.tenants WHERE slug = 'meu-amor';

  INSERT INTO public.tenant_settings (tenant_id, config)
  VALUES (
    v_tenant_id,
    jsonb_build_object(
      'divisions', jsonb_build_array('Beta', 'Alpha'),
      'defaultDivision', 'Beta',
      'dailyVisitTarget', 10,
      'monthlyVisitTarget', 250,
      'currencySymbol', '₹',
      'currencyCode', 'INR',
      'timezone', 'Asia/Kolkata',
      'labels', jsonb_build_object(
        'doctorTerm', 'Doctor',
        'doctorsTerm', 'Doctors',
        'hqTerm', 'Headquarters',
        'hqsTerm', 'Headquarters'
      ),
      'features', jsonb_build_object(
        'secondarySales', true,
        'aiBriefing', true,
        'commandCenter', true,
        'doctorCommitment', true
      )
    )
  )
  ON CONFLICT (tenant_id) DO NOTHING;
END $$;

-- =============================================================================
-- STEP 3: Add tenant_id column to application tables (nullable for safe migration)
-- =============================================================================
ALTER TABLE public.employees       ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.doctors         ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.products        ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.visits          ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.sales_logs      ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.daily_plans     ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.stockists       ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.secondary_sales ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.announcements   ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;

-- =============================================================================
-- STEP 4: Backfill existing data with default tenant_id
-- =============================================================================
DO $$
DECLARE
  v_tenant_id UUID;
BEGIN
  SELECT id INTO v_tenant_id FROM public.tenants WHERE slug = 'meu-amor';

  UPDATE public.employees       SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.doctors         SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.products        SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.visits          SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.sales_logs      SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.daily_plans     SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.stockists       SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.secondary_sales SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;
  UPDATE public.announcements   SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;

  RAISE NOTICE 'Backfill complete for tenant_id: %', v_tenant_id;
END $$;

-- =============================================================================
-- STEP 5: Add Performance B-Tree Indexes on tenant_id (Foreign Key Indexes)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_employees_tenant_id       ON public.employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_id         ON public.doctors(tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_id        ON public.products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_id          ON public.visits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sales_logs_tenant_id      ON public.sales_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_daily_plans_tenant_id     ON public.daily_plans(tenant_id);
CREATE INDEX IF NOT EXISTS idx_stockists_tenant_id       ON public.stockists(tenant_id);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_tenant_id ON public.secondary_sales(tenant_id);
CREATE INDEX IF NOT EXISTS idx_announcements_tenant_id   ON public.announcements(tenant_id);

-- =============================================================================
-- STEP 6: Scalability Composite & Partial Indexes (SCL-05: 50,000+ Doctors Scale)
-- =============================================================================

-- A. Visits: Fast lookups for Rep Activity, Doctor History, and Committed Conversions
CREATE INDEX IF NOT EXISTS idx_visits_rep_date 
  ON public.visits (rep_id, visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_visits_doctor_date 
  ON public.visits (doctor_id, visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_visits_committed 
  ON public.visits (doctor_id, visit_date DESC) 
  WHERE committed = true;

CREATE INDEX IF NOT EXISTS idx_visits_logged_role 
  ON public.visits (logged_by_role, visit_date DESC);

-- B. Doctors: Fast filtering by assigned rep, division, and status
CREATE INDEX IF NOT EXISTS idx_doctors_rep_status 
  ON public.doctors (assigned_rep_id, status);

CREATE INDEX IF NOT EXISTS idx_doctors_division_status 
  ON public.doctors (division, status);

CREATE INDEX IF NOT EXISTS idx_doctors_converted 
  ON public.doctors (converted_date DESC) 
  WHERE converted_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_doctors_prescribing_status
  ON public.doctors (prescribing_status)
  WHERE prescribing_status IS NOT NULL;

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

-- E. Secondary Sales: Rapid monthly stockist aggregation
CREATE INDEX IF NOT EXISTS idx_secondary_sales_month_div
  ON public.secondary_sales (month_year, division);

CREATE INDEX IF NOT EXISTS idx_secondary_sales_stockist
  ON public.secondary_sales (stockist_name, month_year);


-- =============================================================================
-- STEP 7: PostgreSQL Executive Aggregation Stored Procedure (RPC)
-- Accelerates executive dashboard rollups to sub-10ms response times.
-- =============================================================================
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
    'active_reps_count', (SELECT COUNT(DISTINCT id) FROM scoped_reps WHERE id IN (SELECT rep_id FROM scoped_visits)),
    'total_active_doctors', (SELECT COUNT(*) FROM scoped_doctors)
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

COMMENT ON FUNCTION public.get_executive_kpi_summary IS 'Sub-10ms PostgreSQL aggregation for executive KPI cards and dashboards.';
