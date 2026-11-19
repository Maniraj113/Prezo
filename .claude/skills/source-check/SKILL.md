---
name: source-check
description: Verify every link and claim on a talk card before it is shown. Use after generating cards or when adding a content source.
---
# Source check
No source, no card.
1. Each item has `source_url`. Missing: drop the item.
2. Academic items: the URL must resolve (HTTP 200) and, for PubMed, the PMID must exist (use the NCBI E-utilities API). Quote only what the abstract says.
3. Government or regulation items: official domain only; add "verify with the authority"; no legal advice.
4. Trend items: use grounded search results with their citations; skip anything unsourced.
5. Never write a study title, author, number or law the source does not contain.
6. Keep a small eval set in `src/ai/evals/` (20 made-up doctors). Report: cards with a valid link / total, and any invented citation (must be zero).
