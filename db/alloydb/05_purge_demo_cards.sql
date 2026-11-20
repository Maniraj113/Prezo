-- Run once on the existing database: removes every demo/fallback card and renames the people to Tamil Nadu / Kerala names.
UPDATE card_feedback SET card_id = NULL
 WHERE card_id IN (
   SELECT id FROM talk_cards
    WHERE is_fallback OR source_mode IN ('fallback','mock') OR angles::text LIKE '%[Demo]%' OR angles::text LIKE '%"sample": true%' OR angles::text LIKE '%"sample":true%'
 );
DELETE FROM talk_cards
 WHERE is_fallback OR source_mode IN ('fallback','mock') OR angles::text LIKE '%[Demo]%' OR angles::text LIKE '%"sample": true%' OR angles::text LIKE '%"sample":true%';
UPDATE employees SET name='Vignesh Rajan', email='vignesh.rajan@prezo.example.com' WHERE emp_code='EMP-103';
UPDATE employees SET name='Ramesh Babu',   email='ramesh.babu@prezo.example.com'   WHERE emp_code='EMP-004';
UPDATE employees SET name='Murugan S', email='murugan.s@prezo.example.com' WHERE emp_code='EMP-106';
