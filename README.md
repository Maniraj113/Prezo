# Prezo

AI that prepares a medical rep before each doctor visit. For each doctor it builds a talk card with up to 5 angles (academic, personal, local, news, their moment). **Each angle gives the rep real information first**: the exact headline (what actually happened, or the paper's finding), 3 to 4 concrete facts, and the **exact link** to the article or paper. Only then comes the line to open with, which mentions that specific story. The card is for the rep only: nothing is sent to the doctor.

**Where the card lives in the existing app** (no separate app to open):
- **My Doctors:** every doctor card has an amber **Prep** button next to **Log**. It opens the doctor's profile on the **PREP (AI)** tab.
- **Doctor 360** (the pop-up and the full page): a **PREP (AI)** tab beside Overview, Activity and Sales.
- **Daily Planner:** a **Prep** button on each planned doctor.
- **Today's prep** (sidebar): your doctors for today, each opening its card inline.

`/prezo` is only a standalone demo view of the same card. **Sign-in:** in a deployed app (production) the card pages and API need a signed-in user, so nobody can spend AI credits anonymously. Set `PREZO_DEMO_OPEN=true` only for a deliberate public demo.

Built for the Google Startup Buildathon India 2026. Plan and architecture: `docs/plan/` and `docs/architecture/` (HTML and PDF).

## How it is built
| Part | Where | What it is |
|---|---|---|
| **AI service** | `services/prezo-ai/` | Standalone and stateless. Own package, port (8787), Dockerfile. No database. Context pack in, cards out. Mock mode (no network) and live mode (Gemini, PubMed, Google Search grounding). |
| **Host app** | `src/` | Next.js. The card is built into the existing Doctor 360 page and Daily Planner (`src/components/prezo/`); `/prezo` is a standalone view. Owns the data and calls the service over HTTP (`src/lib/prezo/`). |
| **Database** | `db/alloydb/` | 10 tables, synthetic data, plain PostgreSQL (AlloyDB or local). |

The older Meu Amor screens under `/dashboard` are still in this repo but are not used by Prezo.

## Local verification (about 10 minutes)
Needs Node 20+, and a PostgreSQL database. No Google account, key or internet is needed: the AI service starts in mock mode.

**Which database? Pick one.**
- **A. Local Postgres (recommended for the first check).** Isolated: nothing in the cloud is touched, and `npm run prezo:db:load` is safe because it only resets your local copy.
- **B. The existing AlloyDB.** Only the Prezo screens and the AI service are needed to see the cards. **Do not run `npm run prezo:db:load` on it**: it drops and recreates the Prezo tables and would erase the extra columns added for the old dashboard. Put the connection string in `.env.local` and use `node testing/apply_sql.mjs <file.sql>` for database fixes.

**1. A database** (option A, skip for option B):
```bash
docker run --name prezo-pg -e POSTGRES_PASSWORD=prezo -e POSTGRES_DB=prezo -p 5432:5432 -d postgres:16
```

**2. Settings.** Copy `.env.example` to `.env.local` (Windows: `copy .env.example .env.local`) and set:
```
DATABASE_URL=postgres://postgres:prezo@localhost:5432/prezo
```
For AlloyDB with a public IP use its connection string and set `PGSSL=true`.

**3. Install and load the demo data** (this drops and recreates the Prezo tables, synthetic data only):
```bash
npm ci
npm run prezo:ai:install
npm run prezo:db:load
```

**Windows shortcut for steps 4 and 5:** double-click or run `scripts\run_local.bat`. It starts the AI service only if port 8787 is free, starts the app, and opens http://localhost:3000/prezo.

**4. Start the AI service** (terminal 1, leave it running):
```bash
npm run prezo:ai:dev
```

**5. Start the app** (terminal 2):
```bash
npm run dev
```

**6. Run the automated check** (terminal 3). It tests the database, the service and the app, and prints PASS or FAIL for each:
```bash
npm run prezo:verify
```
Add `-- --write` to also save one test visit through the app (adds one row to the demo database): `npm run prezo:verify -- --write`.

**7. Try it by hand** at http://localhost:3000/prezo (best on a phone-sized window):
1. Pick **Karthik S**. You see 5 planned doctors. **Vignesh Rajan** shows "On leave".
2. Open **Dr. PRIYA SUBRAMANIAN**. You see a card with **5 angles**: their moment, personal, academic, local, news. Each shows a headline, facts, a "Read it" link, and an "Open with" box. In mock mode the content is marked **demo** (see Live mode below for real content).
   In the existing app, open the same doctor's **Doctor 360** page (talk card panel at the top) or press **Prep** on the Daily Planner roster.
3. Tap **Busy**: everything but the top angle dims and you see the "one quick spark" advice. Tap **Relaxed**: the top two angles switch to **Deeper**.
4. Tap **Know: facts** on any angle. Tap **Regenerate**: the card is rebuilt by the AI service (the banner says `generated`).
5. Tap **After the visit**. Choose angles used, the doctor's response, how busy the clinic was, and type: `Planning a new clinic. Likes cricket.` Tap **Save**. The screen shows the facts the AI found in your note. Open the same doctor again: they now shape the card.
6. Open **Manager view** from the home screen: angles used and engagement, commitment rate, open signals, stalled doctors.
7. Stop the AI service (Ctrl+C in terminal 1) and open a doctor with a saved card: you get the saved fallback card and a banner. Nothing crashes.

**Tests** (all run offline):
```bash
npm run typecheck        # app
npm test                 # app: 266 tests
npm run prezo:ai:test    # AI service: 44 tests
```

## Live voice (talk to Prezo)
Tap **Talk to Prezo (voice)** on a doctor's card (or open `/prezo/live`). A hands-free, interruptible conversation with Gemini Live in Tamil, Malayalam, Hindi or English; it looks up the doctor's last visit, drafts the visit for the rep to confirm, and hands off to the rep when judgement is needed. Needs `AI_MODE=live` and an AI Studio key. Check your key and pick the model with `npm run prezo:live:check`. Details, files, demo script and what is not yet tested against the real service: `docs/live-voice.md`.

## Public website (separate from product)
The public marketing website lives in its own standalone static directory [`website/`](website/index.html) (for Netlify / custom domain deployment) so marketing pages and the product app never mix. The product app (`/` -> `/login` -> `/dashboard`) only exposes the public ingestion endpoints (`/api/site/pilot` and `/api/site/track`) with CORS support, and displays captured leads, UTM attribution, and visitor engagement inside the protected **Website & Leads** screen (`/dashboard/admin/leads`).

Pricing on the website lists Core (Rs 799) and Pro (Rs 1,499) from `docs/unit-economics.md`. Demo screens are synthetic; do not add unverified customer logos, testimonials, or unmeasured claims.

To enable full lead + visitor tracking on the database, run once:
```bash
node testing/apply_sql.mjs db/alloydb/07_site_leads.sql db/alloydb/08_site_tracking.sql
```

## Troubleshooting
- **Pages show errors like `Cannot find module ... [turbopack]_runtime.js` or `ENOENT ... .next`:** two dev servers overlapped. Stop every `npm run dev`, delete the `.next` folder, start one again.
- **`npm install` fails with `Cannot read properties of null (reading 'edgesOut')`:** the service folder already has an `.npmrc` that avoids this. Run installs from the repo root with `npm run prezo:ai:install`.
- **"Database not reachable":** check `DATABASE_URL` in `.env.local` and that the data was loaded (`npm run prezo:db:load`).
- **Card banner says "AI service unavailable":** start the service (`npm run prezo:ai:dev`). The app keeps working and shows the saved card meanwhile.

## Live mode: real headlines, real facts, exact links
Mock mode cannot know real news, so its cards are labelled **demo**. To see what a rep would really get:
Pick one way to reach Gemini. Both are set in `services/prezo-ai/.env` (copy from `.env.example`).

**Option A: Google AI Studio key.** Get a key at aistudio.google.com. The Gemini API billing there is **prepaid**: the key only works while the project has credit (a balance of ₹0.00 gives "HTTP 402: prepayment credits depleted").
```
AI_MODE=live
GEMINI_API_KEY=<your key>
GEMINI_MODEL=gemini-2.5-flash
```

**Option B: Vertex AI with your Google sign-in (Google Cloud credits pay; no API key).** Use this if you have Cloud credits on your billing account.
```bash
gcloud auth login
gcloud config set project <project-id-linked-to-the-credits>
gcloud services enable aiplatform.googleapis.com
```
```
AI_MODE=live
GEMINI_BACKEND=vertex
GOOGLE_CLOUD_PROJECT=<project-id>
GOOGLE_CLOUD_LOCATION=us-central1
GEMINI_MODEL=gemini-2.5-flash
```
The service reads your `gcloud` sign-in (or the Cloud Run service account when deployed). Check that the project has billing linked, and that the model is offered in that location.

Then:
3. Restart the AI service (close its window, run `scripts\run_local.bat` again).
4. See the real output in plain text:
   ```bash
   npm run prezo:ai:check
   ```
   It prints, for each angle, the **headline**, the **facts**, the **exact link**, and the **opening line**. Check: is the headline a real, current story? Do the facts match the page behind the link? Is the opening line in the rep's language and about that story?
5. `npm run prezo:verify` now also checks that every link points to a specific article or paper (not a homepage) and that no demo content remains.
6. In the app, open a doctor's card and press **Regenerate**.

**What is and is not proven.** The live path (Gemini, PubMed, grounded news, resolving the exact article link) is tested here with a fake Gemini and fake web, so the plumbing is proven. Real quality, especially Tamil, Malayalam and Hindi, depends on Gemini and needs a real run: send the output of step 4 and the prompts in `services/prezo-ai/src/prompts/` can be tuned from it.

## Deploy
`cloudbuild.yaml` builds and deploys the host app. `services/prezo-ai/cloudbuild.yaml` deploys the AI service on its own. Both are untested in the build sandbox: set the substitutions (project, region, secrets) before use. Keep secrets in Secret Manager.

## Database
- `db/alloydb/01_schema.sql`, `02_seed.sql` (generated by `node db/seed/generate_seed.mjs`), `03_verify.sql`, `00_reset.sql`.
- `db/schema.sql` and `db/migrations/` are the full Supabase schema of the original app, kept for reference.

© 2026 Tetraedge Tech. All rights reserved.
