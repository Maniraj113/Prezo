-- migration_v14_multi_tenant.sql
-- PURPOSE: Convert MeuAmor from single-tenant to multi-tenant architecture.
-- SAFE TO RUN: Step 4 backfills all existing data for Meu Amor before making NOT NULL.
-- RUN IN: Supabase SQL Editor (production) and in docs/technical/db_scripts/ for history.

-- =============================================================================
-- STEP 1: Create the tenants table (master registry of all customers)
-- =============================================================================
CREATE TABLE IF NOT EXISTS tenants (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT        UNIQUE NOT NULL,           -- 'meu-amor', 'pharma-co-b'
  name          TEXT        NOT NULL,                   -- 'Meu Amor Pharmaceuticals'
  logo_url      TEXT,                                   -- Supabase Storage URL
  primary_color TEXT        NOT NULL DEFAULT '#6366f1', -- Brand color (hex)
  plan          TEXT        NOT NULL DEFAULT 'starter', -- 'starter', 'growth', 'enterprise'
  is_active     BOOLEAN     NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS for tenants: only TetraEdge super-admin can manage
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "super_admin_only" ON tenants
  USING (false) -- Disable public access. Managed via SERVICE_ROLE_KEY only.
  WITH CHECK (false);

-- =============================================================================
-- STEP 2: Register the existing Meu Amor customer
-- =============================================================================
INSERT INTO tenants (slug, name, primary_color, plan)
VALUES ('meu-amor', 'Meu Amor Pharmaceuticals', '#6366f1', 'growth')
ON CONFLICT (slug) DO NOTHING;

-- =============================================================================
-- STEP 3: Add tenant_id column to all tables (nullable first for safety)
-- =============================================================================
ALTER TABLE employees     ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE doctors       ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE products      ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE visits        ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE sales_logs    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;

-- =============================================================================
-- STEP 4: Backfill all existing rows with Meu Amor's tenant_id
-- (CRITICAL: Must run before making NOT NULL in Step 5)
-- =============================================================================
DO $$
DECLARE
  meu_amor_tenant_id UUID;
BEGIN
  SELECT id INTO meu_amor_tenant_id FROM tenants WHERE slug = 'meu-amor';

  UPDATE employees     SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  UPDATE doctors       SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  UPDATE products      SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  UPDATE visits        SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  UPDATE sales_logs    SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  UPDATE announcements SET tenant_id = meu_amor_tenant_id WHERE tenant_id IS NULL;
  
  RAISE NOTICE 'Backfill complete for tenant: %', meu_amor_tenant_id;
END $$;

-- =============================================================================
-- STEP 5: Make tenant_id NOT NULL (now safe after backfill)
-- =============================================================================
ALTER TABLE employees     ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE doctors       ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE products      ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE visits        ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE sales_logs    ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE announcements ALTER COLUMN tenant_id SET NOT NULL;

-- =============================================================================
-- STEP 6: Add performance indexes on tenant_id (all FK columns need indexes)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_employees_tenant_id     ON employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_id       ON doctors(tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_id      ON products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_id        ON visits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sales_logs_tenant_id    ON sales_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_announcements_tenant_id ON announcements(tenant_id);

-- Compound indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_doctors_tenant_status   ON doctors(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_rep       ON visits(tenant_id, rep_id);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_doctor    ON visits(tenant_id, doctor_id);

-- =============================================================================
-- STEP 7: Unique constraints (replace app-level duplicate checks)
-- =============================================================================
-- Phone uniqueness within a tenant (not globally — different companies can have same doctor phone)
ALTER TABLE doctors ADD CONSTRAINT IF NOT EXISTS uq_doctor_phone_tenant
  UNIQUE (tenant_id, phone) DEFERRABLE INITIALLY DEFERRED;

-- Employee email uniqueness within a tenant
ALTER TABLE employees ADD CONSTRAINT IF NOT EXISTS uq_employee_email_tenant
  UNIQUE (tenant_id, email);

-- =============================================================================
-- STEP 8: Row Level Security Policies (tenant isolation at DB level)
-- NOTE: These policies use a helper function to get the current user's tenant_id
--       from the employees table. This requires auth.uid() to be set by Supabase.
-- =============================================================================

-- Helper function to get the authenticated user's tenant_id
CREATE OR REPLACE FUNCTION get_user_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT tenant_id
  FROM employees
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$;

-- Enable RLS on all tables
ALTER TABLE employees     ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors       ENABLE ROW LEVEL SECURITY;
ALTER TABLE products      ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits        ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

-- employees: users can read all employees in their tenant
CREATE POLICY "employees_tenant_isolation" ON employees
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- doctors: users can read/write doctors in their tenant
CREATE POLICY "doctors_tenant_isolation" ON doctors
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- products: read-only for reps, write for managers/admins (handled in app layer)
CREATE POLICY "products_tenant_isolation" ON products
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- visits: tenant isolation
CREATE POLICY "visits_tenant_isolation" ON visits
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- sales_logs: tenant isolation
CREATE POLICY "sales_logs_tenant_isolation" ON sales_logs
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- announcements: tenant isolation
CREATE POLICY "announcements_tenant_isolation" ON announcements
  FOR ALL
  USING (tenant_id = get_user_tenant_id())
  WITH CHECK (tenant_id = get_user_tenant_id());

-- =============================================================================
-- VERIFICATION: Check row counts to confirm backfill
-- =============================================================================
SELECT 
  'employees' AS table_name, COUNT(*) AS total, COUNT(tenant_id) AS with_tenant FROM employees
UNION ALL
SELECT 'doctors', COUNT(*), COUNT(tenant_id) FROM doctors
UNION ALL
SELECT 'products', COUNT(*), COUNT(tenant_id) FROM products
UNION ALL
SELECT 'visits', COUNT(*), COUNT(tenant_id) FROM visits
UNION ALL
SELECT 'announcements', COUNT(*), COUNT(tenant_id) FROM announcements;
