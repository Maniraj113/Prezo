# Prompt for Antigravity: load the Prezo demo database

Paste this into Antigravity (with the Prezo repo open). Use the connection you already set up to the AlloyDB Express instance (MCP or gcloud/psql).

---
Load the Prezo demo database into the AlloyDB Express instance.

Rules:
- This is the NEW demo database only. Never connect to any other database.
- Do not edit the SQL files. Do not print passwords or connection secrets.
- Do not run `00_reset.sql` unless I ask.
- If any step fails, stop and show me the exact error. Do not retry with changes.

Steps, in this order, from `db/alloydb/`:
1. Run `01_schema.sql`. Then list the tables. I expect exactly 10 tables: employees, doctors, products, visits, daily_plans, sales_logs, doctor_signals, content_library, talk_cards, share_events (plus 2 views and 1 function).
2. Run `02_seed.sql` (synthetic data, one transaction).
3. Run `03_verify.sql` and show me every result.

Then compare with the expected values written as comments in `03_verify.sql` and tell me which checks match and which do not.
---

Optional later: `04_optional_vector.sql` (embeddings for semantic search). Not needed for the demo.
