-- migration_v40_work_details_report.sql
-- Work details report (Executive Reports): visits per person per day for a month.
-- Same counting rule as rpt_visits_by_day (visits of active doctors, IST day), but split by person.
-- Dev: applied 17 Nov 2026. PRODUCTION: needs explicit written approval. Run after migration_v39_work_activities.sql.

CREATE OR REPLACE FUNCTION public.rpt_visits_by_person_day(
  p_tenant_id uuid, p_start timestamptz, p_end timestamptz, p_person_ids uuid[] DEFAULT NULL
) RETURNS TABLE(person_id uuid, visit_day date, visits integer)
LANGUAGE sql STABLE
SET search_path TO 'public'
AS $$
  SELECT v.rep_id, (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date, count(*)::int
  FROM public.visits v
  JOIN public.doctors dd ON dd.id = v.doctor_id AND dd.status = 'active'
  WHERE v.tenant_id = p_tenant_id AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_person_ids IS NULL OR v.rep_id = ANY (p_person_ids))
  GROUP BY 1, 2
$$;

GRANT EXECUTE ON FUNCTION public.rpt_visits_by_person_day(uuid, timestamptz, timestamptz, uuid[]) TO authenticated, service_role;
COMMENT ON FUNCTION public.rpt_visits_by_person_day IS 'Visits per person per IST day (active doctors only), for the Work details report.';
NOTIFY pgrst, 'reload schema';
