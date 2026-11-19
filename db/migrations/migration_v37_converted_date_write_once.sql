-- migration_v37_converted_date_write_once.sql
-- Purpose:
-- 1. Add commitment_status to public.visits ('committed', 'partially_committed', 'uncommitted')
--    so every visit serves as an immutable, chronological audit entry of the doctor's commitment state.
-- 2. Update sync_visit_links to:
--    - Set prescribing_status = 'uncommitted' and converted_date = NULL if doctor uncommitted / switched brands.
--    - Set prescribing_status = 'committed' or 'partially_committed' and retain existing converted_date via COALESCE(converted_date, v_day).
--      This guarantees routine visits on already-committed doctors NEVER overwrite their initial conversion date,
--      preventing false "Newly Committed" spikes while enabling full status updates.

ALTER TABLE public.visits 
ADD COLUMN IF NOT EXISTS commitment_status text 
CHECK (commitment_status IN ('committed', 'partially_committed', 'uncommitted')) 
DEFAULT 'uncommitted';

UPDATE public.visits 
SET commitment_status = CASE WHEN committed = true THEN 'committed' ELSE 'uncommitted' END
WHERE commitment_status IS NULL;

CREATE OR REPLACE FUNCTION public.sync_visit_links(p_visit_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_rep_id            uuid;
  v_doctor_id         uuid;
  v_visit_at          timestamptz;
  v_day               date;
  v_committed         boolean;
  v_commitment_status text;
BEGIN
  SELECT rep_id, doctor_id, visit_date, committed, COALESCE(commitment_status, CASE WHEN committed = true THEN 'committed' ELSE 'uncommitted' END)
    INTO v_rep_id, v_doctor_id, v_visit_at, v_committed, v_commitment_status
  FROM public.visits
  WHERE id = p_visit_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_day := (v_visit_at AT TIME ZONE 'Asia/Kolkata')::date;

  -- Detach plans that point at this visit but no longer match its day
  UPDATE public.daily_plans
     SET status = 'pending', visited_at = NULL, visit_id = NULL
   WHERE visit_id = p_visit_id
     AND NOT (rep_id = v_rep_id AND doctor_id = v_doctor_id AND plan_date = v_day);

  -- Attach the matching pre-planned visit, if any
  UPDATE public.daily_plans
     SET status = 'completed', visited_at = v_visit_at, visit_id = p_visit_id
   WHERE rep_id = v_rep_id
     AND doctor_id = v_doctor_id
     AND plan_date = v_day;

  -- Update doctor commitment state based on the visit:
  -- 1) If uncommitted (e.g. dropped/switched to another brand): clear converted_date & set prescribing_status = 'uncommitted'
  -- 2) If committed/partially_committed: set prescribing_status and retain existing converted_date (or set v_day if newly committed)
  IF v_commitment_status = 'uncommitted' THEN
    UPDATE public.doctors
       SET prescribing_status = 'uncommitted',
           converted_date = NULL,
           updated_at = NOW()
     WHERE id = v_doctor_id;
  ELSIF v_commitment_status = 'partially_committed' THEN
    UPDATE public.doctors
       SET prescribing_status = 'partially_committed',
           converted_date = COALESCE(converted_date, v_day),
           updated_at = NOW()
     WHERE id = v_doctor_id;
  ELSIF v_commitment_status = 'committed' THEN
    UPDATE public.doctors
       SET prescribing_status = 'committed',
           converted_date = COALESCE(converted_date, v_day),
           updated_at = NOW()
     WHERE id = v_doctor_id;
  END IF;
END;
$$;

COMMENT ON FUNCTION public.sync_visit_links IS
  'Syncs daily plan linkage and syncs doctor prescribing_status & converted_date (write-once initial conversion date, audit tracked per visit).';

NOTIFY pgrst, 'reload schema';
