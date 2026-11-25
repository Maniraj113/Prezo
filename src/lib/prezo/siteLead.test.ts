import { describe, expect, it } from 'vitest'
import { makeThrottle, SiteLead } from './siteLead'

const ok = { name: 'Asha K', company: 'Example Pharma', role: 'Sales head', team_size: '10-50 reps', contact: 'asha@example.com', consent: true }

describe('site lead', () => {
  it('accepts a complete request with an email or a phone number', () => {
    expect(SiteLead.safeParse(ok).success).toBe(true)
    expect(SiteLead.safeParse({ ...ok, contact: '+91 98765 43210' }).success).toBe(true)
  })
  it('rejects a missing consent, a bad contact, an unknown choice and over-long text', () => {
    expect(SiteLead.safeParse({ ...ok, consent: false }).success).toBe(false)
    expect(SiteLead.safeParse({ ...ok, contact: 'call me' }).success).toBe(false)
    expect(SiteLead.safeParse({ ...ok, role: 'CEO' }).success).toBe(false)
    expect(SiteLead.safeParse({ ...ok, message: 'x'.repeat(501) }).success).toBe(false)
  })
  it('allows five requests an hour per visitor, then waits, and forgets after the window', () => {
    let t = 0; const allow = makeThrottle(5, 3600_000, () => t)
    for (let i = 0; i < 5; i++) expect(allow('a')).toBe(true)
    expect(allow('a')).toBe(false); expect(allow('b')).toBe(true)
    t = 3600_001; expect(allow('a')).toBe(true)
  })
})
