# Prezo: AI field copilot (Buildathon prototype)

Prototype to show potential. Keep it small, working and demo-safe. Not enterprise grade.

## Stack
Next.js (App Router, see `node_modules/next/dist/docs/` first: this version has breaking changes), Supabase Postgres, Gemini (Vertex AI / AI Studio), Cloud Run, Cloud Build.

## Working rules
1. Plan in a few lines, then build. Run `npm run typecheck` and `npm test` before saying done. Quote real output.
2. Synthetic data only. Never add real doctor, rep, customer or phone data. Seed with `db/seed` (see the `demo-data` skill).
3. Secrets only in env vars / Secret Manager. Never in git, prompts or logs. Copy `.env.example`, never commit `.env*`.
4. AI calls only from server code in `src/ai/`. Validate model output with zod. Invalid output: retry once, then fall back to a sample card.
5. No source link, no card. Never invent a study, guideline or law (see `source-check` skill).
6. The rep confirms before anything is saved or sent. Show that content is AI-generated.
7. One DB call per screen, in parallel with `Promise.all`; no `select('*')` on big tables.
8. Words: say "doctor" (not physician) and "headquarters" (not territory).
9. Mobile first, short copy, one-tap actions. Reps are non-technical.
10. Branches: `main` only for now. Small commits. Ask before deploying or spending money.

## Skills
`.claude/skills/`: `prezo-rules`, `talk-card`, `source-check`, `demo-data`. Plan: `docs/plan/`.
