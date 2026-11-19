// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { Doctor, DailyPlan } from '@/types/database'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }))
vi.mock('../../doctors/DoctorDetailsModal', () => ({ DoctorDetailsModal: () => null }))

import { FollowupsClientQueue } from '../FollowupsClientQueue'
import { getTodayIST } from '@/lib/utils'
import { addDays } from '@/lib/dates'
import { followupRange } from '@/lib/followupRange'

const today = getTodayIST()
const doc = (id: string, name: string): Doctor => ({ id, name, specialty: 'GP', assigned_rep_id: 'r1', status: 'active' } as unknown as Doctor)
const plan = (id: string, doctorId: string, date: string): DailyPlan =>
  ({ id, rep_id: 'r1', doctor_id: doctorId, plan_date: date, planned_by_role: 'rep', status: 'pending', visited_at: null, visit_id: null, created_at: date } as DailyPlan)

describe('FollowupsClientQueue periods', () => {
  it('shows Today, Tomorrow, This week, This month and a date picker', () => {
    render(<FollowupsClientQueue activeDate={today} products={[]} currentUserId="m1" userRole="area_manager" />)
    for (const label of ['Today', 'Tomorrow', 'This week', 'This month']) expect(screen.getByRole('button', { name: label })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pick a date' })).toBeTruthy()
  })

  it('lists one row per doctor per day across the month', () => {
    const { start, end } = followupRange('month', today)
    const d1 = start, d2 = addDays(start, 1) <= end ? addDays(start, 1) : start
    render(
      <FollowupsClientQueue
        activeDate={today} range="month" rangeStart={start} rangeEnd={end}
        products={[]} currentUserId="m1" userRole="area_manager"
        repList={[{ id: 'r1', name: 'Rep One', role: 'rep' }]}
        allDoctorsList={[doc('a', 'Asha'), doc('b', 'Bala')]}
        initialDailyPlans={[plan('p1', 'a', d1), plan('p2', 'a', d2), plan('p3', 'b', d1), plan('p4', 'b', addDays(end, 1))]}
      />
    )
    // a twice (2 days) + b once; the plan after month end is excluded
    expect(screen.getByText(/Planned Itinerary \(3\)/)).toBeTruthy()
  })

  it('team roster shows the rep name and the headquarters on separate lines so nothing is cut off on a phone', () => {
    render(
      <FollowupsClientQueue
        activeDate={today} products={[]} currentUserId="m1" userRole="area_manager"
        repList={[{ id: 'r1', name: 'Esakki Muthu M \u00b7 TIRUNELVELI', role: 'rep' }]}
        allDoctorsList={[doc('a', 'Asha')]}
        initialDailyPlans={[plan('p1', 'a', today)]}
      />
    )
    const roster = screen.getByText(/Team Rep Roster/).parentElement!
    const cell = Array.from(roster.querySelectorAll('tbody td'))[0]
    expect(cell.childNodes[0].textContent).toBe('Esakki Muthu M')
    expect(cell.querySelector('div')?.textContent).toBe('TIRUNELVELI')
    // no single-line ellipsis clipping on the cell
    expect((cell as HTMLElement).style.textOverflow).not.toBe('ellipsis')
  })

  it('the committed legend says orange, like the names', () => {
    render(
      <FollowupsClientQueue
        activeDate={today} products={[]} currentUserId="m1" userRole="area_manager"
        repList={[{ id: 'r1', name: 'Rep One', role: 'rep' }]}
        allDoctorsList={[doc('a', 'Asha')]}
        initialDailyPlans={[plan('p1', 'a', today)]}
      />
    )
    expect(screen.getByText(/Orange doctor names indicate/)).toBeTruthy()
  })
})
