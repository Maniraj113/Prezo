// One command to find out whether the live voice demo will work BEFORE you record it.
// Usage:  npm run prezo:demo:preflight           (app on http://localhost:3000)
//         PREZO_APP_URL=https://your-app.run.app npm run prezo:demo:preflight
// Uses PREZO_AI_URL / PREZO_AI_TOKEN from .env.local or the environment. Prints no secrets.
import { loadEnvFile } from './lib/prezo_db_config.mjs'

loadEnvFile('.env.local')
const APP = (process.env.PREZO_APP_URL || 'http://localhost:3000').replace(/\/$/, '')
const AI = (process.env.PREZO_AI_URL || 'https://prezo-ai-1093797978925.asia-south1.run.app').replace(/\/$/, '')
const AI_TOKEN = process.env.PREZO_AI_TOKEN || ''
const isLocal = (u) => /\/\/(localhost|127\.0\.0\.1)/.test(u)

const results = []
const add = (level, name, detail = '', fix = '') => { results.push({ level, name, detail, fix }); console.log(`${{ PASS: 'PASS', WARN: 'WARN', FAIL: 'FAIL' }[level]}  ${name}${detail ? `: ${detail}` : ''}${fix ? `\n      fix: ${fix}` : ''}`) }

async function http(url, init = {}) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000), redirect: 'manual' })
    const text = await r.text()
    let json = null; try { json = JSON.parse(text) } catch { /* not JSON */ }
    return { status: r.status, text, json }
  } catch (e) { return { error: e.message } }
}
const auth = AI_TOKEN ? { Authorization: `Bearer ${AI_TOKEN}` } : {}

console.log(`App: ${APP}\nAI service: ${AI}\n`)

// 1. AI service up, in live mode
const health = await http(`${AI}/health`)
if (health.error) add('FAIL', 'AI service reachable', health.error, 'Start it (npm run prezo:ai:dev) or check PREZO_AI_URL.')
else if (health.status !== 200) add('FAIL', 'AI service reachable', `HTTP ${health.status}`)
else if (health.json?.mode !== 'live') add('FAIL', 'AI service in live mode', `mode=${health.json?.mode}`, 'Set AI_MODE=live and GEMINI_API_KEY on the AI service. Demo mode cannot talk.')
else add('PASS', 'AI service reachable, live mode', `model=${health.json?.model}`)

// 2. It can create a live voice token (needs an AI Studio key)
const tok = await http(`${AI}/v1/live:token`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth }, body: '{}' })
if (tok.error) add('FAIL', 'AI service creates a live voice token', tok.error)
else if (tok.status === 401) add('FAIL', 'AI service creates a live voice token', 'HTTP 401', 'The service has a token set: put the same value in PREZO_AI_TOKEN for the app and this check.')
else if (tok.status === 404) add('FAIL', 'AI service creates a live voice token', 'route not found', 'The deployed AI service is an old version. Redeploy it (see docs/submission/Prototype_and_Video_Guide.md).')
else if (tok.status !== 200 || !String(tok.json?.token ?? '').startsWith('auth_tokens/')) add('FAIL', 'AI service creates a live voice token', `HTTP ${tok.status} ${tok.json?.error?.message ?? ''}`.trim(), 'Set GEMINI_API_KEY (AI Studio) on the AI service, then run npm run prezo:live:check.')
else add('PASS', 'AI service creates a live voice token', `model=${tok.json.model}`)

// 3. The AI service must not hand out tokens to strangers
if (!isLocal(AI)) {
  const open = await http(`${AI}/v1/live:token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  if (open.status === 200) add('FAIL', 'AI service is protected from strangers', 'anyone can create live voice tokens on your key', 'Set AI_SERVICE_TOKEN on the AI service and the same value as PREZO_AI_TOKEN on the app.')
  else if (open.status === 401) add('PASS', 'AI service is protected from strangers')
  else add('WARN', 'AI service access check', `unexpected HTTP ${open.status ?? open.error}`)
}

// 4. The app is up and has data
const home = await http(`${APP}/prezo`)
if (home.error) add('FAIL', 'App reachable', home.error, 'Start it (npm run dev) or set PREZO_APP_URL.')
else if (home.status !== 200) add('FAIL', 'App reachable', `HTTP ${home.status}`)
else if (/Database not reachable/.test(home.text)) add('FAIL', 'App can read the database', 'database not reachable', 'Check DATABASE_URL and run npm run prezo:db:load on a local copy.')
else {
  const m = home.text.match(/\/prezo\/today\?rep=([A-Za-z0-9_-]+)/)
  if (!m) add('FAIL', 'App has demo reps', 'no rep found on /prezo', 'Load the demo data: npm run prezo:db:load (local database only).')
  else {
    add('PASS', 'App reachable, demo reps found')
    // 5. The live voice screen opens for a real doctor
    const today = await http(`${APP}/prezo/today?rep=${m[1]}`)
    const d = today.text?.match(/\/prezo\/card\/([0-9a-f-]{36})\?rep=/)
    if (!d) add('FAIL', 'Live voice screen', 'no doctor planned for the first rep', 'Pick a rep with a plan, or reload the demo data.')
    else {
      const live = await http(`${APP}/prezo/live?rep=${m[1]}&doctor=${d[1]}`)
      if (live.status === 200 && /Start talking/.test(live.text)) add('PASS', 'Live voice screen opens', `rep ${m[1]}, doctor ${d[1].slice(0, 8)}…`)
      else add('FAIL', 'Live voice screen opens', `HTTP ${live.status ?? live.error}`)
    }
  }
}

// 6. The app's own token route reaches the AI service
const appTok = await http(`${APP}/api/prezo/live/token`, { method: 'POST' })
if (appTok.error) add('FAIL', 'App creates a live voice token', appTok.error)
else if (appTok.status === 200 && String(appTok.json?.token ?? '').startsWith('auth_tokens/')) add('PASS', 'App creates a live voice token', 'browser can start a conversation')
else add('FAIL', 'App creates a live voice token', `HTTP ${appTok.status} ${appTok.json?.error ?? ''}`.trim(), 'Check PREZO_AI_URL and PREZO_AI_TOKEN in the app settings.')

// 7. Things only a person can check
console.log('\nBy hand before recording: use https or localhost (the browser blocks the microphone otherwise), wear a headset, and say hello once to hear the reply.')
const fails = results.filter((r) => r.level === 'FAIL').length, warns = results.filter((r) => r.level === 'WARN').length
console.log(`\n${fails ? `NOT READY: ${fails} problem${fails > 1 ? 's' : ''}.` : 'READY for a test conversation.'}${warns ? ` ${warns} warning(s).` : ''}`)
process.exit(fails ? 1 : 0)
