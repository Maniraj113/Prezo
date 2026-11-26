# Form answers (limit 1024 characters each)

## What is your Idea about? (Explain your solution)

Prezo is a voice-first AI copilot for pharma field reps in India. Before each doctor visit it prepares a private talk card: a real headline, key facts, the exact source link and an opening line, in Tamil, Malayalam, Hindi or English, and Gemini can read it aloud to the rep's headset. After the visit the rep just speaks, even mixing languages, and Gemini turns the audio into notes, products discussed, the doctor's promise and the next step. The rep can also talk to Prezo live through the Gemini Live API: ask about a doctor, interrupt at any time, and see the reply time on screen. Prezo looks up the last visit from the database, drafts the visit record, and hands decisions back to the rep. Nothing is saved until the rep confirms, and nothing is sent to the doctor.

(772/1024)

## What problem are you trying to solve?

Reps spend the day on the road, between clinics, with one hand free. Typing visit notes is slow, so data is entered late or skipped, and managers see a thin record. Reps also walk into a doctor's room with a product pitch and nothing relevant to say, so doctors tune out. Most field software expects typing in English, but reps think and speak in Tamil, Malayalam or Hindi mixed with English. Prezo removes the typing and the preparation burden: the rep speaks, the AI drafts the record, and the human stays in control.

(519/1024)

## Technology Stack being used

Gemini on Vertex AI (Gemini Flash; 2.5 Flash default, set in config) for audio understanding, text generation and Google Search grounding; Gemini speech (TTS) to read cards aloud; Gemini Live API for the interruptible voice session (browser WebSocket, single-use token created by our AI service). Next.js (App Router), React, TypeScript; a separate stateless Fastify AI service on Cloud Run; AlloyDB for PostgreSQL; Cloud Build; Secret Manager and IAM. Zod validates every request and model output (retry once, then a sample card). PubMed E-utilities and a link checker keep every talk-card angle sourced. Vitest and Playwright for tests. Synthetic data only.

(659/1024)

## Impact of your solution

Target outcomes, to be measured in a 30-day pilot with pharma field teams in India (not yet claimed): less time to log a visit by voice than by typing; more visits with notes, products and next step filled; reps using talk cards, with doctor response tracked per angle; reply time of the live voice agent shown on screen; and one consistent quality of preparation for new and senior reps, in four languages. Commercial model: a per-rep, per-month subscription (Core and Pro plans) priced to cover Google AI, cloud and support cost with a healthy margin; unit economics tracked as cost per logged visit and per live conversation minute from real Google bills. India first (Tamil Nadu and Kerala, then Hindi belt).

(712/1024)

## Upload your Idea Submission Deck

Upload `docs/submission/Prezo_Voice_Agent_Idea_Deck.pdf` (PDF, under 5 MB).

## Should this attempt of your submission taken forward for evaluation?

Yes
