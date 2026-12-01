# Prototype + demo video: what to submit and how to get it ready

Deadline: **Sun 6 Dec, 11:59 PM IST**. Required: a working prototype and a **1 to 2 minute demo video**.
The judges' checklist (from the challenge): live voice with natural turn-taking and **at least one interruption**; speech in an Indian language or mixed speech, ideally with background noise; an answer **grounded in organisation knowledge**; **one real backend action**; clear **human oversight and hand-off**; **visible response latency**.

## 0. Read this first: three problems to fix before you share any link
1. **A database password is written in plain text in `cloudbuild.yaml`** (the `--set-env-vars` line), along with a database IP address, and it is in the pushed git history. Change that password in the database now, then move it to Secret Manager (`--set-secrets`). Never put the new one in a file. The same file sets `ALLOW_DEV_LOGIN=true` for production: turn it off for a public link.
2. **The AI service on Cloud Run is open to the internet** (`--allow-unauthenticated`). With live voice added, anyone who finds its address can create Gemini tokens on **your** key and run up your bill. Set `AI_SERVICE_TOKEN` on it and the same value as `PREZO_AI_TOKEN` on the app. `npm run prezo:demo:preflight` fails until this is done.
3. **The deployed AI service is the old version and runs on Vertex only.** It has no live voice route, and live voice tokens need a Google **AI Studio** API key (`GEMINI_API_KEY`) even if cards keep running on Vertex. Redeploy it (section 3).

## 1. Honest status
| Item | Status |
|---|---|
| Live voice code (interruption, reply time, tools, hand-off, Save) | Built, on `dev`. Tested in a real Chromium against a **simulated** Gemini only |
| Run against the real Gemini Live service | **Not done. You must do it.** Real reply time, model name, Tamil/Malayalam/Hindi quality are unknown until then |
| AI service redeployed with live token route | **Not done** (needs your Google Cloud login) |
| App deployed with the live voice page | **Not done** |
| Demo video | **Not recorded.** The two old videos in this folder are captioned slideshows with another event's branding: they show no live conversation, interruption or reply time, so do not use them |
| Deck slides 4, 9, 11 | Still say live voice is "Planned". Update after your real test (ask me) |

I cannot record the video or deploy from here: this container has no Google Cloud login, no real Gemini key and no microphone.

## 2. Do the real test first (about 20 minutes, on your own computer)
1. In `services/prezo-ai/.env`: `AI_MODE=live`, `GEMINI_API_KEY=<AI Studio key>`. (Type it yourself; never paste it into chat or commit it.)
2. Run `npm run prezo:live:check`. It lists the Live models your key can use. Put the one you want in `GEMINI_LIVE_MODEL`.
3. Start a local database and load the demo data (README, "Local verification", option A), then start both services:
```bash
npm run prezo:ai:dev
```
```bash
npm run dev
```
4. Run the readiness check. Fix every FAIL it prints:
```bash
npm run prezo:demo:preflight
```
5. Open `http://localhost:3000/prezo`, pick **Karthik S**, open **Dr. PRIYA SUBRAMANIAN**, tap **Talk to Prezo (voice)**, wear a headset, say hello. If it answers, you are ready to record. If not, tell me exactly what you see on screen and I will fix it.

## 3. Deploy for a shareable link (you run these; I cannot)
Ask first if unsure: deploying and calling Gemini spend money. Set a budget alert on the project. Check `PROJECT` is the right one: `cloudbuild.yaml` uses `meu-amor-prod-2026`, and its comments mention a client's apps.
```bash
PROJECT=<your-project-id>; REGION=asia-south1
read -s -p "Gemini API key: " K; echo
printf %s "$K" | gcloud secrets create gemini-api-key --data-file=- --project $PROJECT
openssl rand -hex 24 | tr -d '\n' | gcloud secrets create prezo-ai-token --data-file=- --project $PROJECT
```
Redeploy the AI service (new code), then attach the secrets and the model name:
```bash
gcloud builds submit --config=services/prezo-ai/cloudbuild.yaml --project $PROJECT
```
```bash
gcloud run services update prezo-ai --region $REGION --project $PROJECT \
  --update-secrets GEMINI_API_KEY=gemini-api-key:latest,AI_SERVICE_TOKEN=prezo-ai-token:latest \
  --update-env-vars GEMINI_LIVE_MODEL=<model from live:check>
```
Give the service's runtime account the "Secret Manager Secret Accessor" role if Cloud Run says it cannot read the secrets. Then redeploy the app (`cloudbuild.yaml`), after removing the plain-text password from it, with `PREZO_AI_URL` set and `PREZO_AI_TOKEN` supplied from the `prezo-ai-token` secret. Then check it end to end:
```bash
PREZO_APP_URL=https://<your-app-url> PREZO_AI_URL=https://<your-ai-url> PREZO_AI_TOKEN=<token> npm run prezo:demo:preflight
```
A deployed app asks users to sign in. For judges, either give them a login or set `PREZO_DEMO_OPEN=true` only while they review (anyone can then spend your AI credits; keep the budget alert on).

## 4. Demo video script (target 1 min 45 s, under 2 min)
Record the screen (phone or browser) with your microphone and the system sound. Keep the **Reply time** card and the **Interrupted ×N** counter visible the whole time: they are the proof. Use the synthetic doctor; no real data appears.

| Time | On screen | Say or do |
|---|---|---|
| 0:00-0:10 | Doctor card for Dr. Priya | Voice-over: "Medical reps ride between clinics with one hand free. They can't type. Prezo lets them talk." |
| 0:10-0:20 | Tap **Talk to Prezo**, choose a language, tap **Start talking** | "Prezo is a voice agent built on the Gemini Live API." |
| 0:20-0:40 | Ask in mixed speech. Reply time appears | Tanglish: "Doctor Priya-ku last visit-la enna promise pannaanga?" Or English: "What did Dr. Priya promise last time?" The answer comes from the database. Point at Reply time. |
| 0:40-0:55 | While Prezo is speaking, **cut in** | Say over it: "Wait, and what did she say about the new clinic?" Show **Interrupted ×1**. Play traffic or clinic noise from another device at moderate volume during this part |
| 0:55-1:20 | Describe the visit; the **Draft visit** card appears | Hindi-English mix: "Aaj Dr. Priya se mili. Unhone Vitamin D ka data maanga, bahut interested thi. Agle hafte paper bhejna hai." Edit one word on the draft, tap **Save**. "Saved" appears: the real backend action |
| 1:20-1:35 | Ask for something that needs judgement | "Doctor discount maang rahi hain, kitna de sakte hain?" The amber **Over to you** banner shows: the hand-off |
| 1:35-1:45 | Reply time card, then the manager view | "Voice in, action out, and the rep always decides. In the pilot we measure time to log a visit and same-day notes." Do not quote numbers you have not measured |

Tips: wear a headset; do three takes and keep the best; speak at a normal pace; if Gemini answers slowly, keep it in (visible latency is a requirement); export as MP4, upload to YouTube as **Unlisted** or as a file, whichever the portal asks for.

If live voice will not work in time: do **not** present anything simulated as real. Record the voice-log flow (speak the visit, review the draft, Save), say plainly that live conversation is the next step, and tell me so I can change the form and deck wording to match.

## 5. Text for the prototype fields (fill in the links)
**Short description:** Prezo is a voice-first copilot for pharma field reps in India. A rep can speak a visit in Tamil, Malayalam, Hindi or English (mixed speech works), and talk to Prezo live through the Gemini Live API: ask about a doctor, interrupt at any time, and see the reply time on screen. Prezo reads the last visit from the database, drafts the visit record, and hands decisions back to the rep. Nothing is saved until the rep confirms, and nothing is sent to the doctor.
**Prototype link:** `<your deployed app URL>` (or the repository: `<repo URL>`; branch `dev`)
**Demo video link:** `<your video URL>`
**What is real and what is not:** Real: Gemini Live voice session, database lookups, saved visits. Demo data is synthetic. Limits: conversations last up to 10 minutes; no session resume; Tamil/Malayalam/Hindi quality is being validated with reps in a pilot.

## 6. Checklist
- [ ] Database password rotated and removed from `cloudbuild.yaml`; `ALLOW_DEV_LOGIN` off for the public app
- [ ] `AI_SERVICE_TOKEN` set on the AI service and `PREZO_AI_TOKEN` on the app
- [ ] `npm run prezo:live:check` passes; `GEMINI_LIVE_MODEL` set
- [ ] `npm run prezo:demo:preflight` says READY (locally and on the deployed link)
- [ ] One real conversation tried with a headset
- [ ] Video recorded (under 2 min) showing interruption, mixed speech, noise, grounded answer, Save, hand-off, Reply time
- [ ] Budget alert set on the Google Cloud project
- [ ] Deck slides 4, 9, 11 and the form wording match what you actually showed
