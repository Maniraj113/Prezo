// Live evaluation: sends each test doctor to the AI service and scores what comes back.
// Usage: AI_URL=https://… npx tsx eval/run.ts   (default: the Cloud Run service)
import { writeFileSync } from 'node:fs'
import { Card, ContextPack } from '../src/contract.js'
import { FIXTURES } from './fixtures.js'
import { scoreCard } from './relevance.js'

const URL_ = (process.env.AI_URL ?? 'https://prezo-ai-1093797978925.asia-south1.run.app').replace(/\/$/, '')
const only = process.argv[2]

async function main() {
  const rows: unknown[] = []
  let passed = 0, total = 0
  for (const f of FIXTURES.filter((x) => !only || x.id === only)) {
    const pack = ContextPack.parse({ viewer: { rep_id: 'eval', language: 'en', strengths: ['cricket'] }, date: new Date().toISOString().slice(0, 10), doctors: [f.doctor] })
    const t0 = Date.now()
    process.stdout.write(`\n${'='.repeat(78)}\n${f.label}\n${'='.repeat(78)}\n`)
    let res: { cards: unknown[]; failures: { reason: string }[] }
    try {
      const r = await fetch(`${URL_}/v1/cards:generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pack), signal: AbortSignal.timeout(150000) })
      if (!r.ok) { console.log(`  service answered ${r.status}`); continue }
      res = (await r.json()) as typeof res
    } catch (e) { console.log(`  could not reach the service: ${(e as Error).message}`); continue }
    console.log(`  built in ${((Date.now() - t0) / 1000).toFixed(1)}s. failures: ${res.failures.map((x) => x.reason).join(' | ') || 'none'}`)
    const card = res.cards[0] ? Card.parse(res.cards[0]) : null
    if (!card) continue
    const s = scoreCard(card.angles, f)
    total++; if (s.pass) passed++
    for (const a of s.angles) console.log(`  [${a.verdict.toUpperCase().padEnd(9)}] ${a.type.padEnd(8)} ${a.headline.slice(0, 90)}\n               → ${a.reason}`)
    console.log(`  RESULT: ${s.pass ? 'PASS' : 'FAIL'}  (${s.relevant}/${s.checked} checked angles relevant)  ${s.pass ? '' : s.why}`)
    rows.push({ ...s, headlines: card.angles.map((a) => ({ type: a.type, headline: a.headline, url: a.source.url })) })
  }
  console.log(`\n${'='.repeat(78)}\nSUMMARY: ${passed} of ${total} doctors got a fully relevant card\n${'='.repeat(78)}`)
  writeFileSync('eval_results.json', JSON.stringify(rows, null, 2))
  console.log('Details saved in eval_results.json')
}
main()
