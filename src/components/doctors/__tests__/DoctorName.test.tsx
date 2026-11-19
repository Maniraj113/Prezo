// @vitest-environment jsdom
// One rule for the orange committed name and one class pill, shared by every doctor list.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ClassPill, DoctorName } from '../DoctorName'
import { isCommittedDoctor } from '@/lib/doctorCommitment'

describe('isCommittedDoctor', () => {
  it('commitment date or committed / partially committed status', () => {
    expect(isCommittedDoctor({ converted_date: '2026-11-03' })).toBe(true)
    expect(isCommittedDoctor({ prescribing_status: 'committed' })).toBe(true)
    expect(isCommittedDoctor({ prescribing_status: 'partially_committed' })).toBe(true)
    expect(isCommittedDoctor({ prescribing_status: 'uncommitted', converted_date: null })).toBe(false)
    expect(isCommittedDoctor({ converted_date: '  ' })).toBe(false)
  })
  it('a non-prescriber is never committed', () => {
    expect(isCommittedDoctor({ classification: 'non_prescriber', converted_date: '2026-11-03', prescribing_status: 'committed' })).toBe(false)
  })
})

describe('DoctorName', () => {
  it('is orange when committed and dark otherwise, in the standard name format', () => {
    const { rerender } = render(<DoctorName name="arun kumar" convertedDate="2026-11-03" classification="focus" />)
    expect(screen.getByText('Dr. ARUN KUMAR').parentElement).toHaveStyle({ color: '#EA580C' })
    rerender(<DoctorName name="DR. ARUN KUMAR" classification="focus" />)
    expect(screen.getByText('Dr. ARUN KUMAR').parentElement).toHaveStyle({ color: '#0F172A' })
  })
  it('a caller-supplied committed flag is honoured, except for non-prescribers', () => {
    const { rerender } = render(<DoctorName name="A B" committed classification="core" />)
    expect(screen.getByText('Dr. A B').parentElement).toHaveStyle({ color: '#EA580C' })
    rerender(<DoctorName name="A B" committed classification="non_prescriber" />)
    expect(screen.getByText('Dr. A B').parentElement).toHaveStyle({ color: '#0F172A' })
  })
  it('links to the doctor profile when given an href', () => {
    render(<DoctorName name="A B" href="/dashboard/doctors/d1" />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/dashboard/doctors/d1')
  })
})

describe('ClassPill', () => {
  it('uses the same words everywhere', () => {
    const { rerender } = render(<ClassPill classification="focus" />)
    expect(screen.getByText('Focus')).toBeInTheDocument()
    rerender(<ClassPill classification="non_prescriber" short />)
    expect(screen.getByText('Non-presc')).toBeInTheDocument()
    rerender(<ClassPill classification="non_prescriber" />)
    expect(screen.getByText('Non-prescriber')).toBeInTheDocument()
  })
})
