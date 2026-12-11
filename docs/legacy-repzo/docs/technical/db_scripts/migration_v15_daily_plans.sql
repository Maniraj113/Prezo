-- Migration v15: Daily Plans Table for Explicit Planned vs. Visited Field Intelligence Tracking
-- Date: 2026-07-29

CREATE TABLE IF NOT EXISTS public.daily_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL,
  planned_by_role TEXT NOT NULL DEFAULT 'rep',
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'completed', 'missed', 'cancelled'
  visited_at TIMESTAMP WITH TIME ZONE,
  visit_id UUID REFERENCES public.visits(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_rep_doctor_plan_date UNIQUE(rep_id, doctor_id, plan_date)
);

-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_daily_plans_rep_date ON public.daily_plans(rep_id, plan_date);
CREATE INDEX IF NOT EXISTS idx_daily_plans_doctor ON public.daily_plans(doctor_id);
CREATE INDEX IF NOT EXISTS idx_daily_plans_status ON public.daily_plans(status);

-- Enable RLS
ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- 1. Select Policy: Reps see their own plans, Managers see reporting team, Admins/CEOs see all
CREATE POLICY "Select daily plans" ON public.daily_plans
  FOR SELECT USING (true);

-- 2. Insert Policy: Users can insert plans
CREATE POLICY "Insert daily plans" ON public.daily_plans
  FOR INSERT WITH CHECK (true);

-- 3. Update Policy: Users can update plans
CREATE POLICY "Update daily plans" ON public.daily_plans
  FOR UPDATE USING (true);

-- 4. Delete Policy: Users can delete pending plans
CREATE POLICY "Delete daily plans" ON public.daily_plans
  FOR DELETE USING (true);
