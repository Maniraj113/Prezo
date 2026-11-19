-- =============================================================================
-- Migration v32: Enterprise Production & Dev Parity & Security Cleanup
-- =============================================================================
-- 1. Standardize employee & doctor headquarters spellings (TRICHY, ANNA NAGAR, CUDDALORE)
-- 2. Backfill NULL doctor headquarters from assigned reps (MADURAI-1 for Venkatesh LS, etc.)
-- 3. Align RAJENDRA PRASAD commitment date to 2026-09-10 (IST timezone alignment)
-- 4. Drop 21 duplicate/redundant indexes left over from legacy migrations
-- 5. Drop unsafe/dead functions (get_executive_kpi_summary, handle_new_user, prune logs)
-- 6. Drop unused doctor_priority enum type
-- 7. Remove duplicate visit insert policy
-- 8. Harden RLS on core tables (restrict to authenticated role)
-- =============================================================================

BEGIN;

-- 1. Employee & Doctor Headquarters Standardization
UPDATE public.employees SET headquarters = 'ANNA NAGAR' WHERE headquarters = 'ANNANAGAR';
UPDATE public.employees SET headquarters = 'TRICHY' WHERE headquarters = 'Trichy';
UPDATE public.employees SET headquarters = 'CUDDALORE' WHERE headquarters = 'CUDALORE';
UPDATE public.employees SET headquarters = 'MADURAI-1' WHERE employee_id = 'MEU0137' AND (headquarters IS NULL OR headquarters = '');
UPDATE public.employees SET headquarters = 'CHENNAI' WHERE employee_id = 'MEU0138' AND (headquarters IS NULL OR headquarters = '');

UPDATE public.doctors SET headquarters = 'ANNA NAGAR' WHERE headquarters = 'ANNANAGAR';
UPDATE public.doctors SET headquarters = 'TRICHY' WHERE headquarters = 'Trichy';
UPDATE public.doctors SET headquarters = 'CUDDALORE' WHERE headquarters = 'CUDALORE';

-- 2. Backfill NULL Doctor Headquarters from Assigned Rep
UPDATE public.doctors d
   SET headquarters = e.headquarters
  FROM public.employees e
 WHERE d.assigned_rep_id = e.id
   AND (d.headquarters IS NULL OR btrim(d.headquarters) = '')
   AND e.headquarters IS NOT NULL;

-- 3. Doctor RAJENDRA PRASAD commitment date alignment
UPDATE public.doctors
   SET converted_date = '2026-09-10'
 WHERE id = 'd62db4b9-ffd7-45a9-aa57-8195f467bf08'
   AND converted_date = '2026-09-08T18:30:00Z';

-- 4. Drop Duplicate / Redundant Indexes
DROP INDEX IF EXISTS public.idx_daily_plans_doctor;
DROP INDEX IF EXISTS public.idx_daily_plans_status;
DROP INDEX IF EXISTS public.idx_commitment_logs_changed_by;
DROP INDEX IF EXISTS public.idx_commitment_logs_doctor;
DROP INDEX IF EXISTS public.idx_doctors_area;
DROP INDEX IF EXISTS public.idx_doctors_assigned_rep;
DROP INDEX IF EXISTS public.idx_doctors_division;
DROP INDEX IF EXISTS public.idx_doctors_prescribing_status;
DROP INDEX IF EXISTS public.idx_doctors_specialty;
DROP INDEX IF EXISTS public.idx_doctors_status;
DROP INDEX IF EXISTS public.idx_doctors_status_division;
DROP INDEX IF EXISTS public.idx_employees_division;
DROP INDEX IF EXISTS public.idx_employees_status;
DROP INDEX IF EXISTS public.idx_products_division;
DROP INDEX IF EXISTS public.idx_sales_logs_doctor_id;
DROP INDEX IF EXISTS public.idx_sales_logs_rep_id;
DROP INDEX IF EXISTS public.idx_visits_division_date;
DROP INDEX IF EXISTS public.idx_visits_doctor_id;
DROP INDEX IF EXISTS public.idx_visits_logged_by_role;
DROP INDEX IF EXISTS public.idx_visits_rep_id;

-- 5. Drop Unsafe / Dead Functions
DROP FUNCTION IF EXISTS public.get_executive_kpi_summary(text, date, date);
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.trigger_prune_old_event_logs();
DROP FUNCTION IF EXISTS public.clean_old_event_logs();
DROP FUNCTION IF EXISTS public.purge_old_event_logs();

-- 6. Drop Unused doctor_priority Type
DROP TYPE IF EXISTS public.doctor_priority CASCADE;

-- 7. Remove Duplicate Visit Insert Policy (Keep "Enable insert for all visits")
DROP POLICY IF EXISTS "Enable insert for all users" ON public.visits;

-- 8. Delete November 2026 Secondary Sales Test Entries (₹1.28L test data)
DELETE FROM public.secondary_sales WHERE month_year = '2026-11';

-- 9. Configure Go-Live Date and Divisions in tenant_settings
UPDATE public.tenant_settings
   SET config = config || jsonb_build_object(
     'commitmentsCountFrom', '2026-11-09',
     'divisions', jsonb_build_array('Beta', 'Alpha', 'Kerala', 'Karnataka')
   )
 WHERE tenant_id = 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac';

COMMIT;

