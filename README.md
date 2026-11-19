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
`db/schema.sql` is the schema; `db/migrations/` are the incremental scripts. Load into a NEW Supabase project, never an existing customer database.

© 2026 Tetraedge Tech. All rights reserved.
