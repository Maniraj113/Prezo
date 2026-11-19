---
name: talk-card
description: Build the per-doctor talk card (spark line, share pack, lanes). Use when generating or changing talk cards, prompts, or their schema.
---
# Talk card
One card per doctor. The rep only sparks curiosity; the AI supplies the detail.

Output (validate with zod, version the prompt):
- `spark_line`: one curious line or question the rep can say (max 25 words), in the rep's language.
- `lanes`: up to 3 of `academic`, `interest`, `practical`. Each has `title`, `summary` (max 2 lines), `source_url`, `source_name`.
- `share_pack`: 2-line plain summary + `source_url`, in the doctor's preferred language.
- `why`: one line on why this was picked for this doctor and rep.

Picking: score = doctor interest x rep strength x freshness. Age band is only a starting guess; offer 2-3 options. Use doctor signals from notes (e.g. new clinic) first.
Avoid: politics, religion disputes, health claims, any claim about our own products beyond approved labelling.
Every item needs a real source. If none is found, drop the item. Run the `source-check` skill before showing.
