// @vitest-environment jsdom
// Phone cards of the Home team table (division managers use the phone): each person shows their
// headquarters and the All / Focus / Core / Non-prescriber visit splits.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CommandCenterRepCards } from '../CommandCenterRepCards'
import type { RepPerformanceSummary } from '@/services/commandCenterService'

const row = (over: Partial<RepPerformanceSummary>): RepPerformanceSummary => ({
  repId: 'x', repName: 'X', role: 'rep', managerId: null, managerName: null, division: 'Alpha', headquarter: 'ANNA NAGAR',
  totalDoctors: 0, doctorsTwice: 0, doctorsOnce: 0, doctorsNever: 0,
  focusOnlyCount: 0, focusTwice: 0, focusOnce: 0, focusNever: 0,
  coreOnlyCount: 0, coreTwice: 0, coreOnce: 0, coreNever: 0,
  nonPrescriberCount: 0, npTwice: 0, npOnce: 0, npNever: 0,
  newlyCommitted: 0, focusNewlyCommitted: 0, poolVisits: 0, sales: 0, ownVisits: 0, callsDone: 0,
  ...over,
})

describe('CommandCenterRepCards', () => {
  it('shows headquarters and the visit split for every class of a rep', () => {
    render(<CommandCenterRepCards selectedMonth="2026-11" onSelectRep={vi.fn()} reps={[row({
      repId: 'r1', repName: 'ASHWIN KUMAR', totalDoctors: 100, doctorsTwice: 5, doctorsOnce: 58, doctorsNever: 37,
      focusOnlyCount: 25, focusTwice: 5, focusOnce: 15, focusNever: 5,
      coreOnlyCount: 31, coreTwice: 0, coreOnce: 19, coreNever: 12,
      nonPrescriberCount: 44, npTwice: 0, npOnce: 24, npNever: 20,
    })]} />)
    expect(screen.getByText('ASHWIN KUMAR')).toBeInTheDocument()
    expect(screen.getByText(/ANNA NAGAR/)).toBeInTheDocument()
    for (const label of ['All', 'Focus', 'Core', 'Non-presc']) expect(screen.getByText(label)).toBeInTheDocument()
    // Commitment is not repeated here: it is in the "My team" table
    expect(screen.queryByText('Committed')).not.toBeInTheDocument()
  })

  it('an area manager card carries the team’s doctors, not zeros', () => {
    render(<CommandCenterRepCards selectedMonth="2026-11" onSelectRep={vi.fn()} reps={[row({
      repId: 'a1', repName: 'UDAYAN', role: 'area_manager', headquarter: 'CHENNAI-1', totalDoctors: 300, doctorsOnce: 4, doctorsNever: 296,
    })]} />)
    expect(screen.getAllByText(/300 doctors/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('296').length).toBeGreaterThan(0)
  })
})
