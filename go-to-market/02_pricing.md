# Pricing (hypothesis, to be tested in pilots)

All figures are starting points, not facts. Competing Indian SFA tools were seen listed at roughly Rs 300-450 per rep per month, so Prezo must sit well below that as an add-on.

| Plan | Per rep / month | Includes |
|---|---|---|
| Voice Log (core) | Rs 199 (test range 149-249) | Speak-your-visit in 4 languages, auto-filled notes, products, promise, next step |
| + Talk Cards (add-on) | + Rs 99 (test range 79-149) | Prepare cards, Listen, Where you left off, manager prep results |
| Pilot | Free or Rs 99 flat per rep for 30 days, 5-10 reps | Everything, success measures agreed up front |

## Unit economics (estimates; verify with Google pricing and real usage)
- Voice log: about Rs 0.25 per visit, so about Rs 40-80 per rep per month at 6-12 visits/day, 22 days. Margin on Rs 199 is roughly 60-75% before hosting.
- Talk cards in lite mode (Gemini 2.5 Flash, no per-doctor research, shared search cache by specialty/city): target well under Rs 20 per rep per month once cache hits are high. Unverified; measure in pilot.
- Full-research cards (~Rs 15 per card) are NOT offered at this price.
- Hosting (Cloud Run, AlloyDB) is a fixed cost; it needs about 40+ paying reps to cover itself. Check actual bills.

## Rules
- Annual prepay discount 15%. Minimum 10 reps after pilot.
- Never promise numbers we have not measured. Say "we will measure notes completed per visit during the pilot".
