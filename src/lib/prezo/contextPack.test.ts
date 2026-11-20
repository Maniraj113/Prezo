import { describe, expect, it, vi } from 'vitest'
import { ageBand, buildContextPack } from './contextPack'
import type { DoctorRow } from './types'

const doctor = (over: Partial<DoctorRow> = {}): DoctorRow => ({
  id: 'doc-1', name: 'DR. SECRET NAME', specialty: 'Paediatrics', area: 'T Nagar', city: 'Chennai', dob: '1996-03-14',
  interests: ['cricket'], workload: 'high', best_time_window: 'evening', preferred_language: 'ta', locality_notes: 'Busy street', commitment_status: 'uncommitted', ...over,
})
const rep = { id: 'rep-1', preferred_language: 'ta' as const, strengths: ['cricket', 'tech'] }

describe('ageBand', () => {
  it('uses the demo date and respects birthdays not yet reached', () => {
    expect(ageBand('1991-12-01', '2026-11-20')).toBe('younger') // 34 (birthday in December)
    expect(ageBand('1991-11-20', '2026-11-20')).toBe('mid') // turns 35 today
    expect(ageBand('1976-01-01', '2026-11-20')).toBe('mid') // 50 is still mid
  })
  it('handles boundaries and missing dates', () => {
    expect(ageBand('1976-12-31', '2026-11-20')).toBe('mid') // 49
    expect(ageBand('1975-01-01', '2026-11-20')).toBe('senior') // 51
    expect(ageBand(null, '2026-11-20')).toBe('unknown')
  })
})

describe('buildContextPack', () => {
  const facts = [{ doctor: doctor(), signals: [{ type: 'new_clinic', detail: 'Planning a new clinic' }], lastNotes: ['Left samples'], recentAngles: ['academic' as const] }]

  it('with identity sharing off, never includes the doctor\'s name; phone and address are never included', () => {
    vi.stubEnv('PREZO_SHARE_DOCTOR_IDENTITY', 'false')
    const json = JSON.stringify(buildContextPack(rep, '2026-11-20', facts))
    vi.unstubAllEnvs()
    expect(json).not.toContain('SECRET')
    expect(json).not.toContain('NAME')
  })

  it('maps rep and doctor facts to the service contract', () => {
    const p = buildContextPack(rep, '2026-11-20', facts)
    expect(p.viewer).toEqual({ rep_id: 'rep-1', language: 'ta', strengths: ['cricket', 'tech'] })
    expect(p.doctors[0]).toMatchObject({ doctor_id: 'doc-1', specialty: 'Paediatrics', age_band: 'younger', workload: 'high', best_time: 'evening',
      locality: { area: 'T Nagar', city: 'Chennai', notes: 'Busy street' }, interests: ['cricket'], recently_used_angles: ['academic'] })
    expect(p.doctors[0].open_signals).toEqual([{ type: 'new_clinic', detail: 'Planning a new clinic' }])
  })

  it('adds angle stats only when there are some', () => {
    expect(buildContextPack(rep, '2026-11-20', facts).angle_stats).toBeUndefined()
    expect(buildContextPack(rep, '2026-11-20', facts, { news: { uses: 4, engaged: 2 } }).angle_stats).toEqual({ news: { uses: 4, engaged: 2 } })
  })
})

describe('context pack carries what makes the card specific', () => {
  it('includes recent therapy areas and the last promise, but no product-company secrets or names of people', () => {
    const f = { doctor: { id: 'd1', name: 'DR. X', specialty: 'Paediatrics', area: 'A', city: 'C', dob: '1990-01-01', interests: [], workload: null, best_time_window: null, preferred_language: 'en', locality_notes: null, commitment_status: 'uncommitted' }, signals: [], lastNotes: [], recentAngles: [], recentProducts: [{ name: 'Vitaboost D3 Drops', category: 'Vitamin D' }], lastPromise: 'Will try with 5 patients' } as never
    const p = buildContextPack({ id: 'r', preferred_language: 'ta', strengths: [] }, '2026-11-20', [f])
    expect(p.doctors[0].recent_products).toEqual([{ name: 'Vitaboost D3 Drops', category: 'Vitamin D' }])
    expect(p.doctors[0].last_promise).toBe('Will try with 5 patients')
  })

  it('shares the hospital always, and the name only when identity sharing is on', () => {
    const f = { doctor: { id: 'd1', name: 'DR. EXAMPLE SURGEON', clinic_name: 'Big Hospital', specialty: 'Orthopaedics', area: 'A', city: 'C', dob: '1980-01-01', interests: [], workload: null, best_time_window: null, preferred_language: 'en', locality_notes: null, commitment_status: 'uncommitted' }, signals: [], lastNotes: [], recentAngles: [] } as never
    const on = buildContextPack({ id: 'r', preferred_language: 'en', strengths: [] }, '2026-11-20', [f])
    expect(on.doctors[0].institution).toBe('Big Hospital')
    expect(on.doctors[0].doctor_name).toBe('EXAMPLE SURGEON')
    vi.stubEnv('PREZO_SHARE_DOCTOR_IDENTITY', 'false')
    const off = buildContextPack({ id: 'r', preferred_language: 'en', strengths: [] }, '2026-11-20', [f])
    expect(off.doctors[0].institution).toBe('Big Hospital')
    expect(JSON.stringify(off)).not.toContain('EXAMPLE SURGEON')
    vi.unstubAllEnvs()
  })
})
