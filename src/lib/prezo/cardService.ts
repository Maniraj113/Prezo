// Card orchestration: today's cached live card -> live service -> "unavailable". There is no demo or fallback content.
import { generateCards, type GenerateResult } from './aiClient'
import { buildContextPack, type DoctorFacts } from './contextPack'
import type { ContextPack, RepRow, StoredCard } from './types'

export interface CardRepo {
  getCard(doctorId: string, repId: string, date: string): Promise<StoredCard | null>
  getDoctorFacts(doctorId: string, repId: string, date: string): Promise<DoctorFacts | null>
  getAngleStats(): Promise<Record<string, { uses: number; engaged: number }>>
  saveCard(card: GenerateResult['cards'][number], repId: string): Promise<StoredCard>
}

export type CardSource = 'cached' | 'generated' | 'unavailable'
export interface CardResult { card: StoredCard | null; source: CardSource; warning?: string }

export interface CardDeps { repo: CardRepo; generate: (pack: ContextPack) => Promise<GenerateResult> }

export async function getOrCreateCard(
  rep: Pick<RepRow, 'id' | 'preferred_language' | 'strengths'>, doctorId: string, date: string,
  deps: CardDeps, opts: { refresh?: boolean } = {},
): Promise<CardResult> {
  const { repo, generate } = deps
  const existing = await repo.getCard(doctorId, rep.id, date)
  // Cards saved before headlines existed are question-only: rebuild them instead of showing them.
  // Demo, sample and fallback cards are never shown: they are rebuilt from live sources.
  const isReal = !!existing && existing.angles.length > 0 && !existing.is_fallback && existing.source_mode === 'live'
    && existing.angles.every((a) => !!a.headline && !a.sample && !a.headline.startsWith('[Demo]'))
  if (existing && isReal && !opts.refresh) return { card: existing, source: 'cached' }

  const [facts, stats] = await Promise.all([repo.getDoctorFacts(doctorId, rep.id, date), repo.getAngleStats()])
  if (!facts) return { card: null, source: 'unavailable', warning: 'Doctor not found' }
  try {
    const res = await generate(buildContextPack(rep, date, [facts], stats))
    const card = res.cards.find((c) => c.doctor_id === doctorId)
    if (!card) throw new Error(res.failures[0]?.reason ?? 'no card returned')
    return { card: await repo.saveCard(card, rep.id), source: 'generated' }
  } catch (e) {
    const why = (e as Error).message
    if (existing && isReal) return { card: existing, source: 'cached', warning: `Could not refresh (${why}). Showing today's earlier live card.` }
    return { card: null, source: 'unavailable', warning: `AI service unavailable (${why}).` }
  }
}

/** Prepare every doctor on a rep's list in one call to the AI service. */
export async function prepareDay(
  rep: Pick<RepRow, 'id' | 'preferred_language' | 'strengths'>, doctorIds: string[], date: string, deps: CardDeps,
): Promise<{ generated: number; failed: { doctor_id: string; reason: string }[] }> {
  const { repo, generate } = deps
  const [all, stats] = await Promise.all([Promise.all(doctorIds.map((id) => repo.getDoctorFacts(id, rep.id, date))), repo.getAngleStats()])
  const facts = all.filter((f): f is DoctorFacts => !!f).slice(0, 20)
  if (facts.length === 0) return { generated: 0, failed: [] }
  const res = await generate(buildContextPack(rep, date, facts, stats))
  for (const c of res.cards) await repo.saveCard(c, rep.id)
  return { generated: res.cards.length, failed: res.failures }
}
