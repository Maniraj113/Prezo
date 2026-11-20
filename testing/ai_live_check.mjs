// Shows what a rep would actually read: headline, facts, the exact link, and the line to open with.
// Usage (service running):  npm run prezo:ai:check
// Live content needs services/prezo-ai/.env:  AI_MODE=live  GEMINI_API_KEY=...  GEMINI_MODEL=...
import path from 'node:path'
import fs from 'node:fs'
import { loadEnvFile } from './lib/prezo_db_config.mjs'

loadEnvFile('.env.local')
const AI = ((process.env.PREZO_AI_URL && !process.env.PREZO_AI_URL.includes('localhost') ? process.env.PREZO_AI_URL : 'https://prezo-ai-1093797978925.asia-south1.run.app')).replace(/\/$/, '')
const headers = { 'Content-Type': 'application/json', ...(process.env.PREZO_AI_TOKEN ? { Authorization: `Bearer ${process.env.PREZO_AI_TOKEN}` } : {}) }
const line = (c = '-') => c.repeat(78)

let health
try { health = await (await fetch(`${AI}/health`, { signal: AbortSignal.timeout(20000) })).json() }
catch { console.error(`Cannot reach the AI service at ${AI}. Check the URL or your internet.`); process.exit(1) }
console.log(`${line('=')}\nAI service: mode=${health.mode}  model=${health.model}\n${line('=')}`)
if (health.mode !== 'live') {
  console.log(`\nMOCK MODE: the content below is DEMO text, not real news. To see real headlines, facts and links:\n  1. Get a free key from Google AI Studio (aistudio.google.com)\n  2. In services/prezo-ai/.env set:  AI_MODE=live   GEMINI_API_KEY=<your key>   GEMINI_MODEL=<model name from AI Studio>\n  3. Restart the service, then run this check again.\n`)
}

const packFile = path.join('services', 'prezo-ai', 'sample_context_pack.json')
const pack = JSON.parse(fs.readFileSync(packFile, 'utf8'))
const t0 = Date.now()
const res = await fetch(`${AI}/v1/cards:generate`, { method: 'POST', headers, body: JSON.stringify(pack), signal: AbortSignal.timeout(150000) })
if (!res.ok) { console.error(`Service answered ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1) }
const out = await res.json()
console.log(`Built ${out.cards.length} card(s) in ${((Date.now() - t0) / 1000).toFixed(1)}s. Failures: ${out.failures.length ? JSON.stringify(out.failures) : 'none'}\n`)

for (const c of out.cards) {
  console.log(`${line('=')}\nDOCTOR ${c.doctor_id}   (rep language: ${c.spark_language})\n${line('=')}`)
  for (const a of c.angles) {
    console.log(`\n[${a.type.toUpperCase()}]${a.sample ? '  (demo)' : ''}`)
    console.log(`  HEADLINE : ${a.headline}`)
    a.know.forEach((k, i) => console.log(`  FACT ${i + 1}   : ${k}`))
    console.log(`  LINK     : ${a.source.url ?? `(${a.source.name})`}${a.published ? `   [${a.published}]` : ''}`)
    console.log(`  OPEN WITH: ${a.spark}`)
  }
  if (c.meta.warnings.length) console.log(`\n  WARNINGS: ${c.meta.warnings.join(' | ')}`)
}
console.log(`\n${line()}\nWhat to check: is each HEADLINE a real, current story or paper? Do the FACTS match the page behind LINK? Is OPEN WITH in the rep's language and about that story?`)
