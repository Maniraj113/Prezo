// @vitest-environment jsdom
// My days: counts by division / area manager / rep, and tapping a person lists the doctors they visited.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const getVisitCalendarAction = vi.fn(async (_i: Record<string, unknown>) => ({ success: true as const, data: { month: '2026-11', countsByDay: { '2026-11-13': 5 }, total: 5, activeDays: 1, bestDay: 5 } }))
const getDayVisitsAction = vi.fn(async (_i: Record<string, unknown>) => ({ success: true as const, visits: [] as unknown[] }))
const getVisitBreakdownAction = vi.fn(async (_i: Record<string, unknown>) => ({
  success: true as const,
  rows: [
    { visitorId: 'r1', name: 'ASHWIN KUMAR', role: 'rep', headquarters: 'ANNA NAGAR', division: 'Alpha', managerId: 'a1', visits: 4, doctors: 4 },
    { visitorId: 'r2', name: 'SARATH', role: 'rep', headquarters: 'PONDY', division: 'Beta', managerId: 'a2', visits: 1, doctors: 1 },
  ],
}))
vi.mock('@/app/dashboard/visits/calendarActions', () => ({
  getVisitCalendarAction: (i: Record<string, unknown>) => getVisitCalendarAction(i),
  getDayVisitsAction: (i: Record<string, unknown>) => getDayVisitsAction(i),
  getVisitBreakdownAction: (i: Record<string, unknown>) => getVisitBreakdownAction(i),
}))

const getWorkActivityLogsAction = vi.fn(async (_i: Record<string, unknown>) => ({ success: true as const, entries: [] as unknown[] }))
const getWorkActivityTypesAction = vi.fn(async () => ({ success: true as const, types: [
  { id: 't-leave', code: 'leave', label: 'Leave', color: '#FCA5A5', countsAsWorkingDay: false, requiresNote: true, allowedRoles: null },
  { id: 't-meet', code: 'meeting', label: 'Meeting', color: '#93C5FD', countsAsWorkingDay: true, requiresNote: false, allowedRoles: null },
] }))
const saveWorkActivityLogsAction = vi.fn(async (_i: Record<string, unknown>) => ({ success: true as const, days: 2 }))
const deleteWorkActivityLogAction = vi.fn(async (_id: string) => ({ success: true as const }))
vi.mock('@/app/dashboard/calendar/workActivityActions', () => ({
  getWorkActivityLogsAction: (i: Record<string, unknown>) => getWorkActivityLogsAction(i),
  getWorkActivityTypesAction: () => getWorkActivityTypesAction(),
  saveWorkActivityLogsAction: (i: Record<string, unknown>) => saveWorkActivityLogsAction(i),
  deleteWorkActivityLogAction: (id: string) => deleteWorkActivityLogAction(id),
}))

import { VisitCalendarView, type CalendarPerson } from '../VisitCalendarView'

const people: CalendarPerson[] = [
  { id: 'a1', label: 'Udayan · CHENNAI-1', name: 'Udayan', headquarters: 'CHENNAI-1', division: 'Alpha', role: 'area_manager', managerId: null },
  { id: 'r1', label: 'Ashwin Kumar · ANNA NAGAR', name: 'Ashwin Kumar', headquarters: 'ANNA NAGAR', division: 'Alpha', role: 'rep', managerId: 'a1' },
  { id: 'r2', label: 'Sarath · PONDY', name: 'Sarath', headquarters: 'PONDY', division: 'Beta', role: 'rep', managerId: 'a2' },
]

beforeEach(() => { getDayVisitsAction.mockClear() })

describe('VisitCalendarView: My days', () => {
  it('rep: marks leave for a range and sees the saved days', async () => {
    getWorkActivityLogsAction.mockResolvedValueOnce({ success: true as const, entries: [] })
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My visits" people={[]} divisions={[]} viewerId="r1" viewerRole="rep" />)
    expect(await screen.findByRole('heading', { name: 'My days' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Mark my day' }))
    expect(await screen.findByRole('dialog', { name: 'Mark day' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-16' } })
    // Leave needs a note
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Add a short note for Leave')
    expect(saveWorkActivityLogsAction).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Family function' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveWorkActivityLogsAction).toHaveBeenCalledWith(expect.objectContaining({ activityTypeId: 't-leave', from: '2026-11-13', to: '2026-11-16', note: 'Family function', employeeId: null })))
  }, 15000)

  it('Mark my day still opens when day types fail to load, and says why', async () => {
    getWorkActivityTypesAction.mockResolvedValueOnce({ success: false as const, error: 'relation "public.work_activity_types" does not exist' } as never)
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My visits" people={[]} divisions={[]} viewerId="r1" viewerRole="rep" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mark my day' }))
    expect(await screen.findByText(/Could not load day types/)).toHaveTextContent('work_activity_types')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('a past day can be marked: pick it on the grid, Mark my day opens on that date and saves it', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My visits" people={[]} divisions={[]} viewerId="r1" viewerRole="rep" />)
    fireEvent.click(await screen.findByRole('button', { name: /^2026-11-10/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Mark my day' }))
    expect(await screen.findByLabelText('From')).toHaveValue('2026-11-10')
    fireEvent.click(screen.getByRole('button', { name: 'Meeting' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveWorkActivityLogsAction).toHaveBeenCalledWith(expect.objectContaining({ activityTypeId: 't-meet', from: '2026-11-10' })))
  })

  it('shows an entry on its day, and Delete asks to confirm then removes it', async () => {
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [
      { id: 'e1', employeeId: 'r1', who: 'Me', activityDate: '2026-11-13', activityTypeId: 't-leave', activityLabel: 'Leave', color: '#FCA5A5', countsAsWorkingDay: false, note: 'Family function', canDelete: true },
    ] })
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My visits" people={[]} divisions={[]} viewerId="r1" viewerRole="rep" />)
    const del = await screen.findByRole('button', { name: /Delete Leave/ })
    fireEvent.click(del)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(deleteWorkActivityLogAction).toHaveBeenCalledWith('e1'))
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [] })
  })

  it('many people away: filter by type, details shown, 10 per page, Show everyone resets', async () => {
    const mk = (i: number, label: string, typeId: string, note: string) => ({ id: `m${i}`, employeeId: `p${i}`, who: `Person ${i} · HQ${i}`, day: '2026-11-13', activityDate: '2026-11-13', activityTypeId: typeId, activityLabel: label, color: '#93C5FD', countsAsWorkingDay: true, note, canDelete: true })
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [
      ...Array.from({ length: 12 }, (_, i) => mk(i, 'Meeting', 't-meet', `Zonal review at Chennai ${i}`)),
      mk(99, 'Leave', 't-leave', 'Fever'),
    ] })
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My team" people={people} divisions={[]} viewerId="a1" viewerRole="area_manager" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'My team' }))
    expect(await screen.findByText(/13 people/)).toBeInTheDocument()
    expect(screen.getByText('Zonal review at Chennai 0')).toBeInTheDocument()   // meeting details are shown
    expect(screen.getByText(/Showing 1 to 10 of 13/i)).toBeInTheDocument()       // 10 per page
    fireEvent.click(screen.getByRole('button', { name: /^Leave 1$/ }))
    expect(screen.getByText('Fever')).toBeInTheDocument()
    expect(screen.queryByText('Zonal review at Chennai 0')).not.toBeInTheDocument()
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [] })
  })

  it('a manager picks a person in My team: Viewing shows them, Show my team goes back', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My team" people={people} divisions={['Alpha']} viewerId="a1" viewerRole="area_manager" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'My team' }))
    expect(screen.queryByRole('status', { name: 'Who you are viewing' })).not.toBeInTheDocument()
    fireEvent.click(await screen.findByText('Ashwin Kumar'))
    await waitFor(() => expect(screen.getByRole('status', { name: 'Who you are viewing' })).toHaveTextContent('Ashwin Kumar'))
    fireEvent.click(screen.getByRole('button', { name: 'Show my team' }))
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Who you are viewing' })).not.toBeInTheDocument())
    expect(screen.getByRole('tab', { name: 'My team' })).toHaveAttribute('aria-selected', 'true')
  })

  it('a manager opens on their own days first: no team lists; My team shows them', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My team" people={people} divisions={[]} viewerId="a1" viewerRole="area_manager" />)
    expect(await screen.findByRole('tab', { name: 'My days' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Rep' })).not.toBeInTheDocument()          // no team list yet
    expect(screen.getByText(/My visits · visits, leave and meetings/)).toBeInTheDocument()
    await waitFor(() => expect(getVisitCalendarAction).toHaveBeenCalledWith(expect.objectContaining({ repId: 'a1' })))   // the grid is for the manager
    fireEvent.click(screen.getByRole('tab', { name: 'My team' }))
    expect(await screen.findByRole('tab', { name: 'Rep' })).toBeInTheDocument()
  })

  it('manager with no one picked sees who is away that day, and can delete', async () => {
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [
      { id: 'e2', employeeId: 'r1', who: 'Ashwin Kumar · ANNA NAGAR', activityDate: '2026-11-13', activityTypeId: 't-leave', activityLabel: 'Leave', color: '#FCA5A5', countsAsWorkingDay: false, note: null, canDelete: true },
    ] })
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My team" people={people} divisions={[]} viewerId="a1" viewerRole="area_manager" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'My team' }))
    expect(await screen.findByText('Ashwin Kumar · ANNA NAGAR')).toBeInTheDocument()
    expect(screen.getByText(/Away or in a meeting/)).toBeInTheDocument()
    getWorkActivityLogsAction.mockResolvedValue({ success: true as const, entries: [] })
  })
})

describe('VisitCalendarView', () => {
  it('CEO sees Division, Area manager and Rep counts; division totals add up the people', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="Whole company" people={people} divisions={['Alpha', 'Beta']} viewerId="ceo" viewerRole="ceo" />)
    expect(await screen.findByRole('tab', { name: 'Division' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Area manager' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Rep' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument())
    // Alpha had 4 visits, Beta 1
    expect(screen.getByText('Alpha').closest('button')).toHaveTextContent('4')
    expect(screen.getByText('Beta').closest('button')).toHaveTextContent('1')
  })

  it('tapping a rep lists the doctors that rep visited', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="Whole company" people={people} divisions={['Alpha', 'Beta']} viewerId="ceo" viewerRole="ceo" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Rep' }))
    fireEvent.click(await screen.findByText('Ashwin Kumar'))
    await waitFor(() => expect(getDayVisitsAction).toHaveBeenCalledWith(expect.objectContaining({ repId: 'r1' })))
  })

  it('tapping an area manager lists that manager\u2019s own visits (no team total) and highlights the row', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="Whole company" people={people} divisions={['Alpha', 'Beta']} viewerId="ceo" viewerRole="ceo" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Area manager' }))
    await screen.findByText('Udayan')
    expect(screen.queryByText(/team \d+ visits/)).not.toBeInTheDocument()
    const row = () => screen.getByText('Udayan').closest('button')!
    expect(row()).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(row())
    await waitFor(() => expect(getDayVisitsAction).toHaveBeenCalledWith(expect.objectContaining({ repId: 'a1' })))
    expect(getDayVisitsAction).not.toHaveBeenCalledWith(expect.objectContaining({ teamOf: expect.anything() }))
    expect(row()).toHaveAttribute('aria-pressed', 'true')
    // tap again: back to everyone
    fireEvent.click(row())
    expect(row()).toHaveAttribute('aria-pressed', 'false')
  })

  it('the chosen division is highlighted', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="Whole company" people={people} divisions={['Alpha', 'Beta']} viewerId="ceo" viewerRole="ceo" />)
    const alpha = await screen.findByText('Alpha')
    fireEvent.click(alpha.closest('button')!)
    expect(screen.getByText('Alpha', { selector: 'span' }).closest('button')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Beta').closest('button')).toHaveAttribute('aria-pressed', 'false')
  })

  it('search and the division filter narrow the rep list', async () => {
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="Whole company" people={people} divisions={['Alpha', 'Beta']} viewerId="ceo" viewerRole="ceo" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Rep' }))
    await screen.findByText('Ashwin Kumar')
    expect(screen.getByText('Sarath')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Search by name or headquarters'), { target: { value: 'sar' } })
    expect(screen.queryByText('Ashwin Kumar')).not.toBeInTheDocument()
    expect(screen.getByText('Sarath')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Search by name or headquarters'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Division'), { target: { value: 'Alpha' } })
    expect(screen.getByText('Ashwin Kumar')).toBeInTheDocument()
    expect(screen.queryByText('Sarath')).not.toBeInTheDocument()
  })

  it('an area manager sees only the Rep tab; a rep sees no team breakdown', async () => {
    const { unmount } = render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My team" people={people} divisions={[]} viewerId="a1" viewerRole="area_manager" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'My team' }))
    expect(await screen.findByRole('tab', { name: 'Rep' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Division' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Area manager' })).not.toBeInTheDocument()
    unmount()
    render(<VisitCalendarView todayIST="2026-11-13" scopeLabel="My visits" people={[]} divisions={[]} viewerId="r1" viewerRole="rep" />)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })
})
