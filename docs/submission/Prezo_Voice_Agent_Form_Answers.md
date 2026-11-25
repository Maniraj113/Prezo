# Form answers (limit 1024 characters each)

## Challenge

Customer & Frontline Voice Agents

(33/1024)

## What is your idea about?

Prezo is a voice-first AI copilot for pharma field reps, the frontline of a doctor-facing sales team. Before each visit it prepares a private talk card for the doctor: a real headline, key facts, an exact source link and an opening line, in Tamil, Malayalam, Hindi or English, and Gemini can read it aloud to the rep's headset. After the visit the rep simply speaks, even mixing languages, and Gemini turns the audio into notes, products discussed, the doctor's promise and the next step. The rep reviews and confirms before anything is saved. Nothing is ever sent to the doctor. Next step: a Gemini Live API session for two-way, interruptible conversation.

(657/1024)

## What problem are you trying to solve?

Reps spend the day on the road, between clinics, with one hand free. Typing visit notes is slow, so data is entered late or skipped, and managers see a thin record. Reps also walk into a doctor's room with a product pitch and nothing relevant to say, so doctors tune out. Most field software expects typing in English, but reps think and speak in Tamil, Malayalam or Hindi mixed with English. Prezo removes the typing and the preparation burden: the rep speaks, the AI drafts the record, and the human stays in control.

(519/1024)

## Technology Stack being used

Gemini on Vertex AI (Gemini Flash; 2.5 Flash default, set in config) for audio understanding, text generation and Google Search grounding; Gemini speech (TTS) to read cards aloud. Next.js (App Router), React and TypeScript for the mobile web app; a separate stateless Fastify AI service on Cloud Run; AlloyDB for PostgreSQL; Cloud Build; Secret Manager and IAM. Zod validates every request and model output (retry once, then a sample card). PubMed E-utilities and a link checker keep every talk-card angle sourced. Vitest and Playwright for tests. Synthetic data only. Planned: Gemini Live API.

(594/1024)

## Impact of your solution

Target outcomes, to be measured in a 30-day pilot with pharma field teams in India (not yet claimed): less time to log a visit by voice than by typing; more visits with notes, products and next step filled; reps using talk cards, with doctor response tracked per angle; reply time of the live voice agent shown on screen; and one consistent quality of preparation for new and senior reps, in four languages. Commercial model: a per-rep, per-month subscription, priced after the pilot so that it covers Google AI and hosting cost with a healthy margin. Unit economics tracked: cost per logged visit and per live conversation minute from real Google bills. India first (Tamil Nadu and Kerala, then Hindi belt).

(708/1024)

## Should this attempt be taken forward for evaluation?

Yes
