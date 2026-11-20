# Antigravity: verify Prezo end to end

Instructions for Antigravity. Work from the repo root. Report real output for every step: paste it, do not summarise.
Rules: never print passwords. Never hardcode credentials: use `.env.local` (DATABASE_URL or ALLOYDB_*). Do NOT run `npm run prezo:db:load` or `node testing/load_alloydb.mjs all|reset`: they DROP the Prezo tables and would erase the extra columns added for the old dashboard. Ask the human first for anything destructive, any deploy, and any spend.

## Step 1. Fix the Visit Cadence error (database)
The error "structure of query does not match function result type" means a function declares `last_visit timestamptz` but the query returns `date` (the Prezo `visits.visit_date` is a date). Migrations v20 and v22 are now patched with `::timestamptz`.
1. `node testing/apply_sql.mjs db/migrations/migration_v20_reporting_rollups.sql db/migrations/migration_v22_visit_cadence.sql` (safe to re-run; it also reloads the PostgREST schema cache).
2. Call the function directly and show the result. Use a real tenant id from the database:
   `SELECT * FROM public.rpt_doctor_cadence('<tenant uuid>', '2026-11') LIMIT 3;`
3. If it still fails, paste the full error including the `DETAIL:` line ("Returned type X does not match expected type Y in column N") and fix that column with an explicit cast in the migration, the same way. Re-apply with step 1.
4. Open the old dashboard and confirm the Visit Cadence card loads. Screenshot it.

## Step 2. Confirm the Prezo tables are in AlloyDB (read-only)
Run `\d talk_cards`, `\d card_feedback`, `\d doctor_signals`, and `SELECT count(*) FROM doctors, talk_cards`. Expected: `talk_cards` has `angles jsonb`, `card_feedback` exists, 40 doctors, 4 fallback cards. Paste the output. If a table or column is missing, STOP and report what is missing. Do not reset.

## Step 3. Run the automated check
Start `npm run prezo:ai:dev` and `npm run dev` (or `scripts\run_local.bat`), then `npm run prezo:verify`. Paste all PASS/FAIL lines. Port 8787 already in use means an AI service is already running: check `http://localhost:8787/health` before starting another.

## Step 4. Walk the Prezo screens and screenshot them
Open `http://localhost:3000/prezo`. Follow the walkthrough in the README ("Try it by hand"). Save screenshots of: pick a rep, Today, the card (all 5 angles), Busy, After the visit, Saved, Manager view. Also screenshot the old app's menu showing the new "Today's prep (AI)" item.

## Step 5. Live mode with Vertex AI (Google Cloud credits pay; no API key)
Context: the Gemini API billing in AI Studio is prepaid at 0, so AI Studio keys fail with HTTP 402. The billing account has about 5.24K rupees of eligible GCP credits. Use the Vertex AI backend, which signs in with the human's Google identity.
1. Ask the human before enabling an API. Then: `gcloud services enable aiplatform.googleapis.com --project=<project>` (the project linked to the credits).
2. In `services/prezo-ai/.env` set (never commit this file):
   ```
   AI_MODE=live
   GEMINI_BACKEND=vertex
   GOOGLE_CLOUD_PROJECT=<project-id>
   GOOGLE_CLOUD_LOCATION=us-central1
   GEMINI_MODEL=gemini-2.5-flash
   ```
   Make sure `gcloud auth list` shows the human's account as active.
3. Restart the AI service, then run `npm run prezo:ai:check` and paste the FULL output.
4. If a request fails, paste the exact error text. Likely causes: the API is not enabled, billing is not linked to the project, the account lacks the Vertex AI User role, or the model is not offered in that location (try another location or model).
5. Report: every WARNINGS line; for each angle whether the LINK opens and shows the same story as the HEADLINE and FACTS; whether the OPEN WITH line is natural Tamil (rep language); and the elapsed time.

## Step 6. Cloud (needs the human's approval and Google Cloud access)
1. Deploy the AI service with `services/prezo-ai/cloudbuild.yaml`, and the app with `cloudbuild.yaml`. Show the service URLs.
2. Confirm the app can reach AlloyDB from Cloud Run (`/api/prezo/status` returns db ok and ai ok) and the app can reach the AI service URL.
3. Open the public URL on a phone over mobile data and run the Prezo walkthrough. Screenshot it.
4. Confirm dev login is OFF on the public deployment (`ALLOW_DEV_LOGIN=false`).

## Report back
A table: step, PASS or FAIL, evidence (pasted output or screenshot), and anything unexpected.
