-- Run after 01_schema.sql and 02_seed.sql. Each query is labelled. Expected values are in the comments.

-- 1. Row counts. Expected: employees 11, doctors 40, products 8, visits ~200, daily_plans ~34, sales_logs 40,
--    doctor_signals ~10+, content_library 9, talk_cards 4, card_feedback ~60.
SELECT 'employees' t, count(*) FROM employees UNION ALL SELECT 'doctors', count(*) FROM doctors
UNION ALL SELECT 'products', count(*) FROM products UNION ALL SELECT 'visits', count(*) FROM visits
UNION ALL SELECT 'daily_plans', count(*) FROM daily_plans UNION ALL SELECT 'sales_logs', count(*) FROM sales_logs
UNION ALL SELECT 'doctor_signals', count(*) FROM doctor_signals UNION ALL SELECT 'content_library', count(*) FROM content_library
UNION ALL SELECT 'talk_cards', count(*) FROM talk_cards UNION ALL SELECT 'card_feedback', count(*) FROM card_feedback;

-- 2. Age bands. Expected: all three bands present.
SELECT age_band, count(*) FROM v_doctor_profile GROUP BY 1 ORDER BY 1;

-- 3. Committed doctors with no sales logged (promised but unbilled). Expected: at least 1 (Dr. VINOD SHARMA).
SELECT d.name FROM doctors d
WHERE d.commitment_status = 'committed' AND NOT EXISTS (SELECT 1 FROM sales_logs s WHERE s.doctor_id = d.id);

-- 4. Rep on leave today and no plan for them (the agent can redistribute). Expected: Vignesh Rajan, 0 plans today.
SELECT e.name, e.status, (SELECT count(*) FROM daily_plans p WHERE p.rep_id = e.id AND p.plan_date = '2026-11-19') AS plans_today
FROM employees e WHERE e.status = 'on_leave';

-- 5. Open signals that should drive a card. Expected: new_clinic for Dr. PRIYA and Dr. NEHA, conference for Dr. RAMAN and Dr. ANAND.
SELECT d.name, s.signal_type, s.detail FROM doctor_signals s JOIN doctors d ON d.id = s.doctor_id
WHERE s.status = 'open' AND s.signal_type IN ('new_clinic','conference') ORDER BY 2, 1;

-- 6. Stalled doctors: 3+ met visits, still uncommitted. Expected: 2 rows (Dr. PRIYA SUBRAMANIAN 4 visits, Dr. NEHA RAJAN 3 visits).
SELECT name, visit_count, age_band FROM v_doctor_profile
WHERE commitment_status = 'uncommitted' AND visit_count >= 3 AND name IN ('DR. PRIYA SUBRAMANIAN','DR. NEHA RAJAN') ORDER BY 2 DESC;

-- 7. Commitment rate: visits where an angle was used vs product only. Built into the demo data. NOT evidence of real conversion.
SELECT * FROM v_value_vs_product_only;

-- 8. Today's plan per rep, and fallback cards. Expected: 5 pending plans for 5 reps; 4 fallback cards with 4 angles each.
SELECT e.name, count(*) AS pending_today FROM daily_plans p JOIN employees e ON e.id = p.rep_id
WHERE p.plan_date = '2026-11-19' AND p.status = 'pending' GROUP BY 1 ORDER BY 1;
SELECT d.name, jsonb_array_length(c.angles) AS angles,
       (SELECT count(DISTINCT a->>'type') FROM jsonb_array_elements(c.angles) a) AS angle_types
FROM talk_cards c JOIN doctors d ON d.id = c.doctor_id WHERE c.is_fallback;

-- 9. Rules. Expected: 0 rows each.
--    (a) every library row and every card angle has a source link; (b) every card has at least 3 different angle types.
SELECT 'library' AS kind, id FROM content_library WHERE source_url IS NULL OR source_url = ''
UNION ALL SELECT 'angle_without_source', c.id FROM talk_cards c, jsonb_array_elements(c.angles) a WHERE coalesce(a->'source'->>'url','') = '';
SELECT 'fewer_than_3_types' AS problem, c.id FROM talk_cards c
WHERE (SELECT count(DISTINCT a->>'type') FROM jsonb_array_elements(c.angles) a) < 3;

-- 10. Angle stats for the learning loop. Expected: rows for several angle types.
SELECT * FROM v_angle_stats ORDER BY uses DESC;

-- 11. Team scope function. Expected: 11 for the CEO, 5 for the Alpha division manager (self, area manager, 3 reps).
SELECT (SELECT count(*) FROM app_team_scope((SELECT id FROM employees WHERE role = 'ceo'))) AS ceo_scope,
       (SELECT count(*) FROM app_team_scope((SELECT id FROM employees WHERE emp_code = 'EMP-002'))) AS alpha_dm_scope;
