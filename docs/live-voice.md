# Live voice agent (Gemini Live API)

Reference for the live, interruptible voice conversation added for the Built With Gemini hackathon (challenge: Customer & Frontline Voice Agents). Open it at `/prezo/live?rep=<emp_code>&doctor=<doctor_id>`, or tap **Talk to Prezo (voice)** on any doctor's card.

## What it does
The rep talks to Prezo about one doctor, hands-free, in Tamil, Malayalam, Hindi or English (mixed speech is fine). Prezo answers by voice and the rep can interrupt at any time. During the conversation Prezo can:
1. **Look up** the doctor's last visits, open promise and recent sales (`get_last_visit`, from the app's own database, never from the model's memory).
2. **Draft a visit** on screen (`draft_visit`). Nothing is saved. The rep edits, then taps **Save**, which uses the existing `/api/prezo/feedback` path.
3. **Hand off** to the rep (`hand_off_to_rep`) for price, discount, samples, medical advice, a complaint, or when unsure. An amber "Over to you" banner shows.

The screen always shows: status, a mic level bar, `Interrupted xN`, and **Reply time** (last and typical).

## How it works
```
Rep phone (browser)                         Prezo AI service (Cloud Run)         Google
 1. POST /api/prezo/live/token  ──────────►  POST /v1/live:token  ───────────►  v1alpha/auth_tokens  (API key stays here)
 2. ◄── single-use token (auth_tokens/...)  ◄──────────────────────────────────  token, 10 min life, 1 use, 60 s to start
 3. Browser opens a WebSocket straight to Gemini Live with the token (audio does not pass through our servers)
 4. mic (16 kHz PCM) ──► Gemini Live ──► reply audio (24 kHz PCM) ──► speaker
    Gemini ──► toolCall (get_last_visit / draft_visit / hand_off_to_rep) ──► browser runs it ──► toolResponse
```
- **Interruption (barge-in):** Gemini's `START_OF_ACTIVITY_INTERRUPTS` is on. When the rep speaks over Prezo, Gemini sends `interrupted`; the browser stops all queued audio at once and counts it.
- **Reply time:** measured in the browser from the end of the rep's last word (local speech detector with an adaptive noise floor, so a noisy street is not counted as speech) to the first reply audio. It includes Gemini's own end-of-speech wait and any tool call.
- **Noise:** the browser's echo cancellation, noise suppression and auto gain are on. Use a headset.
- **Security:** the Gemini API key lives only in `services/prezo-ai` (`GEMINI_API_KEY`). The browser only gets a one-use token. Page and token route need a signed-in user in production (`authorizeUser`).

## Files
| Part | File |
|---|---|
| Token minting (AI service) | `services/prezo-ai/src/liveToken.ts`, route `POST /v1/live:token` in `src/server.ts`, `liveModel` in `src/config.ts` |
| Host token route and client | `src/app/api/prezo/live/token/route.ts`, `createLiveToken` in `src/lib/prezo/aiClient.ts` |
| Browser controller | `src/lib/prezo/live/session.ts` (mic, WebSocket, playback, tools) |
| Tested logic | `src/lib/prezo/live/` : `audio.ts`, `speechEnd.ts`, `latency.ts`, `player.ts`, `transcript.ts`, `tools.ts`, `prompt.ts` |
| Screen and page | `src/components/prezo/LiveAgent.tsx`, `src/app/prezo/live/page.tsx` |
| Mic worklet | `public/prezo-mic-worklet.js` |
| Model check | `npm run prezo:live:check` (`testing/live_check.mjs`) |

## Set up (once)
1. `services/prezo-ai/.env`: `AI_MODE=live`, `GEMINI_API_KEY=<AI Studio key>`. Live voice tokens come from the Gemini Developer API, so they need an **AI Studio** key even if cards and notes run on Vertex (`GEMINI_BACKEND=vertex`); then the key is used only for live voice. If the service is reachable from the internet, also set `AI_SERVICE_TOKEN` (and `PREZO_AI_TOKEN` on the app), or anyone can create tokens on your key.
2. Run `npm run prezo:live:check`. It lists the Live models your key can use and tests token creation. Put the model name in `GEMINI_LIVE_MODEL` (default in code: `gemini-3.1-flash-live-preview`, **unverified**: confirm it with the check).
3. Run `npm run prezo:demo:preflight`: it checks the AI service, the live token, the app, the database and the live screen, and says what to fix. Then start the AI service and the app as in the README, open a doctor's card, tap **Talk to Prezo (voice)**. Browsers need HTTPS or localhost for the microphone.

## Demo script (covers the hackathon list)
1. Start, say in Tamil or Tanglish: "Doctor-ku last time enna promise pannen?" The answer comes from the database (grounded).
2. **Interrupt** Prezo mid-sentence. Watch `Interrupted x1` and the audio stop.
3. Play background noise (traffic or a clinic) while you speak.
4. Describe the visit. A **draft** appears; edit, tap **Save** (real backend action; mocked data only).
5. Ask for a discount. Prezo hands off ("Over to you").
6. Point at **Reply time**.

## Tested, and not tested
**Tested here (automated):** token minting and its errors (AI service), token client, audio conversion, speech-end detection incl. a noisy room, latency maths, gapless playback and instant interrupt, transcript joining, tool validation, draft-to-save mapping, screen error states. In a real Chromium with a fake microphone and a **mocked** Gemini socket: token fetch, WebSocket URL and setup message (audio, tools, transcription, barge-in), 16 kHz mic frames, reply playback, `interrupted`, tool call and tool response, draft card, hand-off banner, Save payload, and a visible reply time.

**Not tested (needs your key and a browser):** a conversation with the real Gemini Live service. So the real reply time, the exact Live model name, Tamil/Malayalam/Hindi quality, whether the model reliably calls the tools, behaviour on a phone speaker, and Safari/iOS audio. Treat the first real run as the test and check `GEMINI_LIVE_MODEL` first.

## Known limits
- One conversation lasts at most 10 minutes (token life); tap Talk again.
- No session resumption: a dropped connection ends the conversation.
- Client keeps the model's setup (instructions, tools) in the browser, so a user with a token could change them. The token is single-use, short and only for Live; acceptable for a prototype. Lock the config on the token before real customers.
- Use when stopped, not while riding.
