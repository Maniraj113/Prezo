// @vitest-environment jsdom
// Visit Log: the visit card lines (doctor / specialty · area / R-M-D letter + name · HQ) and the manager's My visits / My team switch.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

const push = vi.fn()
let search = new URLSearchParams('')
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => '/dashboard/visits',
  useSearchParams: () => search,
}))
vi.mock('../LogVisitModal', () => ({ LogVisitModal: () => null }))
vi.mock('../LogVisitBottomSheet', () => ({ LogVisitBottomSheet: () => null }))
vi.mock('@/components/doctors/DoctorDetailsModal', () => ({ DoctorDetailsModal: () => null }))

import { VisitsClientFilter, type VisitEntry } from '../VisitsClientFilter'
import type { Employee } from '@/types/database'

const visit = (id: string, role: string, name: string): VisitEntry => ({
  id, doctor_id: `d${id}`, visit_date: '2026-11-14T05:15:00Z', reaction: 'interested', promises: null, next_action: null, rep_id: `r${id}`,
  committed: false, committed_at: null, logged_by_role: 'manager', products_pushed: [], follow_up_date: null, personal_notes: null,
  doctors: { id: `d${id}`, name: `Dr. Doctor ${id}`, specialty: 'General', area: 'GUMMIDIPONDI', city: 'PURASAIWALKAM', clinic_name: null, phone: null, status: 'active', division: 'Alpha', assigned_rep_id: null, converted_date: null, prescribing_status: null, classification: 'core' } as never,
  employees: { name, headquarters: 'PURASAIWALKAM', role },
})
const base = {
  everyone: [], repList: [{ id: 'm1', name: 'Udayan (AM)' }], isRep: false, products: [], totalPages: 1, currentPage: 1, totalEntries: 3, showAll: false, startDate: '2026-11-11', endDate: '2026-11-17',
}
const visits = [visit('1', 'rep', 'Prakash G'), visit('2', 'area_manager', 'Udayan'), visit('3', 'division_manager', 'G Mohan')]
const manager = { id: 'm1', role: 'area_manager', division: 'Alpha', name: 'UDAYAN' } as unknown as Employee

beforeEach(() => { push.mockClear(); search = new URLSearchParams('') })

describe('Visit Log card', () => {
  it('line 2 is speciality and area only; line 3 is the letter R / M / D and name · HQ, no "Logged by"', () => {
    render(<VisitsClientFilter {...base} visits={visits} userProfile={manager} />)
    expect(screen.getAllByText('General Physicians · GUMMIDIPONDI').length).toBe(3)
    expect(screen.queryByText(/Logged by/)).not.toBeInTheDocument()
    expect(screen.getByText('Prakash G · PURASAIWALKAM').parentElement).toHaveTextContent(/^RPrakash G/)
    expect(screen.getByText('Udayan · PURASAIWALKAM').parentElement).toHaveTextContent(/^MUdayan/)
    expect(screen.getByText('G Mohan · PURASAIWALKAM').parentElement).toHaveTextContent(/^DG Mohan/)
  })
})

describe('Visit Log manager switch', () => {
  it('a manager sees My visits selected and no rep picker; My team asks for ?scope=team', () => {
    render(<VisitsClientFilter {...base} visits={visits} userProfile={manager} />)
    expect(screen.getByRole('tab', { name: 'My visits' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('All Reps')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'My team' }))
    expect(push.mock.calls[0][0]).toContain('scope=team')
  })
  it('in My team the rep picker is there', () => {
    search = new URLSearchParams('scope=team')
    render(<VisitsClientFilter {...base} visits={visits} userProfile={manager} />)
    expect(screen.getByRole('tab', { name: 'My team' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('All Reps')).toBeInTheDocument()
  })
  it('a CEO has no switch', () => {
    render(<VisitsClientFilter {...base} visits={visits} userProfile={{ ...manager, role: 'ceo' } as unknown as Employee} />)
    expect(screen.queryByRole('tab', { name: 'My visits' })).not.toBeInTheDocument()
  })
})
