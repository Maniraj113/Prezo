import { describe, expect, it } from 'vitest'
import { effectiveInterests, rankAngles, selectAngles } from '../src/agent/scoring.js'
import { readTheRoom } from '../src/agent/readTheRoom.js'
import { doctor, pack } from './helpers.js'

describe('scoring', () => {
  const viewer = pack().viewer

  it('puts the doctor\'s current moment first when there is an open signal', () => {
    expect(rankAngles(viewer, doctor())[0].type).toBe('moment')
  })

  it('an interest or a concern is not a "moment": only life and practice events create the moment angle', () => {
    const d = doctor({ open_signals: [{ type: 'interest', detail: 'Interested in cricket' }, { type: 'concern', detail: 'Price concern' }] })
    expect(rankAngles(viewer, d).map((r) => r.type)).not.toContain('moment')
  })

  it('drops the moment angle when there is no signal', () => {
    const types = rankAngles(viewer, doctor({ open_signals: [] })).map((r) => r.type)
    expect(types).not.toContain('moment')
    expect(types.length).toBeGreaterThanOrEqual(3)
  })

  it('boosts the personal angle when the rep shares the doctor\'s interest', () => {
    const shared = rankAngles(viewer, doctor({ open_signals: [] }))
    const none = rankAngles({ ...viewer, strengths: ['temples'] }, doctor({ open_signals: [] }))
    const get = (r: ReturnType<typeof rankAngles>, t: string) => r.find((x) => x.type === t)!.score
    expect(get(shared, 'personal')).toBeGreaterThan(get(none, 'personal'))
  })

  it('always has the news angle: important health news needs no context', () => {
    const d = doctor({ locality: {}, interests: [], age_band: 'unknown', open_signals: [] })
    expect(rankAngles(viewer, d).map((r) => r.type)).toContain('news')
  })

  it('guesses interests from the age band only when the doctor shared none, and says so', () => {
    const r = effectiveInterests(doctor({ interests: [], age_band: 'senior' }))
    expect(r.guessed).toBe(true)
    expect(r.interests.length).toBeGreaterThan(0)
    expect(effectiveInterests(doctor()).guessed).toBe(false)
  })

  it('ranks recently used angles lower', () => {
    const base = rankAngles(viewer, doctor({ open_signals: [] })).find((r) => r.type === 'academic')!.score
    const used = rankAngles(viewer, doctor({ open_signals: [], recently_used_angles: ['academic'] })).find((r) => r.type === 'academic')!.score
    expect(used).toBeLessThan(base)
  })

  it('learns from feedback: an angle that engages more ranks higher', () => {
    const good = rankAngles(viewer, doctor({ open_signals: [] }), { local: { uses: 20, engaged: 18 } }).find((r) => r.type === 'local')!.score
    const bad = rankAngles(viewer, doctor({ open_signals: [] }), { local: { uses: 20, engaged: 1 } }).find((r) => r.type === 'local')!.score
    expect(good).toBeGreaterThan(bad)
  })

  it('can offer fewer than 3 types when there is no place, no interests and no signal', () => {
    const d = doctor({ locality: {}, interests: [], age_band: 'unknown', open_signals: [] })
    expect(selectAngles(rankAngles(viewer, d)).length).toBeLessThan(3)
  })
})

describe('read the room', () => {
  it('tells a high-workload doctor\'s rep to keep it to one quick spark', () => {
    expect(readTheRoom(doctor({ workload: 'high' })).busy).toMatch(/one quick spark/i)
  })
  it('tells the rep to go deeper when the clinic is quiet', () => {
    expect(readTheRoom(doctor({ workload: 'low' })).relaxed).toMatch(/two angles/i)
  })
  it('always covers the four situations', () => {
    expect(Object.keys(readTheRoom(doctor())).sort()).toEqual(['busy', 'curious', 'low', 'relaxed'])
  })
})
