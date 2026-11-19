-- ============================================================================
-- Migration v42: Master Specialty Standardization
-- Maps all legacy spellings, abbreviations, and blank values into the strict
-- 17 approved medical specialties.
--
-- Approved 17 Specialties:
--  1. General Physicians (Default for blanks, unknown, GP, MBBS, MD, unclassified)
--  2. Diabetology
--  3. Orthopaedics
--  4. Neurology
--  5. Gynaecology
--  6. Paediatrics
--  7. ENT
--  8. Dermatology
--  9. Gastroenterology
-- 10. Nephrology
-- 11. Urology
-- 12. Pulmonology
-- 13. Psychiatry
-- 14. General Surgery
-- 15. Endocrinology
-- 16. Rheumatology
-- 17. Dental
-- ============================================================================

BEGIN;

UPDATE doctors
SET specialty = CASE
  -- 1. Orthopaedics
  WHEN specialty ILIKE 'ortho%' 
    OR specialty ILIKE 'm.s%ortho%' 
    OR specialty ILIKE 'orthop%' THEN 'Orthopaedics'

  -- 2. Gynaecology
  WHEN specialty ILIKE 'gyn%' 
    OR specialty ILIKE 'gyne%' 
    OR specialty ILIKE 'gyna%' THEN 'Gynaecology'

  -- 3. Paediatrics
  WHEN specialty ILIKE 'paed%' 
    OR specialty ILIKE 'pead%' 
    OR specialty ILIKE 'pediat%' 
    OR specialty ILIKE 'dch%' 
    OR specialty ILIKE 'child%' 
    OR specialty ILIKE 'peac%' 
    OR specialty ILIKE 'ped%' THEN 'Paediatrics'

  -- 4. Diabetology
  WHEN specialty ILIKE 'diab%' THEN 'Diabetology'

  -- 5. Gastroenterology
  WHEN specialty ILIKE 'gastro%' 
    OR specialty ILIKE 'gas%' 
    OR specialty ILIKE 'm.d%gastro%' THEN 'Gastroenterology'

  -- 6. Neurology
  WHEN specialty ILIKE '%neuro%' 
    OR specialty ILIKE 'nuo%' THEN 'Neurology'

  -- 7. ENT
  WHEN specialty ILIKE 'ent%' 
    OR specialty ILIKE '%d.l.o%' 
    OR specialty ILIKE '%d.lo%' THEN 'ENT'

  -- 8. General Surgery
  WHEN specialty ILIKE 'surg%' 
    OR specialty ILIKE 'surgen%' 
    OR specialty = 'SUR' 
    OR specialty = 'sur' THEN 'General Surgery'

  -- 9. Dermatology
  WHEN specialty ILIKE 'derm%' 
    OR specialty ILIKE '%d.v%' 
    OR specialty ILIKE '%d.vl%' THEN 'Dermatology'

  -- 10. Urology
  WHEN specialty ILIKE 'uro%' THEN 'Urology'

  -- 11. Nephrology
  WHEN specialty ILIKE 'nephro%' 
    OR specialty ILIKE 'nepro%' THEN 'Nephrology'

  -- 12. Pulmonology
  WHEN specialty ILIKE '%pulmo%' 
    OR specialty ILIKE '%chest%' THEN 'Pulmonology'

  -- 13. Psychiatry
  WHEN specialty ILIKE 'psy%' 
    OR specialty ILIKE 'phsyc%' THEN 'Psychiatry'

  -- 14. Endocrinology
  WHEN specialty ILIKE 'endocrin%' THEN 'Endocrinology'

  -- 15. Rheumatology
  WHEN specialty ILIKE 'rheumat%' THEN 'Rheumatology'

  -- 16. Dental
  WHEN specialty ILIKE 'dent%' THEN 'Dental'

  -- 17. Default fallback: General Physicians (includes null, blank, General, GP, MBBS, MD, and unlisted)
  ELSE 'General Physicians'
END;

-- Enforce non-null and default to General Physicians
ALTER TABLE doctors 
  ALTER COLUMN specialty SET DEFAULT 'General Physicians';

UPDATE doctors
SET specialty = 'General Physicians'
WHERE specialty IS NULL OR TRIM(specialty) = '';

COMMIT;
