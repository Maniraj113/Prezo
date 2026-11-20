import { describe, expect, it, vi } from 'vitest'
import { getOrCreateCard, prepareDay, type CardRepo } from './cardService'
import type { DoctorFacts } from './contextPack'
import type { StoredCard } from './types'

const rep = { id: 'rep-1', preferred_language: 'en' as const, strengths: ['cricket'] }
const facts = (id: string): DoctorFacts => ({
  doctor: { id, name: 'DR. X', specialty: 'Paediatrics', area: 'A', city: 'C', dob: '1990-01-01', interests: [], workload: null, best_time_window: null, preferred_language: 'en', locality_notes: null, commitment_status: 'uncommitted' },
  signals: [], lastNotes: [], recentAngles: [],
})
const angle = (over: Record<string, unknown> = {}) => ({ type: 'news' as const, headline: 'A real headline', spark: 's', know: ['a', 'b', 'c'], quick: 'q', deeper: 'd', bring_next_time: 'n', source: { name: 'X', url: 'https://x.org/a', kind: 'external' as const }, ...over })
const stored = (over: Partial<StoredCard> = {}): StoredCard => ({ id: 'c1', doctor_id: 'd1', rep_id: 'rep-1', card_date: '2026-11-20', spark_language: 'en', angles: [angle()], read_the_room: null, why: null, source_mode: 'live', is_fallback: false, ...over })
const svcCard = (id: string) => ({ doctor_id: id, card_date: '2026-11-20', spark_language: 'en' as const, angles: [], read_the_room: { busy: '', relaxed: '', curious: '', low: '' }, why: 'w', meta: { mode: 'mock' as const, model: 'm', prompt_version: 'v', tool_calls: 0, warnings: [] } })

function fakeRepo(existing: StoredCard | null = null): CardRepo & { saved: string[] } {
  const saved: string[] = []
  return {
    saved,
    getCard: async () => existing,
    getDoctorFacts: async (id) => (id === 'missing' ? null : facts(id)),
    getAngleStats: async () => ({}),
    saveCard: async (c) => { saved.push(c.doctor_id); return stored({ doctor_id: c.doctor_id, id: 'new' }) },
  }
}

describe('getOrCreateCard', () => {
  it('returns the cached live card for today without calling the AI service', async () => {
    const generate = vi.fn()
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(stored()), generate })
    expect(r.source).toBe('cached')
    expect(generate).not.toHaveBeenCalled()
  })

  it('rebuilds an old-style saved card that has no headlines (question-only cards are not shown)', async () => {
    const generate = vi.fn(async () => ({ cards: [svcCard('d1')], failures: [], meta: { mode: 'mock' as const, model: 'm', duration_ms: 1 } }))
    const old = stored({ angles: [angle({ headline: undefined })] })
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(old), generate })
    expect(r.source).toBe('generated')
    expect(generate).toHaveBeenCalledTimes(1)
  })

  it('generates and saves when there is no card, or only a seeded fallback', async () => {
    const generate = vi.fn(async () => ({ cards: [svcCard('d1')], failures: [], meta: { mode: 'mock' as const, model: 'm', duration_ms: 1 } }))
    const repo = fakeRepo(stored({ is_fallback: true }))
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo, generate })
    expect(r.source).toBe('generated')
    expect(repo.saved).toEqual(['d1'])
  })

  it('regenerates when asked, even if a card exists', async () => {
    const generate = vi.fn(async () => ({ cards: [svcCard('d1')], failures: [], meta: { mode: 'mock' as const, model: 'm', duration_ms: 1 } }))
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(stored()), generate }, { refresh: true })
    expect(r.source).toBe('generated')
  })

  it('never shows a demo or fallback card when the AI service is down', async () => {
    const generate = vi.fn(async () => { throw new Error('unreachable') })
    for (const bad of [stored({ is_fallback: true }), stored({ source_mode: 'mock' }), stored({ angles: [angle({ headline: '[Demo] x' })] })]) {
      const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(bad), generate })
      expect(r).toMatchObject({ card: null, source: 'unavailable' })
    }
  })

  it('keeps showing today\'s real card if a refresh fails', async () => {
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(stored()), generate: async () => { throw new Error('down') } }, { refresh: true })
    expect(r.source).toBe('cached')
  })

  it('rejects results from a service running in demo mode', async () => {
    const { generateCards } = await import('./aiClient')
    const f = (async () => new Response(JSON.stringify({ cards: [], failures: [], meta: { mode: 'mock' } }))) as unknown as typeof fetch
    await expect(generateCards({} as never, f)).rejects.toThrow(/demo mode/)
  })

  it('reports unavailable when the service is down and nothing is saved', async () => {
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(null), generate: async () => { throw new Error('down') } })
    expect(r).toMatchObject({ card: null, source: 'unavailable' })
  })

  it('treats a service-side failure for this doctor like an outage', async () => {
    const generate = async () => ({ cards: [], failures: [{ doctor_id: 'd1', reason: 'insufficient_context' }], meta: { mode: 'mock' as const, model: 'm', duration_ms: 1 } })
    const r = await getOrCreateCard(rep, 'd1', '2026-11-20', { repo: fakeRepo(null), generate })
    expect(r.source).toBe('unavailable')
    expect(r.warning).toMatch(/insufficient_context/)
  })

  it('does not call the service for an unknown doctor', async () => {
    const generate = vi.fn()
    const r = await getOrCreateCard(rep, 'missing', '2026-11-20', { repo: fakeRepo(null), generate })
    expect(r.source).toBe('unavailable')
    expect(generate).not.toHaveBeenCalled()
  })
})

describe('prepareDay', () => {
  it('sends one request for the whole list and saves every card returned', async () => {
    const generate = vi.fn(async () => ({ cards: [svcCard('d1'), svcCard('d2')], failures: [{ doctor_id: 'd3', reason: 'x' }], meta: { mode: 'mock' as const, model: 'm', duration_ms: 1 } }))
    const repo = fakeRepo(null)
    const r = await prepareDay(rep, ['d1', 'd2', 'd3', 'missing'], '2026-11-20', { repo, generate })
    expect(generate).toHaveBeenCalledTimes(1)
    expect(repo.saved).toEqual(['d1', 'd2'])
    expect(r).toEqual({ generated: 2, failed: [{ doctor_id: 'd3', reason: 'x' }] })
  })
})
