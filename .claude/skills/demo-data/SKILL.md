---
name: demo-data
description: Create or refresh synthetic demo data (doctors, reps, visits, notes). Use when seeding a database or preparing the demo.
---
# Demo data
Synthetic only. Never copy rows from any customer system.
- Seed script lives in `db/seed/`; run only against the new Prezo database.
- Size: about 40 doctors across 2 specialties, 6 reps, 2 managers, 1 head, 3 months of visits.
- Names are made up with the `Dr. NAME` format. Phones are fake (`90000 0xxxx`).
- Add realistic notes in Tamil, Malayalam, Hindi and English, including a few signals (new clinic, conference, birthday, interests).
- Divisions: Alpha, Beta. Headquarters: use real city names only as places, never real people.
- Include at least 2 age bands and mixed interests (cricket, tech, travel, temples).
