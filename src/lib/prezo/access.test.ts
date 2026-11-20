import { afterEach, describe, expect, it, vi } from 'vitest'

const getSession = vi.fn()
vi.mock('@/lib/auth-server', () => ({ getSession: () => getSession() }))

import { authorizeRep, prezoDemoOpen } from './access'

afterEach(() => { vi.unstubAllEnvs(); getSession.mockReset() })

describe('who may use the card API', () => {
  it('local development and tests are open', async () => {
    expect(prezoDemoOpen()).toBe(true)
    expect(await authorizeRep('r1')).toEqual({ ok: true })
    expect(getSession).not.toHaveBeenCalled()
  })

  it('a deployed app refuses anonymous visitors, so nobody can burn AI credits from the internet', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    getSession.mockResolvedValue(null)
    expect(await authorizeRep('r1')).toMatchObject({ ok: false, status: 401 })
  })

  it('a rep can open their own cards but not another rep\'s', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    getSession.mockResolvedValue({ profile: { id: 'r1', role: 'rep' } })
    expect(await authorizeRep('r1')).toEqual({ ok: true })
    expect(await authorizeRep('r2')).toMatchObject({ ok: false, status: 403 })
  })

  it('managers and the CEO can open any rep\'s card', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    for (const role of ['area_manager', 'division_manager', 'ceo']) {
      getSession.mockResolvedValue({ profile: { id: 'boss', role } })
      expect(await authorizeRep('r9')).toEqual({ ok: true })
    }
  })

  it('an explicit demo switch opens a deployed app on purpose', async () => {
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('PREZO_DEMO_OPEN', 'true')
    expect(await authorizeRep('r1')).toEqual({ ok: true })
  })
})
