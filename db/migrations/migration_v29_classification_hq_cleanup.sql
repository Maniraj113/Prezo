-- =============================================================================
-- Migration v29: classification and headquarters data cleanup
-- =============================================================================
-- Why: the same value was stored in several spellings, so filters, chips and
-- HQ pickers split one group into many.
--   classification: 'non prescriber' and 'non rx' mean 'non_prescriber'
--   headquarters:   case variants (Thrissur / thrissur) and typos
--                   (YELHANKA, TUMUKURU, PERUNTHALMANNA, Chavakakd, ...)
--
-- What:
--   1. classification -> one of focus | core | non_prescriber, then a CHECK
--      constraint so new rows cannot drift again.
--   2. doctors.territory and employees.territory (the headquarters columns)
--      -> trimmed, upper case, and mapped through the same HQ map that
--      scripts/execute_data_sanitization.cjs uses (e.g. VELACHERY -> VALECHERY,
--      CUDALORE -> CUDDALORE). 'All HQs' is left as is.
--
-- Not changed: secondary_sales / stockists headquarters (stockist regions such
-- as ERODE-TIRUPUR, already consistent and part of their unique keys).
-- Only labels change; no doctor/rep assignment changes. Safe to run again.
-- =============================================================================

-- 1. Classification
UPDATE public.doctors
   SET classification = 'non_prescriber'
 WHERE lower(btrim(classification)) IN ('non prescriber', 'non rx', 'non-prescriber', 'nonprescriber', 'non_prescriber')
   AND classification <> 'non_prescriber';

UPDATE public.doctors SET classification = 'focus' WHERE classification IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.doctors'::regclass AND conname = 'chk_doctor_classification') THEN
    ALTER TABLE public.doctors
      ADD CONSTRAINT chk_doctor_classification
      CHECK (classification IN ('focus', 'core', 'non_prescriber'));
  END IF;
END $$;

ALTER TABLE public.doctors ALTER COLUMN classification SET NOT NULL;

-- 2. Headquarters
CREATE TEMP TABLE hq_map (src text PRIMARY KEY, dst text NOT NULL) ON COMMIT DROP;
INSERT INTO hq_map VALUES
  ('VELACHERY', 'VALECHERY'), ('ANNANAGAR', 'ANNA NAGAR'), ('TRICY', 'TRICHY'),
  ('CUDALORE', 'CUDDALORE'), ('COIMBARORE', 'COIMBATORE'), ('TIRUNRLVELI', 'TIRUNELVELI'),
  ('MADURAI 1', 'MADURAI-1'), ('MADURAI 2', 'MADURAI-2'), ('ADYAR', 'ADAYAR'),
  ('YELHANKA', 'YELAHANKA'), ('TUMUKURU', 'TUMKUR'), ('PERUNTHALMANNA', 'PERINTHALMANNA'),
  ('RAJAJI NAGAR', 'RAJAJINAGAR'), ('CHAVAKAKD', 'CHAVAKAD'), ('KULASEKRAM', 'KULASEKARAM');

UPDATE public.doctors d
   SET territory = coalesce(m.dst, upper(btrim(d.territory)))
  FROM (SELECT id, upper(btrim(territory)) AS k FROM public.doctors WHERE territory IS NOT NULL) s
  LEFT JOIN hq_map m ON m.src = s.k
 WHERE d.id = s.id
   AND d.territory <> 'All HQs'
   AND d.territory IS DISTINCT FROM coalesce(m.dst, s.k);

UPDATE public.employees e
   SET territory = coalesce(m.dst, upper(btrim(e.territory)))
  FROM (SELECT id, upper(btrim(territory)) AS k FROM public.employees WHERE territory IS NOT NULL) s
  LEFT JOIN hq_map m ON m.src = s.k
 WHERE e.id = s.id
   AND e.territory <> 'All HQs'
   AND e.territory IS DISTINCT FROM coalesce(m.dst, s.k);

UPDATE public.doctors   SET territory = NULL WHERE btrim(territory) = '';
UPDATE public.employees SET territory = NULL WHERE btrim(territory) = '';
