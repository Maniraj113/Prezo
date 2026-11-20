-- Run once on the existing database: removes every demo/fallback card and renames the people to Tamil Nadu / Kerala names.
DELETE FROM talk_cards
 WHERE is_fallback OR source_mode IN ('fallback','mock') OR angles::text LIKE '%[Demo]%' OR angles::text LIKE '%"sample": true%' OR angles::text LIKE '%"sample":true%';
UPDATE employees SET name='Vignesh Rajan', email='vignesh.rajan@prezo.example.com' WHERE emp_code='EMP-103';
UPDATE employees SET name='Ramesh Babu',   email='ramesh.babu@prezo.example.com'   WHERE emp_code='EMP-004';
UPDATE employees SET name='Lakshmi Priya R', email='lakshmi.priya.r@prezo.example.com' WHERE emp_code='EMP-106';
