import { beforeEach, describe, expect, it, vi } from 'vitest'

const q = vi.fn()
vi.mock('@/lib/prezo/db', () => ({ q: (...a: unknown[]) => q(...a) }))
import { OPTIONS, POST } from './route'

const good = {
  name: 'Asha K',
  company: 'Example Pharma',
  role: 'Sales head',
  team_size: '10-50 reps',
  contact: 'asha@example.com',
  consent: true,
}

let n = 0
const post = (body: unknown, origin = 'https://prezo.netlify.app') =>
  POST(
    new Request('http://x/api/site/pilot', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'x-forwarded-for': `10.0.0.${++n}`,
      },
      body: JSON.stringify(body),
    })
  )

beforeEach(() => {
  q.mockReset()
  q.mockResolvedValue([])
})

describe('POST /api/site/pilot', () => {
  it('saves a valid request with optional UTM fields and CORS headers', async () => {
    const r = await post({ ...good, utm_source: 'explee', utm_campaign: 'tn_pharma' })
    expect(r.status).toBe(200)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://prezo.netlify.app')
    expect(q).toHaveBeenCalledTimes(1)
    expect(q.mock.calls[0][1]).toEqual([
      'Asha K',
      'Example Pharma',
      'Sales head',
      '10-50 reps',
      'asha@example.com',
      null,
      null,
      'explee',
      null,
      'tn_pharma',
      null,
      null,
    ])
  })

  it('falls back to base 6 columns if 08_site_tracking.sql has not been applied yet', async () => {
    const missingCol = Object.assign(new Error('column "utm_source" does not exist'), { code: '42703' })
    q.mockRejectedValueOnce(missingCol).mockResolvedValueOnce([])
    const r = await post(good)
    expect(r.status).toBe(200)
    expect(q).toHaveBeenCalledTimes(2)
    expect(q.mock.calls[1][1]).toEqual(['Asha K', 'Example Pharma', 'Sales head', '10-50 reps', 'asha@example.com', null])
  })

  it('rejects an invalid request without touching the database', async () => {
    expect((await post({ ...good, consent: false })).status).toBe(400)
    expect((await post('nonsense')).status).toBe(400)
    expect(q).not.toHaveBeenCalled()
  })

  it('pretends success for a bot that filled the hidden field, and saves nothing', async () => {
    const r = await post({ ...good, website: 'http://spam.example' })
    expect(r.status).toBe(200)
    expect(q).not.toHaveBeenCalled()
  })

  it('hides database errors from the visitor', async () => {
    q.mockRejectedValue(new Error('relation "site_leads" does not exist'))
    const r = await post(good)
    const j = await r.json()
    expect(r.status).toBe(503)
    expect(JSON.stringify(j)).not.toMatch(/site_leads|relation/)
  })

  it('slows a visitor who sends too many', async () => {
    const send = () =>
      POST(
        new Request('http://x/api/site/pilot', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
          body: JSON.stringify(good),
        })
      )
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(200)
    expect((await send()).status).toBe(429)
  })

  it('handles CORS preflight OPTIONS requests', async () => {
    const res = await OPTIONS(new Request('http://x/api/site/pilot', { method: 'OPTIONS', headers: { origin: 'https://prezo.netlify.app' } }))
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })
})
