// The card agent: score -> plan -> act (tools) -> compose -> check. Bounded, supervised, read-only.
// Gemini decides what to look up and what to say. Code decides what is allowed.
import { z } from 'zod'
import {
  Angle, AngleType, type Card, type ContextPack, type DoctorContext,
} from '../contract.js'
import type { Config } from '../config.js'
import type { Llm } from '../llm/types.js'
import { COMPOSE_SYSTEM, PLAN_SYSTEM, PROMPT_VERSION } from '../prompts/index.js'
import { deriveAcademicTopic, moreLinks } from './topic.js'
import { ComposeOut, type ComposeInput } from './compose.js'
import { readTheRoom } from './readTheRoom.js'
import { effectiveInterests, momentSignals, rankAngles, selectAngles } from './scoring.js'
import { checkUrl as defaultCheckUrl } from './sourceCheck.js'
import type { Evidence, ToolCall, ToolRunner } from './types.js'
import { validateAngles } from './validate.js'

export interface AgentDeps {
  llm: Llm
  tools: ToolRunner
  config: Config
  checkUrl?: (url: string) => Promise<boolean>
}

export type BuildResult = { ok: true; card: Card } | { ok: false; reason: string }

const PlanOut = z.object({
  calls: z.array(z.object({
    tool: z.enum(['pubmed', 'scholar', 'news', 'official']),
    angle: AngleType,
    args: z.record(z.string(), z.string().max(120)),
  })).max(8),
})

export function makeDefaultPlan(types: string[], d: DoctorContext, date: string, interests: string[]): ToolCall[] {
  const calls: ToolCall[] = []
  const city = d.locality.city || d.locality.area || ''
  const place = [d.locality.area, d.locality.city].filter(Boolean).join(', ')
  if (types.includes('academic')) {
    // The topic comes from this doctor's own context (concern, last therapy area, visit notes), not a fixed list.
    const { topic } = deriveAcademicTopic(d, date)
    calls.push({ tool: 'pubmed', angle: 'academic', args: { specialty: d.specialty, topic } })
    calls.push({ tool: 'scholar', angle: 'academic', args: { specialty: d.specialty, topic, date } })
  }
  if (types.includes('moment')) {
    const sig = d.open_signals.find((s) => s.type === 'new_clinic' || s.type === 'expansion')
    if (sig) calls.push({ tool: 'official', angle: 'moment', args: { signal: sig.type } })
  }
  // Personal angle = the real, current story about the doctor's interest (for example last night's match).
  if (types.includes('personal') && interests[0]) calls.push({ tool: 'news', angle: 'personal', args: { kind: 'interest', interest: interests[0], place: city, date } })
  // News angle = what is trending locally, and what is important for a doctor to know this week.
  if (types.includes('news')) {
    if (city) calls.push({ tool: 'news', angle: 'news', args: { kind: 'local_trending', place: city, date } })
    calls.push({ tool: 'news', angle: 'news', args: { kind: 'important', date } })
  }
  if (types.includes('local') && place) calls.push({ tool: 'news', angle: 'local', args: { kind: 'local_context', place, date } })
  return calls
}

/** Evidence that comes from the visit notes themselves (interests, signals). No network. */
export function buildNoteEvidence(d: DoctorContext, interests: string[], guessed: boolean): Evidence[] {
  const out: Evidence[] = interests.slice(0, 3).map((i) => ({
    id: `note:interest:${i}`, angle: 'personal', kind: 'visit_note', topic: i,
    title: `Interest: ${i}`,
    snippet: guessed ? `Starting guess from the age band: ${i}. Not confirmed by the doctor.` : `The doctor shared an interest in ${i}.`,
    source_name: guessed ? 'Age-band guess' : 'Visit notes',
  }))
  momentSignals(d).forEach((s, i) => out.push({
    id: `note:signal:${i}`, angle: 'moment', kind: 'visit_note', topic: s.type,
    title: s.detail, snippet: s.detail, source_name: 'Visit notes',
  }))
  return out
}

async function runTools(calls: ToolCall[], tools: ToolRunner, warnings: string[]): Promise<Evidence[]> {
  const settled = await Promise.allSettled(calls.map((c) => tools.run(c)))
  const out: Evidence[] = []
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') out.push(...r.value)
    else warnings.push(`tool ${calls[i].tool}/${calls[i].args.kind ?? calls[i].args.signal ?? ''} failed: ${String(r.reason?.message ?? r.reason).slice(0, 80)}`)
  })
  return out
}

export async function buildCard(pack: ContextPack, doctor: DoctorContext, deps: AgentDeps): Promise<BuildResult> {
  const { llm, tools, config } = deps
  const warnings: string[] = []
  const checkUrl = deps.checkUrl ?? ((u: string) => defaultCheckUrl(u))

  // 1. Score (code)
  const ranked = rankAngles(pack.viewer, doctor, pack.angle_stats)
  const selected = selectAngles(ranked, 5)
  const types = selected.map((s) => s.type)
  if (types.length < 3) return { ok: false, reason: 'insufficient_context: fewer than 3 angle types are possible for this doctor' }
  const { interests, guessed } = effectiveInterests(doctor)
  const why = `Ranked for this doctor: ${selected.map((s) => `${s.type} (${s.reasons[0]})`).join('; ')}.`

  // 2. Plan (model, with a safe default)
  const defaultPlan = makeDefaultPlan(types, doctor, pack.date, interests)
  let plan = defaultPlan
  if (config.planWithLlm) try {
    const p = await llm.json({
      purpose: 'plan', system: PLAN_SYSTEM, user: `Plan at most ${config.maxToolCalls} tool calls.`,
      input: { doctor, viewer: pack.viewer, ranked: selected, tools: ['pubmed', 'scholar', 'news', 'official'], default_plan: defaultPlan, max_calls: config.maxToolCalls },
      schema: PlanOut,
    })
    const valid = p.calls.filter((c) => types.includes(c.angle))
    if (valid.length > 0) plan = valid
  } catch (e) { warnings.push(`plan fallback: ${String((e as Error).message).slice(0, 80)}`) }
  plan = plan.slice(0, config.maxToolCalls)

  // 3. Act (tools, read-only)
  const tTools = Date.now()
  const retrieved = await runTools(plan, tools, warnings)
  console.log(`[timing] tools ${plan.length} calls, ${retrieved.length} items, ${Date.now() - tTools}ms; warnings: ${warnings.join(' | ') || 'none'}`)
  let evidence: Evidence[] = [...buildNoteEvidence(doctor, interests, guessed), ...retrieved]

  // 4. Compose and check (retry once)
  const language = pack.viewer.language
  let errors: string[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    const input: ComposeInput = { today: pack.date, viewer: pack.viewer, doctor, language, guessed_interests: guessed, wanted: types, evidence, why_hint: why, previous_errors: errors.length ? errors : undefined }
    let out: ComposeOut
    try {
      out = await llm.json({ purpose: 'compose', system: COMPOSE_SYSTEM, user: `Write the card in language: ${language}.`, input, schema: ComposeOut })
    } catch (e) { errors = [`compose failed: ${String((e as Error).message).slice(0, 80)}`]; warnings.push(errors[0]); continue }

    const angles: z.infer<typeof Angle>[] = []
    const used = new Set<string>()
    const bad = new Set<string>()
    for (const a of out.angles) {
      const ev = evidence.find((e) => e.id === a.evidence_id)
      if (!ev || ev.angle !== a.type) { warnings.push(`dropped ${a.type}: unknown or mismatched evidence`); continue }
      if (used.has(a.type)) continue
      if (ev.url && config.sourceCheck && !(await checkUrl(ev.url))) { warnings.push(`dropped ${a.type}: link did not resolve`); bad.add(ev.id); continue }
      used.add(a.type)
      angles.push({
        type: a.type, headline: a.headline, spark: a.spark, know: a.know, quick: a.quick, deeper: a.deeper, bring_next_time: a.bring_next_time,
        ...(language !== 'en' && a.en ? { en: a.en } : {}),
        ...(a.type === 'academic' ? { more_links: moreLinks(deriveAcademicTopic(doctor, pack.date).topic, pack.date) } : {}),
        source: ev.url ? { name: ev.source_name, url: ev.url, kind: 'external' } : { name: ev.source_name, kind: 'visit_note' },
        ...(ev.sample ? { sample: true } : {}), ...(ev.published ? { published: ev.published } : {}),
      })
    }
    angles.sort((x, y) => types.indexOf(x.type) - types.indexOf(y.type))
    errors = validateAngles(angles)
    if (errors.length === 0) {
      return { ok: true, card: {
        doctor_id: doctor.doctor_id, card_date: pack.date, spark_language: language, angles,
        read_the_room: readTheRoom(doctor), why: out.why || why,
        ...(language !== 'en' && out.why_en ? { why_en: out.why_en } : {}),
        meta: { mode: config.mode, model: llm.model, prompt_version: PROMPT_VERSION, tool_calls: plan.length, warnings },
      } }
    }
    evidence = evidence.filter((e) => !bad.has(e.id))
  }
  return { ok: false, reason: `validation_failed: ${errors.join('; ')}` }
}
