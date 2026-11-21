// The card agent: score -> plan -> act (tools) -> compose -> check. Bounded, supervised, read-only.
// Gemini decides what to look up and what to say. Code decides what is allowed.
import type { z } from 'zod'
import {
  Angle, type Card, type ContextPack, type DoctorContext,
} from '../contract.js'
import type { Config } from '../config.js'
import type { Llm } from '../llm/types.js'
import { COMPOSE_SYSTEM, PROMPT_VERSION } from '../prompts/index.js'
import { fallbackBrief, moreLinks, researchBrief, type Brief } from './research.js'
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

/** An angle rated below this by the writer (0 unrelated, 1 generic health news, 2 useful to this doctor, 3 directly about their field) is not shown. */
export const MIN_RELEVANCE = 2

export type BuildResult = { ok: true; card: Card } | { ok: false; reason: string }

/** Which searches to run. The queries come from the research brief (the model's reading of this doctor), not from tables. */
export function makeDefaultPlan(types: string[], d: DoctorContext, date: string, interests: string[], brief: Brief, lite = false): ToolCall[] {
  const calls: ToolCall[] = []
  const city = d.locality.city || d.locality.area || ''
  const common = { specialty: d.specialty, institution: d.institution ?? '', place: city, date }
  if (types.includes('academic')) {
    calls.push({ tool: 'pubmed', angle: 'academic', args: { specialty: d.specialty, topic: brief.academic_query } })
    // PubMed is free. The Google Search paper search is only used in full mode.
    if (!lite) calls.push({ tool: 'scholar', angle: 'academic', args: { specialty: d.specialty, topic: brief.academic_query, date } })
  }
  if (types.includes('moment')) {
    const sig = d.open_signals.find((s) => s.type === 'new_clinic' || s.type === 'expansion')
    if (sig) calls.push({ tool: 'official', angle: 'moment', args: { signal: sig.type } })
  }
  if (types.includes('personal') && interests[0]) {
    const q = brief.interest_query && brief.interest_query.toLowerCase() !== 'none' ? brief.interest_query : `${interests[0]} news India this week`
    calls.push({ tool: 'news', angle: 'personal', args: { ...common, kind: 'interest', interest: interests[0], query: q } })
  }
  // News angle: news from the doctor's own field, and what is happening around them.
  if (types.includes('news')) {
    calls.push({ tool: 'news', angle: 'news', args: { ...common, kind: 'specialist', query: brief.news_query } })
    if (city) calls.push({ tool: 'news', angle: 'news', args: { ...common, kind: 'local_trending' } })
  }
  if (types.includes('local') && (city || d.institution)) calls.push({ tool: 'news', angle: 'local', args: { ...common, kind: 'local_context', query: brief.local_query } })
  return calls
}

/** Evidence that comes from the visit notes themselves (interests, signals). No network. */
export function buildNoteEvidence(d: DoctorContext, interests: string[], guessed: boolean, source: string = 'doctor'): Evidence[] {
  const out: Evidence[] = interests.slice(0, 3).map((i) => ({
    id: `note:interest:${i}`, angle: 'personal', kind: 'visit_note', topic: i,
    title: `Interest: ${i}`,
    snippet: guessed ? `Starting guess from the age band: ${i}. Not confirmed by the doctor.` : source === 'public' ? `The doctor's public professional profile mentions an interest in ${i}. Not yet confirmed by the doctor.` : `The doctor shared an interest in ${i}.`,
    source_name: guessed ? 'Age-band guess' : source === 'public' ? 'Public profile' : 'Visit notes',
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

  // 1. Research brief first: who is this doctor, what do public sources say, and what should we search for? (model + Google Search)
  const tBrief = Date.now()
  // Lite mode skips the per-doctor Google Search research (the costly part) and uses plain queries built from the doctor's details.
  const brief = config.prepMode === 'full' ? await researchBrief(doctor, pack.date, llm, warnings) : fallbackBrief(doctor)
  console.log(`[timing] brief ${Date.now() - tBrief}ms from_model=${brief.from_model} interests=${brief.interests.join('|') || 'none'} academic="${brief.academic_query}" news="${brief.news_query}"`)

  // 2. Score (code). Interests: the doctor's own, else found in public sources, else (last resort) the age-band guess.
  const ranked = rankAngles(pack.viewer, doctor, pack.angle_stats, brief.interests)
  const selected = selectAngles(ranked, 5)
  const types = selected.map((s) => s.type)
  if (types.length < 3) return { ok: false, reason: 'insufficient_context: fewer than 3 angle types are possible for this doctor' }
  const { interests, guessed, source: interestSource } = effectiveInterests(doctor, brief.interests)
  const why = `Ranked for this doctor: ${selected.map((s) => `${s.type} (${s.reasons[0]})`).join('; ')}.`
  const plan = makeDefaultPlan(types, doctor, pack.date, interests, brief, config.prepMode === 'lite').slice(0, config.maxToolCalls)

  // 3. Act (tools, read-only)
  const tTools = Date.now()
  const retrieved = await runTools(plan, tools, warnings)
  console.log(`[timing] tools ${plan.length} calls, ${retrieved.length} items, ${Date.now() - tTools}ms; warnings: ${warnings.join(' | ') || 'none'}`)
  let evidence: Evidence[] = [...buildNoteEvidence(doctor, interests, guessed, interestSource), ...retrieved]

  // 4. Compose and check (retry once)
  const language = pack.viewer.language
  let errors: string[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    const input: ComposeInput = { today: pack.date, persona: brief.persona, profile: brief.profile, viewer: pack.viewer, doctor, language, guessed_interests: guessed, interest_source: interestSource, wanted: types, evidence, why_hint: why, previous_errors: errors.length ? errors : undefined }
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
      // The writer rated how specifically this angle is about THIS doctor. Generic items are dropped, not shown.
      if (a.type !== 'moment' && (a.relevance?.score ?? 0) < MIN_RELEVANCE) { warnings.push(`dropped ${a.type}: not specific to this doctor (${a.relevance ? `${a.relevance.score}/3, ${a.relevance.reason}` : 'no rating'})`.slice(0, 160)); continue }
      if (ev.url && config.sourceCheck && !(await checkUrl(ev.url))) { warnings.push(`dropped ${a.type}: link did not resolve`); bad.add(ev.id); continue }
      used.add(a.type)
      angles.push({
        type: a.type, headline: a.headline, spark: a.spark, know: a.know, quick: a.quick, deeper: a.deeper, bring_next_time: a.bring_next_time,
        ...(language !== 'en' && a.en ? { en: a.en } : {}),
        ...(a.type === 'academic' ? { more_links: moreLinks(brief.academic_query, pack.date) } : {}),
        ...(a.relevance ? { relevance: a.relevance } : {}),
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
