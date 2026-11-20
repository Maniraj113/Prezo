import { FIXTURES } from './fixtures.js'
import { makeDefaultPlan } from '../src/agent/agent.js'
import { rankAngles, selectAngles, effectiveInterests } from '../src/agent/scoring.js'
import { deriveAcademicTopic } from '../src/agent/topic.js'
for (const f of FIXTURES) {
  const d = f.doctor
  const types = selectAngles(rankAngles({ rep_id: 'r', language: 'en', strengths: ['cricket'] }, d)).map((r) => r.type)
  const plan = makeDefaultPlan(types, d, '2026-11-20', effectiveInterests(d).interests)
  console.log(`\n${f.id}  (${d.specialty}, ${d.locality.city})`)
  console.log('  paper topic :', JSON.stringify(deriveAcademicTopic(d, '2026-11-20')))
  for (const c of plan.filter((c) => c.tool === 'news')) console.log('  news query  :', c.args.kind, c.args.interest ?? c.args.place ?? '(no doctor context at all)')
}
