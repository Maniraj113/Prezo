// @vitest-environment jsdom
// Onboard Doctor: a division manager can only onboard into their own division; the CEO sees every division.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

vi.mock('@/app/dashboard/doctors/actions', () => ({ onboardDoctorAction: vi.fn() }))
vi.mock('@/lib/config/tenant', () => ({
  getTenantDivisions: () => ['Alpha', 'Beta', 'Kerala'],
  getDefaultDivision: () => 'Alpha',
}))

import { NewDoctorModal } from '../NewDoctorModal'

const props = { isOpen: true, onClose: () => {}, onSuccess: () => {}, repId: 'dm1', repList: [] }
const divisionOptions = () => Array.from(screen.getByDisplayValue(/Alpha|Beta|Kerala/).querySelectorAll('option')).map(o => o.textContent)

describe('NewDoctorModal division', () => {
  it('division manager: only their own division', () => {
    render(<NewDoctorModal {...props} userRole="division_manager" division="Beta" />)
    expect(divisionOptions()).toEqual(['Beta'])
  })
  it('CEO: every division', () => {
    render(<NewDoctorModal {...props} userRole="ceo" division="Beta" />)
    expect(divisionOptions()).toEqual(['Alpha', 'Beta', 'Kerala'])
  })
})

describe('NewDoctorModal name', () => {
  it('"Dr. " is there before anything is typed', () => {
    render(<NewDoctorModal {...props} userRole="ceo" division="Beta" />)
    expect(nameBox().value).toBe('Dr. ')
  })
  it('the "Dr. " cannot be erased', () => {
    render(<NewDoctorModal {...props} userRole="ceo" division="Beta" />)
    fireEvent.change(nameBox(), { target: { value: '' } })
    expect(nameBox().value).toBe('Dr. ')
  })
  const nameBox = () => screen.getByPlaceholderText(/Type the name/) as HTMLInputElement
  it('typing a name brings Dr. and capitals by itself', () => {
    render(<NewDoctorModal {...props} userRole="division_manager" division="Beta" />)
    fireEvent.change(nameBox(), { target: { value: 'a' } })
    expect(nameBox().value).toBe('Dr. A')
    fireEvent.change(nameBox(), { target: { value: 'DR. arun kumar i' } })
    expect(nameBox().value).toBe('Dr. ARUN KUMAR I')
  })
  it('a typed or pasted "Dr." is not doubled', () => {
    render(<NewDoctorModal {...props} userRole="ceo" division="Beta" />)
    fireEvent.change(nameBox(), { target: { value: 'dr.meena s' } })
    expect(nameBox().value).toBe('Dr. MEENA S')
  })
})

describe('NewDoctorModal representatives follow the division', () => {
  const reps = [
    { id: 'r1', name: 'Ravi', division: 'Alpha', headquarters: 'ANNA NAGAR' },
    { id: 'r2', name: 'Suman', division: 'Beta', headquarters: 'MADURAI' },
    { id: 'r3', name: 'Manoj', division: 'Beta', headquarters: 'TRICHY' },
  ]
  const repOptions = () => Array.from((screen.getByDisplayValue(/Ravi|Suman|Manoj/) as HTMLSelectElement).querySelectorAll('option')).map(o => o.textContent)
  it('shows only the reps of the chosen division and follows a change', () => {
    render(<NewDoctorModal {...props} repList={reps} userRole="ceo" division="Alpha" />)
    expect(repOptions()).toHaveLength(1)
    expect(repOptions()[0]).toMatch(/Ravi/)
    fireEvent.change(screen.getByDisplayValue('Alpha'), { target: { value: 'Beta' } })
    expect(repOptions()).toHaveLength(2)
    expect(repOptions().join()).not.toMatch(/Ravi/)
  })
  it('a division without reps says so', () => {
    render(<NewDoctorModal {...props} repList={reps} userRole="ceo" division="Alpha" />)
    fireEvent.change(screen.getByDisplayValue('Alpha'), { target: { value: 'Kerala' } })
    expect(screen.getByText('No representative in this division')).toBeTruthy()
  })
})
