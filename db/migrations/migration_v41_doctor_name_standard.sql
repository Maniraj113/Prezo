-- migration_v41_doctor_name_standard.sql
-- Standard doctor name: always starts with "Dr." and the name itself is in CAPITALS, e.g. "Dr. ARUN KUMAR I".
-- A trigger applies it on every insert or name change (app, Excel import, scripts), and section 3 fixes the names already there.
-- Same rule as src/lib/doctorName.ts. "DR" or "DOCTOR" counts as a prefix only as a whole word, so "DRAVID" / "DRISHTI" are kept.
-- Dev: applied 18 Nov 2026. PRODUCTION: needs explicit written approval (section 3 updates every doctor whose name changes).

-- 1. The rule
CREATE OR REPLACE FUNCTION public.app_std_doctor_name(p_name text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v    text;
  rest text;
BEGIN
  IF p_name IS NULL THEN RETURN NULL; END IF;
  v := upper(btrim(regexp_replace(p_name, '\s+', ' ', 'g')));
  IF v = '' THEN RETURN v; END IF;
  -- \y is "whole word" in PostgreSQL
  rest := btrim(regexp_replace(v, '^((DR|DOCTOR)\y[\s.]*)+', ''));
  IF rest = '' THEN RETURN 'Dr.'; END IF;
  RETURN 'Dr. ' || rest;
END;
$$;

-- 2. Every insert and every name change goes through it
CREATE OR REPLACE FUNCTION public.app_doctors_std_name_trg()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.name := public.app_std_doctor_name(NEW.name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_doctors_std_name ON public.doctors;
CREATE TRIGGER trg_doctors_std_name
  BEFORE INSERT OR UPDATE OF name ON public.doctors
  FOR EACH ROW EXECUTE FUNCTION public.app_doctors_std_name_trg();

-- 3. The doctors already in the table (updated_at is left alone on purpose)
UPDATE public.doctors
   SET name = public.app_std_doctor_name(name)
 WHERE name IS DISTINCT FROM public.app_std_doctor_name(name);

COMMENT ON FUNCTION public.app_std_doctor_name IS 'Doctor name: "Dr. " then the name in capitals. Same rule as src/lib/doctorName.ts.';
