# Data checks for Antigravity

Run each query on the AlloyDB database that the app uses. Report the result of each as PASS or FAIL with the rows returned. Do not change any data unless a check says so.

## 1. Login and people
```sql
SELECT employee_id, name, role, manager_id IS NOT NULL AS has_manager FROM employees ORDER BY employee_id;
```
PASS if EMP-001 (CEO), EMP-002, EMP-003 (division managers), EMP-004, EMP-005 (area managers) and EMP-101 to EMP-106 (reps) all exist, `employee_id` is filled for every row, and every name is a Tamil Nadu or Kerala name.
Also run through the gateway the app uses: `GET <NEXT_PUBLIC_SUPABASE_URL>/rest/v1/employees?select=employee_id,name,role&limit=20` must return rows.

## 2. Doctors
```sql
SELECT assigned_rep_id, count(*) FROM doctors WHERE status='active' GROUP BY 1;
SELECT name, city, interests, dob, behavior_notes, workload FROM doctors
 WHERE name ILIKE ANY (ARRAY['DR. PRIYA SUBRAMANIAN','DR. ELANGO RAMESH','DR. UMA MENON']);
```
PASS if every active doctor has an assigned rep, and the three Chennai test doctors have interests, a date of birth and a behaviour note (they come from db/alloydb/06_test_profiles.sql).

## 3. Visits and products (these choose the paper topic)
```sql
SELECT d.name, v.visit_date, v.products_pushed, v.promises, left(v.personal_notes,60) AS note
  FROM visits v JOIN doctors d ON d.id=v.doctor_id
 WHERE d.name ILIKE ANY (ARRAY['DR. PRIYA SUBRAMANIAN','DR. ELANGO RAMESH','DR. UMA MENON'])
 ORDER BY d.name, v.visit_date DESC LIMIT 12;
SELECT name, category FROM products ORDER BY name;
```
PASS if each doctor's latest visit lists a product and every product in `products_pushed` matches a row in `products` (by name or by id). Categories must include Calcium, Vitamin D, ORS, Zinc.

## 4. No demo or fallback cards
```sql
SELECT count(*) FROM talk_cards WHERE is_fallback OR source_mode <> 'live'
   OR angles::text LIKE '%[Demo]%' OR angles::text LIKE '%"sample": true%';
```
PASS if the count is 0.

## 5. A generated card has everything (after one card was built for a Tamil-speaking rep)
```sql
SELECT doctor_id, source_mode, jsonb_array_length(angles) AS angles,
       angles->0 ? 'en' AS has_english_copy, read_the_room ? 'why_en' AS has_english_summary,
       (SELECT bool_or(a ? 'more_links') FROM jsonb_array_elements(angles) a) AS has_scholar_links
  FROM talk_cards ORDER BY generated_at DESC LIMIT 5;
```
PASS if `source_mode` is live, there are 3 to 5 angles, and the three flags are true for a Tamil, Malayalam or Hindi rep.

## 6. Learning loop (after After the visit was saved once)
```sql
SELECT angles_used, doctor_reaction, clinic_busy, confident, card_id IS NOT NULL AS linked_to_card FROM card_feedback ORDER BY created_at DESC LIMIT 3;
SELECT signal_type, detail, source FROM doctor_signals ORDER BY detected_at DESC LIMIT 5;
```
PASS if a row exists for the visit you just saved, `linked_to_card` is true, and facts from the note appear in `doctor_signals`.

## 7. Planning and history
```sql
SELECT plan_date, status, count(*) FROM daily_plans WHERE rep_id=(SELECT id FROM employees WHERE employee_id='EMP-101') GROUP BY 1,2 ORDER BY 1 DESC LIMIT 5;
SELECT count(*) FROM sales_logs;
```
PASS if EMP-101 has plans, and `sales_logs` has rows (used by "Where you left off").

## 8. Legacy functions still work
```sql
SELECT * FROM rpt_doctor_cadence(CURRENT_DATE, CURRENT_DATE) LIMIT 1;
```
PASS if it returns without a type error (migrations v20, v22 and v23 applied). Reload the PostgREST schema cache after any change.

## 9. Analytics
In BigQuery, confirm the dataset `meu_amor_analytics` exists in the project the app streams to, and that `user_events` has rows from the last hour after you click around the app.

## 10. Security quick look (report only)
List which Cloud Run services allow unauthenticated access, and confirm the AlloyDB instance is not open to 0.0.0.0/0. Report, do not change.
