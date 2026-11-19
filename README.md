# Prezo

AI field copilot for small pharma sales teams. A rep gets a short talk card per doctor (academic, interest, practical), sparks curiosity, and shares a sourced summary with one tap. Built for the Google Startup Buildathon India 2026.

- Plan for review: `docs/plan/prezo_buildathon_ai_plan.html` (PDF alongside)
- Code started from a clean snapshot of the Meu Amor Field Intelligence System (v1.54.0). All customer data was left out; demo data is synthetic.

## Run
```bash
cp .env.example .env.local   # fill in your own project values
npm ci
npm run dev
```
Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Database
- **Prototype (use this):** `db/alloydb/` has a lean 10-table schema, synthetic demo data and a check script. Plain PostgreSQL, so it also runs on AlloyDB Express. Run in order: `01_schema.sql`, `02_seed.sql`, `03_verify.sql`. Antigravity prompt: `db/alloydb/ANTIGRAVITY_PROMPT.md`. Rebuild the data with `node db/seed/generate_seed.mjs`.
- **Legacy:** `db/schema.sql` and `db/migrations/` are the full Supabase schema of the original app. The existing screens use it. Keep for reference.
- The existing screens talk to Supabase through `supabase-js`. They do not read AlloyDB. New Prezo AI screens read the prototype schema through server code in `src/ai/`.

© 2026 Tetraedge Tech. All rights reserved.
