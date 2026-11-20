// @vitest-environment jsdom
// My Doctors: every doctor card has a Prep button next to Log, which opens the Prep (AI) tab.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CompactDoctorRow } from '../CompactDoctorRow'
import type { Doctor } from '@/types/database'

afterEach(cleanup)

const doctor = { id: 'd1', name: 'Dr. FATHIMA KUMAR', specialty: 'Diabetology', city: 'Kochi', area: 'Edappally', classification: 'core', status: 'active' } as unknown as Doctor

describe('CompactDoctorRow: Prep button', () => {
  it('shows Prep next to Log, and Prep opens the prep tab without opening the profile or logging a visit', () => {
    const onPrep = vi.fn(), onLog = vi.fn(), onCard = vi.fn()
    render(<CompactDoctorRow doctor={doctor} onPrepClick={onPrep} onLogVisitClick={onLog} onCardClick={onCard} />)
    const prep = screen.getByRole('button', { name: /Prepare for Dr\. FATHIMA KUMAR/ })
    expect(screen.getByRole('button', { name: /Log visit with/ })).toBeInTheDocument()
    fireEvent.click(prep)
    expect(onPrep).toHaveBeenCalledTimes(1)
    expect(onLog).not.toHaveBeenCalled()
    expect(onCard).not.toHaveBeenCalled() // the card click handler must not also fire
  })

  it('does not show Prep where no handler is given (other screens that reuse the row are unchanged)', () => {
    render(<CompactDoctorRow doctor={doctor} onLogVisitClick={() => {}} />)
    expect(screen.queryByRole('button', { name: /Prepare for/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Log visit with/ })).toBeInTheDocument()
  })
})
