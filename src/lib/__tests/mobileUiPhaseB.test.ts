import { describe, it, expect } from 'vitest'
import { getRoleNavItems } from '../config/nav'

describe('Phase B Mobile UI Navigation (G-06, DEC-3)', () => {
  it('returns navigation items with center Doctors action for sales reps', () => {
    const items = getRoleNavItems('rep')
    expect(items).toHaveLength(5)
    expect(items[2].key).toBe('doctors')
    expect(items[2].isCenterAction).toBe(true)
    expect(items[2].label).toBe('Doctors')
    expect(items.map(i => i.label)).toEqual(['Home', 'Plan', 'Doctors', 'Visits', 'My days'])
  })

  it('returns consistent navigation items for managers and executives', () => {
    const mgrItems = getRoleNavItems('manager')
    expect(mgrItems).toHaveLength(5)
    expect(mgrItems[2].isCenterAction).toBe(true)

    const ceoItems = getRoleNavItems('ceo')
    expect(ceoItems).toHaveLength(5)
    expect(ceoItems[2].isCenterAction).toBe(true)

    const adminItems = getRoleNavItems('admin')
    expect(adminItems).toHaveLength(5)
    expect(adminItems[2].isCenterAction).toBe(true)
  })

  it('correctly links Home, Plan, Doctors, Visits, and Calendar to their routes', () => {
    const items = getRoleNavItems('rep')
    expect(items[0].href).toBe('/dashboard')
    expect(items[1].href).toBe('/dashboard/planner')
    expect(items[2].href).toBe('/dashboard/doctors')
    expect(items[3].href).toBe('/dashboard/visits')
    expect(items[4].href).toBe('/dashboard/calendar')
  })

  it('gives area and division managers My days and Follow-up in the bottom bar (Visit Log and Sales move to the side menu)', () => {
    for (const role of ['area_manager', 'division_manager']) {
      const items = getRoleNavItems(role)
      expect(items.map(i => i.label)).toEqual(['Home', 'Plan', 'Doctors', 'My days', 'Followup'])
      expect(items[4].href).toBe('/dashboard/followups')
    }
  })
})
