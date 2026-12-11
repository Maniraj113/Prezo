import { beforeEach, describe, expect, it, vi } from 'vitest'

const q = vi.fn()
vi.mock('@/lib/prezo/db', () => ({ q: (...a: unknown[]) => q(...a) }))
import { OPTIONS, POST } from './route'

const validEvent = {
  visitor_id: 'vis_12345',
  session_id: 'ses_12345',
  event_type: 'pageview',
  page_path: '/',
  utm_source: 'explee',
}

let n = 0
const post = (body: unknown) =>
  POST(
    new Request('http://x/api/site/track', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://prezo.netlify.app',
        'user-agent': 'VitestBrowser/1.0',
        'x-forwarded-for': `10.1.0.${++n}`,
      },
      body: JSON.stringify(body),
    })
  )

beforeEach(() => {
  q.mockReset()
  q.mockResolvedValue([])
})

describe('POST /api/site/track', () => {
  it('stores valid visitor events and returns CORS headers', async () => {
    const res = await post(validEvent)
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://prezo.netlify.app')
    expect(q).toHaveBeenCalledTimes(1)
    expect(q.mock.calls[0][1][0]).toBe('vis_12345')
    expect(q.mock.calls[0][1][7]).toBe('explee')
  })

  it('rejects malformed events without touching DB', async () => {
    const res = await post({ visitor_id: 'a', event_type: 'unknown_evt' })
    expect(res.status).toBe(400)
    expect(q).not.toHaveBeenCalled()
  })

  it('never leaks DB errors to public visitors', async () => {
    q.mockRejectedValue(new Error('relation "site_events" does not exist'))
    const res = await post(validEvent)
    const j = await res.json()
    expect(res.status).toBe(202)
    expect(JSON.stringify(j)).not.toMatch(/site_events|relation/)
  })

  it('answers OPTIONS preflight', async () => {
    const res = await OPTIONS(new Request('http://x/api/site/track', { method: 'OPTIONS' }))
    expect(res.status).toBe(204)
  })
})
