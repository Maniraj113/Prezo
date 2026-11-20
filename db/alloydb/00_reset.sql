-- DESTRUCTIVE. Drops every Prezo demo table. Run only on the new Prezo demo database.
DROP VIEW IF EXISTS v_angle_stats, v_value_vs_product_only, v_doctor_profile CASCADE;
DROP FUNCTION IF EXISTS app_team_scope(uuid);
DROP TABLE IF EXISTS card_feedback, share_events, talk_cards, content_library, doctor_signals, sales_logs,
  daily_plans, visits, products, doctors, employees CASCADE;
