---
name: talk-card
description: Build or change the per-doctor talk card (angles, sources, read the room). Use when generating talk cards, changing prompts, or the card schema.
---
# Talk card (v3)
For the rep only. Nothing is ever sent to the doctor. The rep sparks curiosity; the card is their reference.

A card has 3 to 5 **different** angle types, ranked: `academic`, `personal`, `local`, `news`, `moment`.
- `news` = current local trending news, news on the doctor interests, and important health or policy news. Cited. No politics, religion disputes, crime or disasters.
- Each angle: `spark` (one curious line, rep language), `know` (2-3 plain facts), `quick` (15 seconds), `deeper`, `bring_next_time`, `source {name, url, kind}`.
- `read_the_room` (busy / relaxed / curious / low) is plain code from the doctor workload. The AI never guesses mood.

Rules:
- No source, no angle. academic, local and news need an external link. personal and moment may cite visit notes.
- The model returns evidence ids; code attaches the URL. The model never writes a URL.
- Interests guessed from age band are labelled as a guess and never stated as fact.
- No claims about our own products. No medical advice.
- At least 3 different types, or return a clear failure so the host shows its saved fallback card.

Code: `services/prezo-ai/src/agent/`, prompts in `services/prezo-ai/src/prompts/` (bump the version when you change them). Run `npm run prezo:ai:test` after any change.
