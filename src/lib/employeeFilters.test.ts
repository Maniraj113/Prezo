import { describe, it, expect } from 'vitest'
import type { Employee } from '@/types/database'
import { filterEmployees, employeeDivisions, NO_EMPLOYEE_FILTERS } from './employeeFilters'

const e = (o: Partial<Employee>): Employee => ({
  id: 'x', name: 'N', role: 'rep', manager_id: null, headquarters: null, phone: null, email: 'n@x.com', employee_id: null,
  created_at: '', auth_user_id: null, manager_employee_id: null, division: 'Beta', status: 'active', ...o,
})
const list = [
  e({ id: '1', name: 'Dhanraj', employee_id: 'MEU0014', headquarters: 'CHENNAI-3', division: 'Alpha' }),
  e({ id: '2', name: 'Suman', employee_id: 'MEU0201', headquarters: 'MADURAI', division: 'Beta', status: 'inactive' }),
  e({ id: '3', name: 'Udayan', role: 'area_manager', headquarters: 'MADURAI', division: 'Beta' }),
]
const ids = (f: Partial<typeof NO_EMPLOYEE_FILTERS>) => filterEmployees(list, { ...NO_EMPLOYEE_FILTERS, ...f }).map(x => x.id)

describe('filterEmployees', () => {
  it('no filter returns everyone, offboarded people last', () => expect(ids({})).toEqual(['1', '3', '2']))
  it('searches name, employee id and headquarters', () => {
    expect(ids({ search: 'dhan' })).toEqual(['1'])
    expect(ids({ search: 'meu0201' })).toEqual(['2'])
    expect(ids({ search: 'madurai' })).toEqual(['3', '2'])
  })
  it('filters by role, division and status together', () => {
    expect(ids({ role: 'rep' })).toEqual(['1', '2'])
    expect(ids({ division: 'beta' })).toEqual(['3', '2'])
    expect(ids({ status: 'inactive' })).toEqual(['2'])
    expect(ids({ role: 'rep', division: 'Beta', status: 'active' })).toEqual([])
  })
})
describe('employeeDivisions', () => {
  it('lists each division once, sorted', () => expect(employeeDivisions(list)).toEqual(['Alpha', 'Beta']))
})
