-- Uses the SAME fields the doctor profile already has (interests live in the "Doctor Interest / Behaviour Note", date of birth, area).
-- Fills in three Chennai doctors of rep EMP-101 (Karthik S) with DIFFERENT, realistic profiles and a recent visit each,
-- so the talk cards can be tested and compared. Safe to run again. Edit the values to match real doctors.
BEGIN;

-- 1. Dr Priya Subramanian: young, busy, cricket + gaming, planning a new clinic, last pitched Calcium
UPDATE doctors SET interests = ARRAY['cricket','gaming','travel'], dob = '1996-03-14', workload = 'high', best_time_window = 'evening',
  locality_notes = 'T Nagar: busy commercial street with heavy footfall', behavior_notes = 'Loves cricket and gaming, travels often. Prefers very short visits and likes data'
 WHERE name ILIKE 'DR. PRIYA SUBRAMANIAN';

-- 2. Dr Elango Ramesh: senior-mid, quiet clinic, football, worried about diarrhoea in toddlers, last pitched ORS
UPDATE doctors SET interests = ARRAY['football','music'], dob = '1976-08-02', workload = 'low', best_time_window = 'morning',
  locality_notes = 'Residential area near a school', behavior_notes = 'Big football fan, enjoys music. Likes to discuss clinical cases at length'
 WHERE name ILIKE 'DR. ELANGO RAMESH';

-- 3. Dr Uma Menon: mid-age, medium load, travel + temples, children with low vitamin D, last pitched Vitamin D
UPDATE doctors SET interests = ARRAY['travel','temples'], dob = '1984-11-09', workload = 'medium', best_time_window = 'afternoon',
  locality_notes = 'Close to a large hospital', behavior_notes = 'Loves travel and visiting temples. Polite, asks for evidence before trying anything new'
 WHERE name ILIKE 'DR. UMA MENON';

-- A recent visit for each, with products, a promise and a note the AI can use
INSERT INTO visits (doctor_id, rep_id, visit_date, visited_at, met_window, outcome, reaction, products_pushed, promises, personal_notes, next_action, follow_up_date, commitment_status, logged_by_role, capture_method, language)
SELECT d.id, e.id, CURRENT_DATE - 3, now() - interval '3 days', 'evening', 'met', 'interested', ARRAY['Calcigrow Syrup'],
       'Will try with 5 school-age patients', 'Planning to open a second clinic next year. Asked about bone health in teenagers.', 'Bring a bone health paper', CURRENT_DATE + 11, 'uncommitted', 'rep', 'typed', 'en'
  FROM doctors d, employees e WHERE d.name ILIKE 'DR. PRIYA SUBRAMANIAN' AND e.emp_code = 'EMP-101'
   AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.doctor_id = d.id AND v.personal_notes LIKE 'Planning to open a second clinic%');

INSERT INTO visits (doctor_id, rep_id, visit_date, visited_at, met_window, outcome, reaction, products_pushed, promises, personal_notes, next_action, follow_up_date, commitment_status, logged_by_role, capture_method, language)
SELECT d.id, e.id, CURRENT_DATE - 4, now() - interval '4 days', 'morning', 'met', 'neutral', ARRAY['Rehydra Sachet'],
       'Will review the ORS protocol', 'Worried about recurring diarrhoea in toddlers this monsoon. Many cases at the clinic.', 'Share a recent ORS and zinc paper', CURRENT_DATE + 10, 'uncommitted', 'rep', 'typed', 'en'
  FROM doctors d, employees e WHERE d.name ILIKE 'DR. ELANGO RAMESH' AND e.emp_code = 'EMP-101'
   AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.doctor_id = d.id AND v.personal_notes LIKE 'Worried about recurring diarrhoea%');

INSERT INTO visits (doctor_id, rep_id, visit_date, visited_at, met_window, outcome, reaction, products_pushed, promises, personal_notes, next_action, follow_up_date, commitment_status, logged_by_role, capture_method, language)
SELECT d.id, e.id, CURRENT_DATE - 5, now() - interval '5 days', 'afternoon', 'met', 'interested', ARRAY['Vitaboost D3 Drops'],
       'Will start 8 infants on vitamin D', 'Sees many children with low vitamin D and bone pain. Back from a trip to Kerala last week.', 'Bring the latest vitamin D dosing evidence', CURRENT_DATE + 9, 'uncommitted', 'rep', 'typed', 'en'
  FROM doctors d, employees e WHERE d.name ILIKE 'DR. UMA MENON' AND e.emp_code = 'EMP-101'
   AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.doctor_id = d.id AND v.personal_notes LIKE 'Sees many children with low vitamin D%');

-- Facts the AI should know (normally captured from the visit notes)
INSERT INTO doctor_signals (doctor_id, signal_type, detail, source, confidence, status, expires_on)
SELECT d.id, x.t, x.detail, 'manual', 0.9, 'open', CURRENT_DATE + 60
  FROM doctors d JOIN (VALUES
     ('DR. PRIYA SUBRAMANIAN', 'new_clinic', 'Planning to open a second clinic next year'),
     ('DR. ELANGO RAMESH', 'concern', 'Worried about recurring diarrhoea in toddlers'),
     ('DR. UMA MENON', 'family_event', 'Recently back from a trip to Kerala')
  ) AS x(n, t, detail) ON d.name ILIKE x.n
 WHERE NOT EXISTS (SELECT 1 FROM doctor_signals s WHERE s.doctor_id = d.id AND s.signal_type = x.t AND s.status = 'open');

COMMIT;
