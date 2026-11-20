---
name: demo-data
description: Create or refresh synthetic demo data (doctors, reps, visits, notes). Use when seeding a database or preparing the demo.
---
# Demo data
Synthetic only. Never copy rows from any customer system.
- Generator: `db/seed/generate_seed.mjs` (deterministic). Output: `db/alloydb/02_seed.sql`. Run only against the new Prezo database. Schema: `db/alloydb/01_schema.sql` (10 tables). Load with `npm run prezo:db:load`.
- Size: 40 doctors (Paediatrics, Diabetology), 11 employees (1 head, 2 division managers, 2 area managers, 6 reps), about 200 visits over 3 months.
- Names are made up with the `Dr. NAME` format. Phones are fake (`90000 0xxxx`).
- Add realistic notes in Tamil, Malayalam, Hindi and English, including a few signals (new clinic, conference, birthday, interests).
- Divisions: Alpha, Beta. Headquarters: use real city names only as places, never real people.
- Include at least 2 age bands and mixed interests (cricket, tech, travel, temples).
