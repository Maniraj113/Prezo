// Checks that your Gemini key can run live voice, and lists the Live models it can use.
// Usage:  npm run prezo:live:check
// Needs GEMINI_API_KEY (an AI Studio key) in services/prezo-ai/.env or in the environment. Prints no secrets.
import fs from 'node:fs'

function readKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY
  try {
    for (const line of fs.readFileSync('services/prezo-ai/.env', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.*)\s*$/)
      if (m && !line.trim().startsWith('#')) return m[1].replace(/^['"]|['"]$/g, '')
    }
  } catch { /* no .env */ }
  return ''
}

const key = readKey()
if (!key) { console.error('No GEMINI_API_KEY found. Put an AI Studio key in services/prezo-ai/.env (see .env.example).'); process.exit(1) }
const H = { 'x-goog-api-key': key, 'Content-Type': 'application/json' }
const BASE = 'https://generativelanguage.googleapis.com'

let models = []
try {
  let token = ''
  do {
    const r = await fetch(`${BASE}/v1beta/models?pageSize=200${token ? `&pageToken=${token}` : ''}`, { headers: H, signal: AbortSignal.timeout(20000) })
    if (!r.ok) { console.error(`Listing models failed: HTTP ${r.status}. ${(await r.text()).slice(0, 200)}`); process.exit(1) }
    const j = await r.json()
    models.push(...(j.models ?? [])); token = j.nextPageToken ?? ''
  } while (token)
} catch (e) { console.error(`Cannot reach Google: ${e.message}`); process.exit(1) }

const live = models.filter((m) => (m.supportedGenerationMethods ?? []).includes('bidiGenerateContent')).map((m) => m.name.replace(/^models\//, ''))
console.log(`Models your key can use for live voice (${live.length}):`)
for (const m of live) console.log(`  ${m}`)
if (!live.length) console.log('  none found: live voice may not be enabled for this key or project.')
console.log('\nSet the one you want in services/prezo-ai/.env:  GEMINI_LIVE_MODEL=<name above>')

// Can this key mint a single-use browser token? (The app does exactly this for every conversation.)
const now = Date.now()
const t = await fetch(`${BASE}/v1alpha/auth_tokens`, {
  method: 'POST', headers: H, signal: AbortSignal.timeout(20000),
  body: JSON.stringify({ uses: 1, expireTime: new Date(now + 5 * 60_000).toISOString(), newSessionExpireTime: new Date(now + 60_000).toISOString() }),
})
console.log(t.ok ? '\nToken check: OK (this key can create live voice tokens).' : `\nToken check FAILED: HTTP ${t.status}. ${(await t.text()).slice(0, 200)}`)
process.exit(t.ok && live.length ? 0 : 1)
