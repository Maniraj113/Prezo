// @vitest-environment jsdom
// Home visits card: managers switch between their own visits and their team's; reps see only their own.
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VisitCountsCard } from '../VisitCountsCard'
import type { VisitCounts } from '@/services/visitCadenceService'

const split = (total: number, twice: number, once: number, never: number) => ({ total, twice, once, never })
const mine: VisitCounts = { visits: 13, total: 1000, twice: 1, once: 11, never: 988, focus: split(250, 0, 3, 247), core: split(382, 1, 8, 373), nonPrescriber: split(368, 0, 0, 368) }
const team: VisitCounts = { visits: 160, total: 1000, twice: 20, once: 200, never: 780, focus: split(250, 10, 90, 150), core: split(382, 8, 70, 304), nonPrescriber: split(368, 2, 40, 326) }

describe('VisitCountsCard', () => {
  it('manager sees My visits first, then My team with the reps’ numbers', () => {
    render(<VisitCountsCard mine={mine} team={team} monthLabel="November" isRep={false} />)
    expect(screen.getByText('13 visits by you this month')).toBeInTheDocument()
    expect(screen.getByText('12 of 1,000 doctors visited by you')).toBeInTheDocument()
    for (const label of ['All', 'Focus', 'Core', 'Non-presc']) expect(screen.getByText(label)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'My team' }))
    expect(screen.getByText('160 team visits this month')).toBeInTheDocument()
    expect(screen.getByText('20 of 1,000 doctors met twice by their reps')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'My visits' }))
    expect(screen.getByText('13 visits by you this month')).toBeInTheDocument()
  })

  it('a rep has no tabs and sees their own numbers', () => {
    render(<VisitCountsCard mine={mine} monthLabel="November" isRep />)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText('13 visits this month')).toBeInTheDocument()
  })

  it('a manager without reps has no team tab', () => {
    render(<VisitCountsCard mine={mine} monthLabel="November" isRep={false} />)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })
})
