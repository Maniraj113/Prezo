import { describe, it, expect } from 'vitest'
import { followupRange } from '../followupRange'

describe('followupRange (IST calendar)', () => {
  it('day is the date itself', () => {
    expect(followupRange('day', '2026-11-04')).toEqual({ start: '2026-11-04', end: '2026-11-04' })
  })
  it('week runs Monday to Sunday', () => {
    expect(followupRange('week', '2026-11-04')).toEqual({ start: '2026-11-02', end: '2026-11-08' }) // Wed
    expect(followupRange('week', '2026-11-08')).toEqual({ start: '2026-11-02', end: '2026-11-08' }) // Sun
    expect(followupRange('week', '2026-11-02')).toEqual({ start: '2026-11-02', end: '2026-11-08' }) // Mon
  })
  it('month is the calendar month', () => {
    expect(followupRange('month', '2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28' })
  })
})
