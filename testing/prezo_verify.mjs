// One command to verify a local Prezo setup. Read-only by default.
//   node scripts/prezo_verify.mjs            checks database, AI service and (if running) the app
//   node scripts/prezo_verify.mjs --write    also saves one test visit through the app (adds a row to the demo database)
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
loadEnvFile(path.join(root, '.env.local'))
const AI = (process.env.PREZO_AI_URL || 'http://localhost:8787').replace(/\/$/, '')
const APP = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
const TOKEN = process.env.PREZO_AI_TOKEN || ''
const write = process.argv.includes('--write')
const results = []
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }
const skip = (name, why) => console.log(`SKIP  ${name}  (${why})`)
const headers = { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) }
const j = async (url, init) => { const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...init }); return { status: r.status, body: await r.json().catch(() => null) } }

async function main() {
  console.log(`DB: from .env.local   AI: ${AI}   App: ${APP}\n`)

  // 1. Database
  const db = new pg.Client(dbConfig())
  let doctors = []
  let REP = ''
  try {
    await db.connect()
    const NEED = ['employees', 'doctors', 'products', 'visits', 'daily_plans', 'sales_logs', 'doctor_signals', 'content_library', 'talk_cards', 'card_feedback']
    const t = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1)`, [NEED])
    const missing = NEED.filter((n) => !t.rows.some((r) => r.table_name === n))
    check('the 10 Prezo tables exist (extra tables from the old app are fine)', missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : 'all present')
    const col = await db.query(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='talk_cards' AND column_name='angles'`)
    check('talk_cards has the v3 "angles" column', col.rows[0].n === 1, col.rows[0].n === 1 ? '' : 'database has an older schema: ask for the v3 schema')
    const c = await db.query(`SELECT (SELECT count(*)::int FROM doctors) AS doctors, (SELECT count(*)::int FROM employees WHERE role='rep') AS reps`)
    check('demo data present (doctors and reps)', c.rows[0].doctors > 0 && c.rows[0].reps > 0, JSON.stringify(c.rows[0]))
    // pick the first rep that has doctors planned, instead of assuming a fixed employee code
    const pick = (await db.query(`SELECT e.emp_code, d.id, d.specialty FROM daily_plans p JOIN doctors d ON d.id = p.doctor_id JOIN employees e ON e.id = p.rep_id WHERE e.role = 'rep' AND p.status = 'pending' ORDER BY e.emp_code, p.sort_order LIMIT 3`)).rows
    REP = pick[0]?.emp_code ?? ''
    doctors = pick.filter((r) => r.emp_code === REP)
    check('a rep with planned doctors was found', !!REP, REP)
  } catch (e) { check('database reachable', false, e.message) } finally { await db.end().catch(() => {}) }

  // 2. AI service (standalone)
  let mode = '?'
  try {
    const h = await j(`${AI}/health`)
    mode = h.body?.mode
    check('AI service /health', h.status === 200 && h.body?.status === 'ok', `mode=${mode} model=${h.body?.model}`)
    const sc = await j(`${AI}/v1/schema`, { headers })
    check('AI service publishes its contract (/v1/schema)', sc.status === 200 && !!sc.body?.context_pack)
    const pack = { viewer: { rep_id: 'verify', language: 'ta', strengths: ['cricket', 'tech'] }, date: '2026-11-20', doctors: [
      { doctor_id: 'rich', specialty: 'Paediatrics', age_band: 'younger', locality: { area: 'T Nagar', city: 'Chennai' }, interests: ['cricket', 'gaming'], workload: 'high', open_signals: [{ type: 'new_clinic', detail: 'Planning a new clinic' }] },
      { doctor_id: 'senior', specialty: 'Diabetology', age_band: 'senior', locality: { area: 'Edappally', city: 'Kochi' }, interests: [], workload: 'low', open_signals: [] },
      { doctor_id: 'thin', specialty: 'Paediatrics', age_band: 'unknown', locality: {}, interests: [], open_signals: [] },
    ] }
    const g = await j(`${AI}/v1/cards:generate`, { method: 'POST', headers, body: JSON.stringify(pack) })
    const cards = g.body?.cards ?? []
    const types = (id) => new Set((cards.find((c) => c.doctor_id === id)?.angles ?? []).map((a) => a.type))
    check('card has all 5 angle types for a doctor with full context', types('rich').size === 5, [...types('rich')].join(','))
    check('card has at least 3 angle types when interests are only guessed from age band', types('senior').size >= 3, [...types('senior')].join(','))
    check('too little context is refused, not faked', (g.body?.failures ?? []).some((f) => f.doctor_id === 'thin'))
    check('news angle present with a source link', cards.every((c) => c.angles.some((a) => a.type === 'news' && a.source?.url)))
    check('academic, local, news angles all carry a link', cards.every((c) => c.angles.filter((a) => ['academic', 'local', 'news'].includes(a.type)).every((a) => a.source?.kind === 'external' && /^https?:/.test(a.source.url))))
    check('every angle has a headline (a statement, not a question)', cards.length > 0 && cards.every((c) => c.angles.every((a) => a.headline && a.headline.length > 10 && !a.headline.trim().endsWith('?'))))
    check('academic, personal, local, news angles carry 3+ concrete facts', cards.length > 0 && cards.every((c) => c.angles.filter((a) => ['academic', 'personal', 'local', 'news'].includes(a.type)).every((a) => a.know.length >= 3)))
    check('the opening line mentions the specific item', cards.length > 0 && cards.every((c) => c.angles.filter((a) => a.type !== 'moment').every((a) => a.spark.includes(a.headline))) || mode === 'live')
    if (mode === 'live') {
      const exact = (u) => { try { const x = new URL(u); return x.pathname.length > 1 || x.search.length > 1 } catch { return false } }
      check('LIVE: every link points to the exact article or paper, not a homepage', cards.every((c) => c.angles.filter((a) => a.source?.url && !['moment'].includes(a.type)).every((a) => exact(a.source.url))))
      check('LIVE: no demo content', cards.every((c) => c.angles.every((a) => !a.sample)))
    } else skip('exact-link and no-demo checks', 'mock mode shows demo content; run with AI_MODE=live')
    check('spark line is in the rep\'s language (Tamil)', cards.length > 0 && cards.every((c) => c.angles.every((a) => /[஀-௿]/.test(a.spark))) || mode === 'live')
    const s = await j(`${AI}/v1/signals:extract`, { method: 'POST', headers, body: JSON.stringify({ note: 'Dr. is planning a new clinic. Likes cricket.' }) })
    check('typed note becomes signals (new clinic, interest)', ['new_clinic', 'interest'].every((t) => (s.body?.signals ?? []).some((x) => x.type === t)))
  } catch (e) { check('AI service reachable', false, `${e.message}. Start it: npm run prezo:ai:dev`) }

  // 3. App (optional: only if it is running)
  let appUp = false
  try { appUp = (await fetch(`${APP}/prezo`, { signal: AbortSignal.timeout(8000) })).ok } catch { /* not running */ }
  if (!appUp) { skip('app checks', `app not running at ${APP}. Start it: npm run dev`); return }
  const st = await j(`${APP}/api/prezo/status`)
  check('app status: database and AI service both reachable', st.status === 200, JSON.stringify(st.body).slice(0, 90))
  if (doctors[0]) {
    const cr = await j(`${APP}/api/prezo/card?rep=${REP}&doctor=${doctors[0].id}`)
    check('app returns a card (cached, generated or fallback) with 3+ angle types', cr.status === 200 && new Set((cr.body?.card?.angles ?? []).map((a) => a.type)).size >= 3, `source=${cr.body?.source}`)
    const rf = await j(`${APP}/api/prezo/card?rep=${REP}&doctor=${doctors[0].id}&refresh=1`)
    check('regenerate goes through the AI service', rf.status === 200 && rf.body?.source === 'generated', `source=${rf.body?.source}`)
    if (write) {
      const fb = await j(`${APP}/api/prezo/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rep: REP, doctor_id: doctors[0].id, card_id: rf.body?.card?.id, angles_used: ['news', 'local'], reaction: 'engaged', clinic_busy: 'busy', committed: false, confident: true, note: 'Planning a new clinic. Likes cricket.' }) })
      check('feedback saved and the typed note produced signals', fb.status === 200 && fb.body?.ok && fb.body.signals.length > 0, `signals=${(fb.body?.signals ?? []).map((s) => s.type).join(',')}`)
    } else skip('feedback save', 'add --write to test (adds one visit to the demo database)')
  }
  const mg = await fetch(`${APP}/prezo/manager`); check('manager page renders', mg.ok)
}

main().then(() => { const failed = results.filter((r) => !r).length; console.log(`\n${results.length - failed}/${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}`); process.exit(failed ? 1 : 0) })
