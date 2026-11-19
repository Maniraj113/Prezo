-- ============================================================================
-- Migration v17: Doctor Commitment Audit Log Table
-- Purpose: Replace behavior_notes audit tags with a dedicated, clean table
--          that stores the full history of commitment state changes per doctor.
-- Run this in Supabase SQL Editor (production) and local dev environment.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.doctor_commitment_logs (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id           UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  changed_by          UUID NOT NULL REFERENCES public.employees(id),
  old_tier            TEXT CHECK (old_tier IN ('committed', 'partially_committed', 'uncommitted')),
  new_tier            TEXT NOT NULL CHECK (new_tier IN ('committed', 'partially_committed', 'uncommitted')),
  old_converted_date  DATE,
  new_converted_date  DATE,
  reason              TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Fast per-doctor history lookup (most-recent first)
CREATE INDEX IF NOT EXISTS idx_commitment_logs_doctor
  ON public.doctor_commitment_logs (doctor_id, created_at DESC);

-- Fast per-employee audit trail
CREATE INDEX IF NOT EXISTS idx_commitment_logs_changed_by
  ON public.doctor_commitment_logs (changed_by, created_at DESC);

-- ── Row-Level Security ────────────────────────────────────────────────────────
ALTER TABLE public.doctor_commitment_logs ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read commitment history (needed for Doctor 360 view)
CREATE POLICY "Authenticated users can read commitment logs"
  ON public.doctor_commitment_logs
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Reps and managers can insert their own audit entries
CREATE POLICY "Authenticated users can insert commitment logs"
  ON public.doctor_commitment_logs
  FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- ── Documentation ─────────────────────────────────────────────────────────────
COMMENT ON TABLE public.doctor_commitment_logs IS
  'Audit log for doctor commitment state changes. Replaced behavior_notes audit tags from v1.32.x.';
COMMENT ON COLUMN public.doctor_commitment_logs.old_tier IS
  'The commitment tier before the change (committed | partially_committed | uncommitted).';
COMMENT ON COLUMN public.doctor_commitment_logs.new_tier IS
  'The commitment tier after the change.';
COMMENT ON COLUMN public.doctor_commitment_logs.changed_by IS
  'Employee ID of the user who made the change.';
COMMENT ON COLUMN public.doctor_commitment_logs.reason IS
  'Optional free-text reason or context note entered by the user.';
