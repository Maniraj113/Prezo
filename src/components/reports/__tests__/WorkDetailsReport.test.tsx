// @vitest-environment jsdom
// Work details report: one row per rep with visits, leave, meeting and no-update days; tap a person for every day.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'

const getWorkDetailsAction = vi.fn(async (_i: Record<string, unknown>) => ({
  success: true as const,
  data: {
    month: '2026-11', todayIST: '2026-11-09', workingWeekdays: [1, 2, 3, 4, 5],
    people: [
      { id: 'r1', name: 'Karthik R', headquarters: 'ANNA NAGAR', role: 'rep' as const, division: 'Alpha' },
      { id: 'r2', name: 'Divya M', headquarters: 'ADYAR', role: 'rep' as const, division: 'Alpha' },
      { id: 'a1', name: 'Udayan', headquarters: 'CHENNAI-1', role: 'area_manager' as const, division: 'Alpha' },
    ],
    visits: [
      { personId: 'r1', day: '2026-11-02', visits: 9 }, { personId: 'r1', day: '2026-11-03', visits: 4 },
      { personId: 'r2', day: '2026-11-02', visits: 3 }, { personId: 'a1', day: '2026-11-05', visits: 2 },
    ],
    marks: [
      { personId: 'r1', day: '2026-11-03', code: 'meeting', label: 'Meeting', color: '#93C5FD', note: 'Zonal review', countsAsWorkingDay: true },
      { personId: 'r1', day: '2026-11-04', code: 'leave', label: 'Leave', color: '#FCA5A5', note: 'Fever', countsAsWorkingDay: false },
      { personId: 'r1', day: '2026-11-05', code: 'training', label: 'Training', color: '#C4B5FD', note: null, countsAsWorkingDay: true },
    ],
  },
}))
vi.mock('@/app/dashboard/reports/workDetailsActions', () => ({ getWorkDetailsAction: (i: Record<string, unknown>) => getWorkDetailsAction(i) }))

import { WorkDetailsReport } from '../WorkDetailsReport'

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const cells = (tr: HTMLElement) => Array.from(tr.querySelectorAll('td')).slice(1).map(td => td.textContent)

describe('WorkDetailsReport', () => {
  it('shows each rep with working days, field days, visits, leave, meeting, other, no update', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={['Alpha', 'Beta']} />)
    await screen.findByText('Karthik R')
    // working days 6 (2,3,4,5,6,9) · field 2 · visits 13 · leave 1 · meeting 0 · other 1 (training) · no update 2 (6, 9)
    expect(cells(rowOf('Karthik R'))).toEqual(['6', '2', '13', '1', '0', '1', '2'])
    expect(cells(rowOf('Divya M'))).toEqual(['6', '1', '3', '0', '0', '0', '5'])
  })

  it('Reps / Area managers tabs', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={[]} />)
    await screen.findByText('Karthik R')
    expect(screen.queryByText('Udayan')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Area managers' }))
    expect(await screen.findByText('Udayan')).toBeInTheDocument()
    expect(screen.queryByText('Karthik R')).not.toBeInTheDocument()
  })

  it('tapping a person shows every day: the marked days with their notes', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={[]} />)
    fireEvent.click(await screen.findByText('Karthik R'))
    const panel = await screen.findByRole('dialog', { name: 'Day by day' })
    expect(within(panel).getByText(/Day by day · Karthik R/)).toBeInTheDocument()
    expect(within(panel).getByText('Zonal review')).toBeInTheDocument()
    expect(within(panel).getByText('Fever')).toBeInTheDocument()
    expect(within(panel).getByText(/Meeting · 4 visits/)).toBeInTheDocument()   // a meeting day that also had visits
  })

  it('the day-by-day pop-up closes with the X', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={[]} />)
    fireEvent.click(await screen.findByText('Karthik R'))
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Day by day' })).not.toBeInTheDocument())
  })

  it('changing the month or the division asks the server again', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={['Alpha', 'Beta']} />)
    await screen.findByText('Karthik R')
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-10' } })
    await waitFor(() => expect(getWorkDetailsAction).toHaveBeenCalledWith({ month: '2026-10', division: null }))
    fireEvent.change(screen.getByLabelText('Division'), { target: { value: 'Beta' } })
    await waitFor(() => expect(getWorkDetailsAction).toHaveBeenCalledWith({ month: '2026-10', division: 'Beta' }))
  })

  it('a division manager sees a fixed division and no picker', async () => {
    render(<WorkDetailsReport todayIST="2026-11-09" divisions={['Alpha', 'Beta']} lockedDivision="Beta" />)
    await screen.findByText('Karthik R')
    expect(screen.queryByLabelText('Division')).not.toBeInTheDocument()
    expect(screen.getByText('Beta')).toBeInTheDocument()
  })
})
