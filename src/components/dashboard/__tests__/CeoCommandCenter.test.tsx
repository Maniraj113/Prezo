// @vitest-environment jsdom
// The CEO Command Center renders every number from the people rows: the division table and the tiles are
// sums of them, vacant positions show as VACANT, and the weekly view uses the weekly rows.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { CeoCommandCenter } from '../CeoCommandCenter'
import { sumCounts, type CeoCommandCenterData, type CeoCounts, type CeoPersonRow } from '@/services/ceoCommandCenterService'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/app/dashboard/homeActions', () => ({ loadManagerHqVisitsAction: vi.fn().mockResolvedValue({ success: true, rows: [] }) }))

const zero: CeoCounts = {
  doctors: 0, focus: 0, core: 0, nonPrescriber: 0, committed: 0, partial: 0, uncommitted: 0, visits: 0,
  twice: 0, once: 0, notMet: 0, focusTwice: 0, focusOnce: 0, coreTwice: 0, coreOnce: 0, npTwice: 0, npOnce: 0,
  newlyCommitted: 0, focusNewlyCommitted: 0,
}
const person = (over: Partial<CeoPersonRow> & Pick<CeoPersonRow, 'id' | 'name'>): CeoPersonRow => ({
  ...zero, role: 'rep', division: 'Beta', headquarters: 'MADURAI', vacant: false, ...over,
})

const rep1 = person({ id: 'r1', name: 'VISHNU', headquarters: 'MADURAI', doctors: 100, focus: 40, core: 30, nonPrescriber: 30, committed: 20, partial: 5, uncommitted: 75, visits: 90, twice: 30, once: 50, notMet: 20, focusTwice: 20, focusOnce: 15, coreTwice: 6, coreOnce: 10, npTwice: 4, npOnce: 25 })
const vacant = person({ id: 'r2', name: 'VACANT', headquarters: 'TRICHY', vacant: true, doctors: 50, focus: 20, core: 20, nonPrescriber: 10, uncommitted: 50, notMet: 50 })
const am = person({ id: 'a1', name: 'MANIKANDARAJA', role: 'area_manager', headquarters: 'MADURAI', doctors: 150, focus: 60, core: 50, nonPrescriber: 40, visits: 13, once: 13, notMet: 137 })
const reps = [rep1, vacant]

const data = {
  month: '2026-11', monthLabel: 'November 2026', months: [{ id: '2026-11', label: 'November 2026' }],
  divisions: ['Beta'], division: null,
  totals: { ...sumCounts(reps), visitsByRole: { rep: 90, area_manager: 13, division_manager: 0 }, secondary: { sec: 0, fo: 0, total: 0, foPct: 0 } },
  monthly: [{ month: '2026-11', label: 'Nov', visits: 103 }],
  divisionRows: [{ division: 'Beta', reps: 1, ...sumCounts(reps) }],
  people: [rep1, vacant, am],
  week: {
    label: '9 Nov – 15 Nov', start: '2026-11-09', end: '2026-11-15',
    people: [{ ...rep1, visits: 12, twice: 2, once: 6, notMet: 92 }, vacant, am],
    divisionRows: [{ division: 'Beta', reps: 1, ...sumCounts([{ ...rep1, visits: 12, twice: 2, once: 6, notMet: 92 }, vacant]) }],
    totals: sumCounts([{ ...rep1, visits: 12, twice: 2, once: 6, notMet: 92 }, vacant]),
  },
  commitments: { rows: [], total: 0, page: 1, pageSize: 10 }, commitmentsFrom: '2026-11-03',
  dailyRepCounts: [], employees: [],
} as unknown as CeoCommandCenterData

const renderIt = () => render(<CeoCommandCenter data={data} todayIST="2026-11-13" displayName="Admin" role="ceo" />)

describe('CeoCommandCenter', () => {
  it('shows headquarters under each name and a VACANT row with the doctors that need cover', () => {
    renderIt()
    const people = document.getElementById('people')!
    expect(within(people).getByText('Vishnu')).toBeInTheDocument()
    expect(within(people).getAllByText('MADURAI').length).toBeGreaterThan(0)
    expect(within(people).getAllByText('VACANT').length).toBeGreaterThan(0)
    expect(within(people).getByText(/TRICHY/)).toBeInTheDocument()
  })

  it('shows twice / once / not met for every class of each rep (Visits by class view)', () => {
    renderIt()
    const row = within(document.getElementById('people')!).getByText('Vishnu').closest('tr')!
    const cells = Array.from(row.querySelectorAll('td')).map(td => td.textContent)
    // name, visits, then Twice / Once / Not met for All, Focus, Core and Non-prescribers
    expect(cells).toEqual(['VishnuMADURAI', '90', '30', '50', '20', '20', '15', '5', '6', '10', '14', '4', '25', '1'])
  })

  it('Doctors & commitment view shows the doctor counts and commitment', () => {
    renderIt()
    fireEvent.click(screen.getByRole('button', { name: 'Doctors & commitment' }))
    const row = within(document.getElementById('people')!).getByText('Vishnu').closest('tr')!
    const cells = Array.from(row.querySelectorAll('td')).map(td => td.textContent)
    expect(cells.slice(1, 8)).toEqual(['100', '40', '30', '30', '20', '5', '75'])
  })

  it('keeps the newly committed list collapsed until it is opened', () => {
    renderIt()
    expect(screen.queryByText('Date')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Newly committed doctors/ }))
    expect(screen.getByText('Date')).toBeInTheDocument()
  })

  it('tiles equal the sum of the rep rows (vacant doctors included)', () => {
    renderIt()
    expect(screen.getByText('Focus 60 · Core 50 · Non-presc 40')).toBeInTheDocument()
  })

  it('weekly view uses the weekly rows and drops the confusing committed-visits tile', () => {
    renderIt()
    fireEvent.click(screen.getByRole('button', { name: 'Weekly' }))
    expect(screen.getAllByText('Visits this week').length).toBeGreaterThan(0)
    expect(screen.getByText('Doctors visited this week')).toBeInTheDocument()
    expect(screen.queryByText('Committed Doctor Visits')).not.toBeInTheDocument()
  })
})
