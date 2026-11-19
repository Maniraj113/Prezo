// Search and filters of the Employees screen, in one place so the table and the CSV export agree.
import type { Employee } from '@/types/database'

export type EmployeeFilters = {
  search: string
  /** 'all' or a role such as 'rep' */
  role: string
  /** 'all' or a division name */
  division: string
  status: 'all' | 'active' | 'inactive'
}

export const NO_EMPLOYEE_FILTERS: EmployeeFilters = { search: '', role: 'all', division: 'all', status: 'all' }

export function filterEmployees(list: Employee[], f: EmployeeFilters): Employee[] {
  const q = f.search.trim().toLowerCase()
  const matches = list.filter(e => {
    if (f.role !== 'all' && e.role !== f.role) return false
    if (f.division !== 'all' && (e.division || '').toLowerCase() !== f.division.toLowerCase()) return false
    if (f.status !== 'all' && (e.status || 'active') !== f.status) return false
    if (!q) return true
    return [e.name, e.email, e.employee_id, e.headquarters, e.territory, e.phone].some(v => (v || '').toLowerCase().includes(q))
  })
  // People in post first, offboarded people at the bottom (the sort is stable, so the original order is kept within each group)
  return matches.sort((a, b) => Number(a.status === 'inactive') - Number(b.status === 'inactive'))
}

/** Divisions that exist in the list, sorted, for the filter dropdown. */
export function employeeDivisions(list: Employee[]): string[] {
  return Array.from(new Set(list.map(e => e.division).filter(Boolean))).sort()
}
