// @vitest-environment jsdom
// "My team" on the area / division manager Home: the CEO-style people table for the manager's own team.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { TeamPeopleSection } from '../TeamPeopleSection'
import type { CeoCounts, CeoPersonRow } from '@/services/ceoCommandCenterService'

const loadManagerHqVisitsAction = vi.fn(async (_id: string, _month: string) => ({
  success: true as const,
  rows: [{ repId: 'r1', repName: 'ASHWIN KUMAR', headquarters: 'ANNA NAGAR', doctors: 100, met: 4, visits: 4, daysWorked: 2, lastVisit: '2026-11-13' }],
}))
vi.mock('@/app/dashboard/homeActions', () => ({ loadManagerHqVisitsAction: (id: string, m: string) => loadManagerHqVisitsAction(id, m) }))

const zero: CeoCounts = {
  doctors: 0, focus: 0, core: 0, nonPrescriber: 0, committed: 0, partial: 0, uncommitted: 0, visits: 0,
  twice: 0, once: 0, notMet: 0, focusTwice: 0, focusOnce: 0, coreTwice: 0, coreOnce: 0, npTwice: 0, npOnce: 0,
  newlyCommitted: 0, focusNewlyCommitted: 0,
}
const rep: CeoPersonRow = { ...zero, id: 'r1', name: 'ASHWIN KUMAR', role: 'rep', division: 'Alpha', headquarters: 'ANNA NAGAR', vacant: false, doctors: 100, focus: 25, core: 31, nonPrescriber: 44, committed: 23, partial: 7, uncommitted: 70 }
const am: CeoPersonRow = { ...zero, id: 'a1', name: 'UDAYAN', role: 'area_manager', division: 'Alpha', headquarters: 'CHENNAI-1', vacant: false, doctors: 300, once: 4, notMet: 296 }

describe('TeamPeopleSection', () => {
  it('lists the team with headquarters, doctors by class and commitment, and does not repeat visits', () => {
    render(<TeamPeopleSection people={[rep]} month="2026-11" monthLabel="November 2026" />)
    expect(screen.getByText('Ashwin Kumar')).toBeInTheDocument()
    expect(screen.getByText('ANNA NAGAR')).toBeInTheDocument()
    const row = screen.getByText('Ashwin Kumar').closest('tr')!
    // name, doctors (total, focus, core, non-presc), commitment (committed, partial, uncommitted): nothing else
    expect(Array.from(row.querySelectorAll('td')).map(td => td.textContent)).toEqual(['Ashwin KumarANNA NAGAR', '100', '25', '31', '44', '23', '7', '70'])
    expect(screen.queryByText('Twice')).not.toBeInTheDocument()
    expect(screen.queryByText('New committed')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Area managers' })).not.toBeInTheDocument()
  })

  it('tapping an area manager opens their visits headquarters wise', async () => {
    render(<TeamPeopleSection people={[rep, am]} month="2026-11" monthLabel="November 2026" />)
    fireEvent.click(screen.getByRole('button', { name: 'Area managers' }))
    fireEvent.click(within(document.body).getByText('Udayan'))
    await waitFor(() => expect(screen.getByText('Headquarters wise visits')).toBeInTheDocument())
    expect(loadManagerHqVisitsAction).toHaveBeenCalledWith('a1', '2026-11')
  })
})
