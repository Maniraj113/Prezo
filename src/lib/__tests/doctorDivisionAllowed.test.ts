import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/auth-server', () => ({ requireSession: vi.fn() }))
import { doctorDivisionAllowed } from '../withAuth'

describe('doctorDivisionAllowed', () => {
  const am = { role: 'area_manager' as const, division: 'Alpha' }

  it('allows a doctor assigned to the team even when the doctor division differs', () => {
    expect(doctorDivisionAllowed(am, { assigned_rep_id: 'rep-1', division: 'Beta' })).toBe(true)
  })
  it('guards unassigned doctors by division (case and spaces ignored)', () => {
    expect(doctorDivisionAllowed(am, { assigned_rep_id: null, division: 'Beta' })).toBe(false)
    expect(doctorDivisionAllowed(am, { assigned_rep_id: null, division: ' alpha ' })).toBe(true)
    expect(doctorDivisionAllowed(am, { assigned_rep_id: null, division: null })).toBe(true)
  })
  it('always allows CEO and admin', () => {
    expect(doctorDivisionAllowed({ role: 'ceo', division: 'x' }, { assigned_rep_id: null, division: 'Beta' })).toBe(true)
  })
})
