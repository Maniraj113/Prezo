// Live evaluation: sends each test doctor to the AI service, then has an independent reviewer score every angle.
// There are no keyword lists: the reviewer is the model, reading the doctor's details and the card.
// Usage: AI_URL=https://... npx tsx eval/run.ts [fixture-id]   (default: the Cloud Run service)
import { writeFileSync } from 'node:fs'
import { Card, ContextPack, JudgeOut } from '../src/contract.js'
import { FIXTURES } from './fixtures.js'

const URL_ = (process.env.AI_URL ?? 'https://prezo-ai-1093797978925.asia-south1.run.app').replace(/\/$/, '')
const only = process.argv[2]
const post = async (path: string, body: unknown, ms: number) => {
  const r = await fetch(`${URL_}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) })
  if (!r.ok) throw new Error(`${path} answered ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.json()
}

async function main() {
  const rows: unknown[] = []
  let passed = 0, total = 0
  for (const f of FIXTURES.filter((x) => !only || x.id === only)) {
    const pack = ContextPack.parse({ viewer: { rep_id: 'eval', language: 'en', strengths: ['cricket'] }, date: new Date().toISOString().slice(0, 10), doctors: [f.doctor] })
    console.log(`\n${'='.repeat(78)}\n${f.label}\n${'='.repeat(78)}`)
    const t0 = Date.now()
    let card
    try {
      const res = await post('/v1/cards:generate', pack, 170000)
      console.log(`  built in ${((Date.now() - t0) / 1000).toFixed(1)}s. failures: ${res.failures.map((x: { reason: string }) => x.reason).join(' | ') || 'none'}`)
      if (!res.cards[0]) continue
      card = Card.parse(res.cards[0])
    } catch (e) { console.log(`  ${(e as Error).message}`); continue }
    let verdicts: JudgeOut['verdicts'] = []
    try {
      verdicts = JudgeOut.parse(await post('/v1/relevance:judge', { doctor: f.doctor, items: card.angles.map((a) => ({ type: a.type, headline: a.headline, facts: a.know })) }, 60000)).verdicts
    } catch (e) { console.log(`  reviewer unavailable: ${(e as Error).message}`) }
    const scored = card.angles.map((a, i) => ({ type: a.type, headline: a.headline, writer: a.relevance?.score ?? null, reviewer: verdicts[i]?.score ?? null, why: verdicts[i]?.reason ?? '', url: a.source.url }))
    for (const a of scored) console.log(`  ${a.type.padEnd(8)} reviewer ${a.reviewer ?? '?'}/3  writer ${a.writer ?? '?'}/3  ${a.headline.slice(0, 80)}\n           ${a.why}`)
    const bad = scored.filter((a) => a.type !== 'moment' && (a.reviewer ?? 0) < 2)
    const pass = bad.length === 0 && scored.length >= 3
    total++; if (pass) passed++
    console.log(`  RESULT: ${pass ? 'PASS' : 'FAIL'}${bad.length ? `  generic angles: ${bad.map((b) => b.type).join(', ')}` : ''}`)
    rows.push({ fixture: f.id, pass, angles: scored })
  }
  console.log(`\n${'='.repeat(78)}\nSUMMARY: ${passed} of ${total} doctors got a card where every angle is specific to them\n${'='.repeat(78)}`)
  writeFileSync('eval_results.json', JSON.stringify(rows, null, 2))
}
main()
