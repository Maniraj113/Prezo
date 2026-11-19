import { describe, it, expect } from 'vitest'
import { byDivisionThenVacantLast, type CeoPersonRow } from '../ceoCommandCenterService'

const p = (name: string, division: string, headquarters: string, vacant = false) => ({ name, division, headquarters, vacant }) as CeoPersonRow

describe('People order in the Command Center', () => {
  it('division first, then people in post, vacant positions at the bottom of the division', () => {
    const rows = [
      p('VACANT', 'Alpha', 'ADYAR', true), p('ASHWIN', 'Alpha', 'ANNA NAGAR'), p('VISHNU', 'Beta', 'MADURAI'),
      p('VACANT', 'Alpha', 'CHENNAI', true), p('SATISH', 'Alpha', 'COIMBATORE'), p('MANOJ', 'Beta', 'TRICHY'),
    ]
    expect(rows.sort(byDivisionThenVacantLast).map(r => `${r.division}:${r.vacant ? 'VACANT ' : ''}${r.headquarters}`)).toEqual([
      'Alpha:ANNA NAGAR', 'Alpha:COIMBATORE', 'Alpha:VACANT ADYAR', 'Alpha:VACANT CHENNAI', 'Beta:MADURAI', 'Beta:TRICHY',
    ])
  })
})
