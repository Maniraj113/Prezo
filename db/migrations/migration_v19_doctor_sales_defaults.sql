-- ==============================================================================
-- Migration V19: Doctor Sales Defaults (S-02)
-- Description: Stores persistent default Stockist & Pharmacy mappings per Doctor.
-- Allows automatic pre-population during secondary sales entry in under 1 tap.
--
-- Author: Tetraedge Tech (Meu Amor Field Intelligence System)
-- Date: 2026-11-02
--
-- HARD RULE: This is an ADDITIVE MIGRATION. DO NOT EXECUTE ON PROD WITHOUT CONSENT.
-- ==============================================================================

-- 1. Create table doctor_sales_defaults
CREATE TABLE IF NOT EXISTS public.doctor_sales_defaults (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
    stockist_id UUID REFERENCES public.stockists(id) ON DELETE SET NULL,
    stockist_name TEXT,
    pharmacy_id UUID,
    pharmacy_name TEXT,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT uq_doctor_sales_defaults_tenant_doctor UNIQUE (tenant_id, doctor_id)
);

-- 2. Indexes for sub-50ms lookup performance
CREATE INDEX IF NOT EXISTS idx_doctor_sales_defaults_lookup 
ON public.doctor_sales_defaults (tenant_id, doctor_id);

CREATE INDEX IF NOT EXISTS idx_doctor_sales_defaults_stockist 
ON public.doctor_sales_defaults (tenant_id, stockist_id);

-- 3. Row-Level Security (RLS)
ALTER TABLE public.doctor_sales_defaults ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable read access for authenticated tenant members"
ON public.doctor_sales_defaults
FOR SELECT
TO authenticated
USING (
    tenant_id = (SELECT tenant_id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1)
);

CREATE POLICY "Enable upsert access for authenticated tenant members"
ON public.doctor_sales_defaults
FOR ALL
TO authenticated
USING (
    tenant_id = (SELECT tenant_id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1)
)
WITH CHECK (
    tenant_id = (SELECT tenant_id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1)
);

-- ==============================================================================
-- ROLLBACK SCRIPT (Run only to reverse this migration)
-- ==============================================================================
/*
DROP POLICY IF EXISTS "Enable upsert access for authenticated tenant members" ON public.doctor_sales_defaults;
DROP POLICY IF EXISTS "Enable read access for authenticated tenant members" ON public.doctor_sales_defaults;
DROP TABLE IF EXISTS public.doctor_sales_defaults;
*/

