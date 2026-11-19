-- =============================================================================
-- Migration v21: tenant_id on doctor_commitment_logs
-- Requires:  migration_v17 (doctor_commitment_logs), migration_v18 (tenants)
--
-- Why: since the enterprise-hardening release the app writes tenant_id into
-- every doctor_commitment_logs insert, but no migration created the column.
-- Every insert failed ("column tenant_id does not exist") and the app logged
-- it as non-fatal, so commitment changes stopped being audited.
--
-- Safe & idempotent: adds a nullable column, backfills it from the doctor's
-- tenant, and indexes it. No rows are deleted.
-- DEPLOY ORDER: run BEFORE deploying app version 1.37.0+.
-- =============================================================================

ALTER TABLE public.doctor_commitment_logs
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;

UPDATE public.doctor_commitment_logs l
   SET tenant_id = d.tenant_id
  FROM public.doctors d
 WHERE l.doctor_id = d.id
   AND l.tenant_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_commitment_logs_tenant_doctor
  ON public.doctor_commitment_logs (tenant_id, doctor_id, created_at DESC);

-- Verification (read-only)
SELECT count(*) AS total_logs, count(tenant_id) AS with_tenant FROM public.doctor_commitment_logs;
