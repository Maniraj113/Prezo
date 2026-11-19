---
name: prezo-rules
description: Core Prezo coding rules. Use when writing or changing app code, queries, or UI in this repo.
---
# Prezo rules
- Mobile first; reps are non-technical. Short copy, big tap targets, buttons not forms.
- One database call per screen. Run independent queries together with `Promise.all`. Select only the columns you need.
- Say "doctor" and "headquarters". Doctor names display as `Dr. NAME`.
- Server code checks the user's team scope on every request. Hiding a button is not security.
- Validate input and model output with zod.
- Synthetic data only. No real people, no secrets in code.
- Done means `npm run typecheck` and `npm test` pass.
