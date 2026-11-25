import { beforeEach, describe, expect, it, vi } from 'vitest'

const q = vi.fn()
vi.mock('@/lib/prezo/db', () => ({ q: (...a: unknown[]) => q(...a) }))
import { POST } from './route'

const good = { name: 'Asha K', company: 'Example Pharma', role: 'Sales head', team_size: '10-50 reps', contact: 'asha@example.com', consent: true }
let n = 0
const post = (body: unknown) => POST(new Request('http://x/api/site/pilot', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++n}` }, body: JSON.stringify(body) }))

beforeEach(() => { q.mockReset(); q.mockResolvedValue([]) })

describe('POST /api/site/pilot', () => {
  it('saves a valid request', async () => {
    const r = await post(good)
    expect(r.status).toBe(200)
    expect(q).toHaveBeenCalledTimes(1)
    expect(q.mock.calls[0][1]).toEqual(['Asha K', 'Example Pharma', 'Sales head', '10-50 reps', 'asha@example.com', null])
  })
  it('rejects an invalid request without touching the database', async () => {
    expect((await post({ ...good, consent: false })).status).toBe(400)
    expect((await post('nonsense')).status).toBe(400)
    expect(q).not.toHaveBeenCalled()
  })
  it('pretends success for a bot that filled the hidden field, and saves nothing', async () => {
    const r = await post({ ...good, website: 'http://spam.example' })
    expect(r.status).toBe(200); expect(q).not.toHaveBeenCalled()
  })
  it('hides database errors from the visitor', async () => {
    q.mockRejectedValue(new Error('relation "site_leads" does not exist'))
    const r = await post(good); const j = await r.json()
    expect(r.status).toBe(503); expect(JSON.stringify(j)).not.toMatch(/site_leads|relation/)
  })
  it('slows a visitor who sends too many', async () => {
    const send = () => POST(new Request('http://x/api/site/pilot', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify(good) }))
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(200)
    expect((await send()).status).toBe(429)
  })
})
