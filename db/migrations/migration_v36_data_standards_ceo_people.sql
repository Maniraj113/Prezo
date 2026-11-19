-- docs/03_technical_and_architecture/db_scripts/migration_v36_data_standards_ceo_people.sql
-- Migration v36: data standards + one-call CEO people table
--
--   1. app_std_person_name()      one rule for person names: CAPITALS, no dots, name first, initials last
--   2. trg_employees_standardise  every employee insert / update is stored in that format (name + headquarters)
--   3. doctors.registration_no    medical council registration number (unique per company among active doctors)
--      doctors.clinic_address     clinic / hospital address
--   4. app_ceo_people()           one row per rep / area manager / division manager: headquarters, doctors by
--                                 classification and commitment, visits, doctors met by classification
--   5. app_manager_hq_visits()    a manager's visits headquarters wise (one row per rep in the team)
--   6. app_my_coverage()          the viewer's own doctors met twice / once / not met, per classification
--   7. app_vacant_positions()     offboarded reps who still hold active doctors ("vacant"), with doctor counts
--   8. app_team_scope / app_team_roster patched so a rep who left stays in their manager's scope and
--      shows as VACANT while doctors are still assigned to them (the manager covers those doctors)
--  11. drops app_division_doctor_summary / app_rep_doctor_summary (v35): no screen calls them any more
--  10. rpt_visits_breakdown()     visits and doctors per visitor in a window (Visit Calendar: division / area manager / rep counts)
--   9. app_team_roster also counts an area manager's row over the doctors of the reps who report to them
--      (by the manager's own visits) and returns Core and Non-prescriber twice / once / not met
--
-- Additive and idempotent. No rows are deleted. The one-time data correction is in
-- data_v36_standardise_employees_and_hq.sql and needs explicit approval before it runs on production.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Person name standard
--    'G.MOHAN' -> 'MOHAN G'   'K N VIJAYARAJ' -> 'VIJAYARAJ K N'   'Prakash. M' -> 'PRAKASH M'
--    A value made only of initials ('A M') is left in place: there is no name to put first.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_std_person_name(p_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_clean  text := upper(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '\.', ' ', 'g'), '\s+', ' ', 'g')));
  v_tokens text[];
  v_lead   int := 0;
BEGIN
  IF v_clean = '' THEN RETURN v_clean; END IF;
  v_tokens := string_to_array(v_clean, ' ');
  WHILE v_lead < array_length(v_tokens, 1) AND length(v_tokens[v_lead + 1]) = 1 LOOP
    v_lead := v_lead + 1;
  END LOOP;
  -- No leading initials, or nothing but initials: keep the order
  IF v_lead = 0 OR v_lead = array_length(v_tokens, 1) THEN RETURN v_clean; END IF;
  RETURN array_to_string(v_tokens[v_lead + 1:] || v_tokens[1:v_lead], ' ');
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_std_person_name(text) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Employees are always stored in the standard format
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_employees_standardise_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.name := public.app_std_person_name(NEW.name);
  NEW.headquarters := nullif(upper(btrim(regexp_replace(coalesce(NEW.headquarters, ''), '\s+', ' ', 'g'))), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_employees_standardise ON public.employees;
CREATE TRIGGER trg_employees_standardise
  BEFORE INSERT OR UPDATE OF name, headquarters ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.trg_employees_standardise_fn();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Doctor registration number and clinic address
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS registration_no text;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS clinic_address text;

-- One active doctor per registration number in a company (spaces and case ignored)
CREATE UNIQUE INDEX IF NOT EXISTS uq_doctors_registration_no
  ON public.doctors (tenant_id, upper(regexp_replace(registration_no, '\s+', '', 'g')))
  WHERE registration_no IS NOT NULL AND btrim(registration_no) <> '' AND status = 'active';

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. CEO people table: one row per rep / area manager / division manager
--    Doctors a person is responsible for: own doctors, plus the doctors of the team below
--    (same responsibility rule as rpt_cadence_scoreboard). Visits are counted per doctor in the
--    window (same rule as app_team_roster): twice = 2 or more visits by this person, once = exactly 1.
--    focus + core + non_prescriber = doctors, and committed + partial + uncommitted = doctors.
-- ─────────────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.app_ceo_people(uuid, timestamptz, timestamptz, date, date);
CREATE OR REPLACE FUNCTION public.app_ceo_people(
  p_tenant_id    uuid,
  p_month_start  timestamptz,
  p_month_end    timestamptz,
  p_commit_start date DEFAULT NULL,
  p_commit_end   date DEFAULT NULL
)
RETURNS TABLE (
  employee_id uuid, name text, role text, division text, headquarters text, manager_id uuid, vacant boolean,
  doctors int, focus int, core int, non_prescriber int,
  committed int, partial int, uncommitted int,
  visits int, met_twice int, met_once int,
  focus_twice int, focus_once int, core_twice int, core_once int, np_twice int, np_once int,
  newly_committed int, focus_newly_committed int
)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH emp AS (
    -- Offboarded employees stay in the list so their doctors are not lost: a rep who left keeps
    -- their doctors until someone takes them over, and shows as VACANT.
    SELECT e.id, e.name, e.role::text AS role, e.division, e.headquarters, e.manager_id, (e.status = 'active') AS active
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id
  ),
  doc AS (
    SELECT d.id, d.assigned_rep_id, d.converted_date,
           CASE WHEN d.classification IN ('core', 'non_prescriber') THEN d.classification ELSE 'focus' END AS cls,
           CASE WHEN d.prescribing_status IN ('committed', 'partially_committed') THEN d.prescribing_status ELSE 'uncommitted' END AS com
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active'
  ),
  resp AS (
    SELECT doc.id AS doctor_id, r.id AS emp_id
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
    UNION
    SELECT doc.id, m1.id
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
             JOIN emp m1 ON m1.id = r.manager_id AND m1.active AND m1.role IN ('area_manager', 'division_manager')
    UNION
    SELECT doc.id, m2.id
    FROM doc JOIN emp r ON r.id = doc.assigned_rep_id
             JOIN emp m1 ON m1.id = r.manager_id
             JOIN emp m2 ON m2.id = m1.manager_id AND m2.active AND m2.role = 'division_manager'
  ),
  v AS (
    SELECT vv.doctor_id, vv.rep_id, count(*)::int AS cnt
    FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id
      AND vv.visit_date >= p_month_start AND vv.visit_date <= p_month_end
    GROUP BY vv.doctor_id, vv.rep_id
  ),
  own AS (SELECT v.rep_id, sum(v.cnt)::int AS n FROM v GROUP BY v.rep_id),
  agg AS (
    SELECT resp.emp_id,
      count(*)::int AS doctors,
      count(*) FILTER (WHERE doc.cls = 'focus')::int AS focus,
      count(*) FILTER (WHERE doc.cls = 'core')::int AS core,
      count(*) FILTER (WHERE doc.cls = 'non_prescriber')::int AS non_prescriber,
      count(*) FILTER (WHERE doc.com = 'committed')::int AS committed,
      count(*) FILTER (WHERE doc.com = 'partially_committed')::int AS partial,
      count(*) FILTER (WHERE doc.com = 'uncommitted')::int AS uncommitted,
      count(*) FILTER (WHERE coalesce(v.cnt, 0) >= 2)::int AS met_twice,
      count(*) FILTER (WHERE coalesce(v.cnt, 0) = 1)::int AS met_once,
      count(*) FILTER (WHERE doc.cls = 'focus' AND coalesce(v.cnt, 0) >= 2)::int AS focus_twice,
      count(*) FILTER (WHERE doc.cls = 'focus' AND coalesce(v.cnt, 0) = 1)::int AS focus_once,
      count(*) FILTER (WHERE doc.cls = 'core' AND coalesce(v.cnt, 0) >= 2)::int AS core_twice,
      count(*) FILTER (WHERE doc.cls = 'core' AND coalesce(v.cnt, 0) = 1)::int AS core_once,
      count(*) FILTER (WHERE doc.cls = 'non_prescriber' AND coalesce(v.cnt, 0) >= 2)::int AS np_twice,
      count(*) FILTER (WHERE doc.cls = 'non_prescriber' AND coalesce(v.cnt, 0) = 1)::int AS np_once,
      count(*) FILTER (WHERE p_commit_start IS NOT NULL AND doc.converted_date >= p_commit_start AND doc.converted_date <= p_commit_end)::int AS newly_committed,
      count(*) FILTER (WHERE doc.cls = 'focus' AND p_commit_start IS NOT NULL AND doc.converted_date >= p_commit_start AND doc.converted_date <= p_commit_end)::int AS focus_newly_committed
    FROM resp
    JOIN doc ON doc.id = resp.doctor_id
    LEFT JOIN v ON v.doctor_id = resp.doctor_id AND v.rep_id = resp.emp_id
    GROUP BY resp.emp_id
  )
  SELECT e.id, e.name, e.role, coalesce(nullif(e.division, ''), 'Unassigned'), coalesce(e.headquarters, ''), e.manager_id, NOT e.active,
         coalesce(a.doctors, 0), coalesce(a.focus, 0), coalesce(a.core, 0), coalesce(a.non_prescriber, 0),
         coalesce(a.committed, 0), coalesce(a.partial, 0), coalesce(a.uncommitted, 0),
         coalesce(o.n, 0), coalesce(a.met_twice, 0), coalesce(a.met_once, 0),
         coalesce(a.focus_twice, 0), coalesce(a.focus_once, 0), coalesce(a.core_twice, 0), coalesce(a.core_once, 0),
         coalesce(a.np_twice, 0), coalesce(a.np_once, 0),
         coalesce(a.newly_committed, 0), coalesce(a.focus_newly_committed, 0)
  FROM emp e
  LEFT JOIN agg a ON a.emp_id = e.id
  LEFT JOIN own o ON o.rep_id = e.id
  WHERE e.role IN ('rep', 'area_manager', 'division_manager')
    AND (e.active OR (e.role = 'rep' AND coalesce(a.doctors, 0) > 0))
  ORDER BY e.division, e.name, e.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_ceo_people(uuid, timestamptz, timestamptz, date, date) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. A manager's visits, headquarters wise
--    One row per person in the manager's team who owns doctors. Headquarters = that person's
--    headquarters. met = doctors of that person the manager visited in the window,
--    days_worked = IST dates with at least one such visit.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_manager_hq_visits(
  p_tenant_id   uuid,
  p_manager_id  uuid,
  p_month_start timestamptz,
  p_month_end   timestamptz
)
RETURNS TABLE (
  rep_id uuid, rep_name text, headquarters text,
  doctors int, met int, visits int, days_worked int, last_visit date
)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH emp AS (
    SELECT e.id, e.name, e.headquarters, e.manager_id
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
  ),
  team AS (
    SELECT e.id, e.name, e.headquarters FROM emp e WHERE e.manager_id = p_manager_id AND e.id <> p_manager_id
    UNION
    SELECT e2.id, e2.name, e2.headquarters
    FROM emp e1 JOIN emp e2 ON e2.manager_id = e1.id AND e2.id <> e1.id
    WHERE e1.manager_id = p_manager_id AND e1.id <> p_manager_id
  ),
  doc AS (
    SELECT d.id, d.assigned_rep_id
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND d.assigned_rep_id IN (SELECT id FROM team)
  ),
  mv AS (
    SELECT doc.assigned_rep_id AS rep_id, vv.doctor_id, (vv.visit_date AT TIME ZONE 'Asia/Kolkata')::date AS vday
    FROM public.visits vv
    JOIN doc ON doc.id = vv.doctor_id
    WHERE vv.tenant_id = p_tenant_id AND vv.rep_id = p_manager_id
      AND vv.visit_date >= p_month_start AND vv.visit_date <= p_month_end
  ),
  dcount AS (SELECT doc.assigned_rep_id AS rep_id, count(*)::int AS doctors FROM doc GROUP BY 1),
  vcount AS (
    SELECT mv.rep_id, count(DISTINCT mv.doctor_id)::int AS met, count(*)::int AS visits,
           count(DISTINCT mv.vday)::int AS days_worked, max(mv.vday) AS last_visit
    FROM mv GROUP BY mv.rep_id
  )
  SELECT t.id, t.name, coalesce(t.headquarters, ''), dc.doctors,
         coalesce(vc.met, 0), coalesce(vc.visits, 0), coalesce(vc.days_worked, 0), vc.last_visit
  FROM team t
  JOIN dcount dc ON dc.rep_id = t.id
  LEFT JOIN vcount vc ON vc.rep_id = t.id
  ORDER BY coalesce(t.headquarters, ''), t.name, t.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_manager_hq_visits(uuid, uuid, timestamptz, timestamptz) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. The viewer's own coverage: doctors met twice / once / not met by THE VIEWER, per classification.
--    Scope: rep → own doctors; area manager → doctors of the reps who report to them;
--    division manager → their reps and the reps of their area managers. Reps who left are included
--    (their doctors are vacant and the manager covers them).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_my_coverage(
  p_tenant_id   uuid,
  p_viewer_id   uuid,
  p_role        text,
  p_month_start timestamptz,
  p_month_end   timestamptz
)
RETURNS TABLE (cls text, doctors int, twice int, once int, never int, visits int)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH owners AS (
    SELECT p_viewer_id AS id
    UNION
    SELECT e.id FROM public.employees e
    WHERE p_role IN ('area_manager', 'division_manager') AND e.tenant_id = p_tenant_id AND e.manager_id = p_viewer_id AND e.id <> p_viewer_id
    UNION
    SELECT e2.id FROM public.employees e1 JOIN public.employees e2 ON e2.manager_id = e1.id AND e2.id <> e1.id
    WHERE p_role = 'division_manager' AND e1.tenant_id = p_tenant_id AND e1.manager_id = p_viewer_id AND e1.id <> p_viewer_id
  ),
  doc AS (
    SELECT d.id, CASE WHEN d.classification IN ('core', 'non_prescriber') THEN d.classification ELSE 'focus' END AS cls
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND d.assigned_rep_id IN (SELECT id FROM owners)
  ),
  v AS (
    SELECT vv.doctor_id, count(*)::int AS cnt
    FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id AND vv.rep_id = p_viewer_id
      AND vv.visit_date >= p_month_start AND vv.visit_date <= p_month_end
      AND vv.doctor_id IN (SELECT id FROM doc)
    GROUP BY vv.doctor_id
  )
  SELECT c.cls,
         count(doc.id)::int,
         count(doc.id) FILTER (WHERE coalesce(v.cnt, 0) >= 2)::int,
         count(doc.id) FILTER (WHERE coalesce(v.cnt, 0) = 1)::int,
         count(doc.id) FILTER (WHERE coalesce(v.cnt, 0) = 0)::int,
         coalesce(sum(v.cnt), 0)::int
  FROM (VALUES ('focus'), ('core'), ('non_prescriber')) AS c(cls)
  LEFT JOIN doc ON doc.cls = c.cls
  LEFT JOIN v ON v.doctor_id = doc.id
  GROUP BY c.cls
  ORDER BY CASE c.cls WHEN 'focus' THEN 1 WHEN 'core' THEN 2 ELSE 3 END;
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_my_coverage(uuid, uuid, text, timestamptz, timestamptz) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Vacant positions: offboarded reps who still hold active doctors.
--    CEO / admin see all; a manager sees the vacancies of their own team.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.app_vacant_positions(
  p_tenant_id   uuid,
  p_viewer_id   uuid,
  p_role        text,
  p_month_start timestamptz,
  p_month_end   timestamptz
)
RETURNS TABLE (
  employee_id uuid, name text, headquarters text, division text, manager_id uuid, manager_name text,
  doctors int, focus int, core int, non_prescriber int, visited int
)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH mine AS (
    SELECT e.id FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status = 'active'
      AND (p_role IN ('ceo', 'admin') OR e.id = p_viewer_id
           OR (p_role = 'division_manager' AND e.manager_id = p_viewer_id))
  ),
  vac AS (
    SELECT e.id, e.name, e.headquarters, e.division, e.manager_id
    FROM public.employees e
    WHERE e.tenant_id = p_tenant_id AND e.status <> 'active' AND e.role = 'rep'
      AND (p_role IN ('ceo', 'admin') OR e.manager_id IN (SELECT id FROM mine))
  ),
  doc AS (
    SELECT d.id, d.assigned_rep_id, CASE WHEN d.classification IN ('core', 'non_prescriber') THEN d.classification ELSE 'focus' END AS cls
    FROM public.doctors d
    WHERE d.tenant_id = p_tenant_id AND d.status = 'active' AND d.assigned_rep_id IN (SELECT id FROM vac)
  ),
  seen AS (
    SELECT DISTINCT vv.doctor_id FROM public.visits vv
    WHERE vv.tenant_id = p_tenant_id AND vv.visit_date >= p_month_start AND vv.visit_date <= p_month_end
      AND vv.doctor_id IN (SELECT id FROM doc)
  )
  SELECT vac.id, vac.name, coalesce(vac.headquarters, ''), coalesce(nullif(vac.division, ''), 'Unassigned'), vac.manager_id, m.name,
         count(doc.id)::int,
         count(doc.id) FILTER (WHERE doc.cls = 'focus')::int,
         count(doc.id) FILTER (WHERE doc.cls = 'core')::int,
         count(doc.id) FILTER (WHERE doc.cls = 'non_prescriber')::int,
         count(seen.doctor_id)::int
  FROM vac
  JOIN doc ON doc.assigned_rep_id = vac.id
  LEFT JOIN seen ON seen.doctor_id = doc.id
  LEFT JOIN public.employees m ON m.id = vac.manager_id
  GROUP BY vac.id, vac.name, vac.headquarters, vac.division, vac.manager_id, m.name
  ORDER BY coalesce(nullif(vac.division, ''), 'Unassigned'), coalesce(vac.headquarters, ''), vac.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.app_vacant_positions(uuid, uuid, text, timestamptz, timestamptz) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Vacant reps stay in their manager's scope (patches the live functions in place)
--    Raises an error instead of guessing if the function text is not what this patch expects.
-- ─────────────────────────────────────────────────────────────────────────────
DO $mig$
DECLARE d text; n1 text; n2 text;
BEGIN
  d := pg_get_functiondef('public.app_team_scope(uuid, uuid, text)'::regprocedure);
  d := replace(d, 'e.status = ''active'' AND e.manager_id = p_viewer_id', '(e.status = ''active'' OR e.role::text = ''rep'') AND e.manager_id = p_viewer_id');
  d := replace(d, 'e2.status = ''active''', '(e2.status = ''active'' OR e2.role::text = ''rep'')');
  EXECUTE d;

  d := pg_get_functiondef('public.app_team_roster(uuid, uuid, text, uuid, timestamptz, timestamptz, date, date, date, date, text, text, uuid, text, text, integer, integer)'::regprocedure);
  n1 := E'SELECT e.id, e.name, e.role::text AS role, e.division, e.headquarters, e.manager_id\n    FROM public.employees e\n    WHERE e.tenant_id = p_tenant_id AND e.status = ''active''\n      AND e.role::text IN (''rep'', ''area_manager'')';
  n2 := E'SELECT e.id, CASE WHEN e.status = ''active'' THEN e.name ELSE ''VACANT'' END AS name, e.role::text AS role, e.division, e.headquarters, e.manager_id\n    FROM public.employees e\n    WHERE e.tenant_id = p_tenant_id\n      AND (e.status = ''active'' OR (e.role::text = ''rep'' AND EXISTS (SELECT 1 FROM public.doctors dv WHERE dv.assigned_rep_id = e.id AND dv.status = ''active'')))\n      AND e.role::text IN (''rep'', ''area_manager'')';
  IF position(n1 in d) = 0 THEN RAISE EXCEPTION 'app_team_roster text changed; patch needs review'; END IF;
  d := replace(d, n1, n2);
  EXECUTE d;
END
$mig$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 9. Roster: area manager rows count their reps' doctors; Core and Non-prescriber splits
--    Area manager rows used to be all 0 (they own no doctors directly).
-- ─────────────────────────────────────────────────────────────────────────────
DO $mig$
DECLARE d text; a1 text; b1 text; a2 text; b2 text; a3 text; b3 text;
BEGIN
  d := pg_get_functiondef('public.app_team_roster(uuid, uuid, text, uuid, timestamptz, timestamptz, date, date, date, date, text, text, uuid, text, text, integer, integer)'::regprocedure);

  a1 := E'LEFT JOIN docs d ON d.assigned_rep_id = p.id\n';
  b1 := E'LEFT JOIN docs d ON (d.assigned_rep_id = p.id OR (p.role = ''area_manager'' AND d.assigned_rep_id IN (SELECT pp.id FROM people pp WHERE pp.manager_id = p.id)))\n';

  a2 := E'count(d.id) FILTER (WHERE d.classification = ''focus'' AND coalesce(o.n, 0) = 0)::int AS focus_never,\n';
  b2 := a2 || E'      count(d.id) FILTER (WHERE d.classification = ''core'')::int AS core_docs,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''core'' AND coalesce(o.n, 0) >= 2)::int AS core_twice,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''core'' AND coalesce(o.n, 0) = 1)::int AS core_once,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''core'' AND coalesce(o.n, 0) = 0)::int AS core_never,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''non_prescriber'')::int AS np_docs,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''non_prescriber'' AND coalesce(o.n, 0) >= 2)::int AS np_twice,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''non_prescriber'' AND coalesce(o.n, 0) = 1)::int AS np_once,\n'
    || E'      count(d.id) FILTER (WHERE d.classification = ''non_prescriber'' AND coalesce(o.n, 0) = 0)::int AS np_never,\n';

  a3 := '''focusNever'', p.focus_never,';
  b3 := a3 || E'\n        ''coreOnlyCount'', p.core_docs, ''coreTwice'', p.core_twice, ''coreOnce'', p.core_once, ''coreNever'', p.core_never,\n'
    || E'        ''nonPrescriberCount'', p.np_docs, ''npTwice'', p.np_twice, ''npOnce'', p.np_once, ''npNever'', p.np_never,';

  IF position(a1 in d) = 0 OR position(a2 in d) = 0 OR position(a3 in d) = 0 THEN
    RAISE EXCEPTION 'app_team_roster text changed; patch needs review';
  END IF;
  d := replace(replace(replace(d, a1, b1), a2, b2), a3, b3);
  EXECUTE d;
END
$mig$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 10. Visits per visitor for a window (Visit Calendar breakdown by division / area manager / rep)
--     One row per employee who logged visits: visits and distinct doctors, with their headquarters,
--     division and manager. The screen adds the totals per division and per area manager's team.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.rpt_visits_breakdown(
  p_tenant_id uuid,
  p_start     timestamptz,
  p_end       timestamptz,
  p_rep_ids   uuid[] DEFAULT NULL
)
RETURNS TABLE (
  visitor_id uuid, name text, role text, headquarters text, division text,
  manager_id uuid, manager_name text, visits int, doctors int
)
LANGUAGE plpgsql
STABLE
SET search_path = public
SET jit = off
SET plan_cache_mode = force_custom_plan
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT e.id, e.name, e.role::text, coalesce(e.headquarters, ''), coalesce(nullif(e.division, ''), 'Unassigned'),
         e.manager_id, m.name,
         count(*)::int, count(DISTINCT v.doctor_id)::int
  FROM public.visits v
  JOIN public.doctors d ON d.id = v.doctor_id AND d.status = 'active'
  JOIN public.employees e ON e.id = v.rep_id
  LEFT JOIN public.employees m ON m.id = e.manager_id
  WHERE v.tenant_id = p_tenant_id
    AND v.visit_date >= p_start AND v.visit_date <= p_end
    AND (p_rep_ids IS NULL OR v.rep_id = ANY (p_rep_ids))
  GROUP BY e.id, e.name, e.role, e.headquarters, e.division, e.manager_id, m.name
  ORDER BY coalesce(nullif(e.division, ''), 'Unassigned'), e.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpt_visits_breakdown(uuid, timestamptz, timestamptz, uuid[]) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 11. Remove two unused functions from migration v35 (the CEO screen now uses app_ceo_people).
--     They took a company id from the caller and were flagged in the v36 hardening note (D16).
-- ─────────────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.app_division_doctor_summary(uuid);
DROP FUNCTION IF EXISTS public.app_rep_doctor_summary(uuid);
