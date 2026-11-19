// @vitest-environment jsdom
// Streak, points, rank and the leaderboard are not shown to a division manager.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { VisitCadencePanel } from '../VisitCadencePanel'
import type { CadenceOverview, VisitCounts } from '@/services/visitCadenceService'

const split = { total: 10, twice: 1, once: 2, never: 7 }
const counts: VisitCounts = { visits: 5, ...split, newlyCommitted: 2, focusNewlyCommitted: 1 }
const data = (role: string) => ({
  month: '2026-11', monthLabel: 'November 2026', counts,
  me: { role, streakDays: 3, points: 120, rank: 2, peers: 5, coverage: 40, badge: null, scopeDoctors: 10, doctorsMet: 4, ownVisits: 5 },
  leaders: [
    { employeeId: 'a', name: 'ONE', rank: 1, coverage: 50, streakDays: 3, points: 200, doctorsMet: 5, scopeDoctors: 10, isMe: false },
    { employeeId: 'b', name: 'TWO', rank: 2, coverage: 40, streakDays: 2, points: 120, doctorsMet: 4, scopeDoctors: 10, isMe: true },
  ],
}) as unknown as CadenceOverview

describe('VisitCadencePanel', () => {
  it('shows streak, points, rank and the leaderboard to an area manager', () => {
    render(<VisitCadencePanel data={data('area_manager')} counts={counts} />)
    expect(screen.getByText('Day streak')).toBeInTheDocument()
    expect(screen.getAllByText('Points').length).toBeGreaterThan(0)
    expect(screen.getByText(/Top reps/)).toBeInTheDocument()
  })
  it('hides them for a division manager but keeps newly committed', () => {
    render(<VisitCadencePanel data={data('division_manager')} counts={counts} />)
    expect(screen.queryByText('Day streak')).not.toBeInTheDocument()
    expect(screen.queryAllByText('Points')).toHaveLength(0)
    expect(screen.queryByText(/Top reps/)).not.toBeInTheDocument()
    expect(screen.getByText('Newly committed')).toBeInTheDocument()
  })
})
