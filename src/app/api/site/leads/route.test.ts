import { beforeEach, describe, expect, it, vi } from 'vitest'

const getSession = vi.fn()
const getSiteTrackingData = vi.fn()
const q = vi.fn()

vi.mock('@/lib/auth-server', () => ({ getSession: () => getSession() }))
vi.mock('@/services/siteTrackingService', () => ({ getSiteTrackingData: (d: number) => getSiteTrackingData(d) }))
vi.mock('@/lib/prezo/db', () => ({ q: (...a: unknown[]) => q(...a) }))

import { GET, PATCH } from './route'

beforeEach(() => {
  getSession.mockReset()
  getSiteTrackingData.mockReset()
  q.mockReset()
})

describe('/api/site/leads', () => {
  it('returns 401 when unauthenticated', async () => {
    getSession.mockResolvedValue(null)
    const res = await GET(new Request('http://x/api/site/leads'))
    expect(res.status).toBe(401)
  })

  it('returns 403 for field reps without admin/ops access', async () => {
    getSession.mockResolvedValue({
      user: { id: 'u1' },
      profile: { role: 'rep', employee_id: 'REP001', email: 'rep@example.com' },
    })
    const res = await GET(new Request('http://x/api/site/leads'))
    expect(res.status).toBe(403)
  })

  it('returns leads and tracking summary for admin', async () => {
    getSession.mockResolvedValue({
      user: { id: 'u2' },
      profile: { role: 'admin', employee_id: 'ADM001', email: 'admin@example.com' },
    })
    getSiteTrackingData.mockResolvedValue({ days: 30, leads: [], summary: { totalLeads: 0 } })
    const res = await GET(new Request('http://x/api/site/leads?days=7'))
    expect(res.status).toBe(200)
    expect(getSiteTrackingData).toHaveBeenCalledWith(7)
  })

  it('allows admin to update lead status and notes', async () => {
    getSession.mockResolvedValue({
      user: { id: 'u2' },
      profile: { role: 'ceo', employee_id: 'CEO001', email: 'ceo@example.com' },
    })
    q.mockResolvedValue([{ id: '11111111-1111-4111-8111-111111111111' }])
    const res = await PATCH(
      new Request('http://x/api/site/leads', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: '11111111-1111-4111-8111-111111111111',
          status: 'qualified',
          notes: 'Booked call for Tuesday',
        }),
      })
    )
    expect(res.status).toBe(200)
    expect(q).toHaveBeenCalledTimes(1)
  })
})
