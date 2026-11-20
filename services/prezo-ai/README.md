# Prezo AI service

Standalone, stateless service. A host app sends a **context pack** (de-identified facts about the doctors a rep will visit) and gets back **talk cards**. No database, no sessions, no import from any app.

## Run
```bash
npm install
cp .env.example .env     # AI_MODE=mock needs no network or key
npm run dev              # http://localhost:8787
npm test
```

## API
| Call | Purpose |
|---|---|
| `GET /health` | status, mode, model |
| `GET /v1/schema` | JSON Schema of the context pack, card and signal request |
| `POST /v1/cards:generate` | context pack (1 to 20 doctors) in; `{cards, failures, meta}` out |
| `POST /v1/signals:extract` | `{note, language?}` in; `{signals, meta}` out |

If `AI_SERVICE_TOKEN` is set, send `Authorization: Bearer <token>` (not needed for `/health`).

```bash
curl -s localhost:8787/v1/cards:generate -H 'content-type: application/json' -d '{
  "viewer": {"rep_id":"r1","language":"ta","strengths":["cricket"]},
  "date": "2026-11-20",
  "doctors": [{"doctor_id":"d1","specialty":"Paediatrics","age_band":"younger",
    "locality":{"area":"T Nagar","city":"Chennai"},"interests":["cricket"],
    "workload":"high","open_signals":[{"type":"new_clinic","detail":"Planning a new clinic"}]}]
}'
```

## How a card is built (`src/agent/agent.ts`)
1. **Score** the 5 angle types in code (`scoring.ts`): interest x rep strength x freshness x signal boost x learning.
2. **Plan** the lookups: the model proposes, code validates, a safe default is used on any problem. At most `MAX_TOOL_CALLS`.
3. **Act**: read-only tools run in parallel (`src/tools/`): PubMed, news (4 kinds), official sources.
4. **Compose**: the model writes the angles from the evidence list and returns evidence ids. **It never writes a URL**: the service attaches the source from the evidence.
5. **Check** in code: every link resolves (live mode), at least 3 different angle types, schema valid. Retry once, then return a clear failure (never a faked card).

## Modes
- `AI_MODE=mock`: deterministic, no network. Content is clearly marked `sample`. Spark lines are translated for Tamil, Malayalam, Hindi and English.
- `AI_MODE=live`: Gemini (REST, key in `GEMINI_API_KEY`, model in `GEMINI_MODEL`), PubMed E-utilities, Google Search grounding for news. Tested here with stubbed network only.

## Plugging into another app
Build the context pack from your own data (see `src/contract.ts`; the same schema is served at `/v1/schema`), call `POST /v1/cards:generate`, store the cards yourself. The service has no knowledge of your database.

## Deploy
`Dockerfile` and `cloudbuild.yaml` in this folder. Prefer Cloud Run IAM identity tokens over the shared bearer token in production.
