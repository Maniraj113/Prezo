import { describe, it, expect } from 'vitest'
import { employeeLabel } from '@/lib/utils'

describe('employeeLabel', () => {
  it('shows the name with the headquarters', () => {
    expect(employeeLabel({ name: 'MOHAN G', headquarters: 'ANNA NAGAR' })).toBe('Mohan G · ANNA NAGAR')
  })
  it('accepts the roster spelling of the field', () => {
    expect(employeeLabel({ name: 'AKASH', headquarter: 'ADAYAR' })).toBe('Akash · ADAYAR')
  })
  it('shows only the name when there is no headquarters', () => {
    expect(employeeLabel({ name: 'ELAN', headquarters: null })).toBe('Elan')
    expect(employeeLabel({ name: 'ELAN', headquarter: 'Unassigned' })).toBe('Elan')
  })
  it('is empty for a missing employee', () => {
    expect(employeeLabel(undefined)).toBe('')
  })
  it('shows VACANT for inactive employees or employees named VACANT', () => {
    expect(employeeLabel({ name: 'VACANT', headquarters: 'MYLAPORE' })).toBe('VACANT · MYLAPORE')
    expect(employeeLabel({ name: 'SARAVANAN R', headquarters: 'MYLAPORE', status: 'inactive' })).toBe('VACANT · MYLAPORE')
    expect(employeeLabel({ name: 'VACANT', headquarters: null })).toBe('VACANT')
  })
})
