import { describe, it, expect, afterEach, vi } from 'vitest'
import { canAccessOpsMonitor } from '../opsMonitor'

vi.mock('@/lib/supabase/server', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/services/bigqueryAnalyticsService', () => ({ fetchBigQueryAnalytics: vi.fn() }))

describe('Ops Monitor access', () => {
  afterEach(() => { delete process.env.OPS_MONITOR_ACCESS })

  it('allows the default owner by employee ID or email (any case)', () => {
    expect(canAccessOpsMonitor({ employee_id: 'CEO002', email: 'x@y.com' })).toBe(true)
    expect(canAccessOpsMonitor({ employee_id: 'meu0001', email: 'admin2@prezo.example.com' })).toBe(true)
  })

  it('refuses everyone else, including other CEOs', () => {
    expect(canAccessOpsMonitor({ employee_id: 'CEO001', email: 'ceo@prezo.example.com' })).toBe(false)
    expect(canAccessOpsMonitor({ employee_id: '', email: '' })).toBe(false)
    expect(canAccessOpsMonitor(null)).toBe(false)
  })

  it('uses OPS_MONITOR_ACCESS when set', () => {
    process.env.OPS_MONITOR_ACCESS = 'MEU0002, ops@prezo.example.com'
    expect(canAccessOpsMonitor({ employee_id: 'MEU0002' })).toBe(true)
    expect(canAccessOpsMonitor({ email: 'ops@prezo.example.com' })).toBe(true)
    expect(canAccessOpsMonitor({ employee_id: 'CEO002' })).toBe(false)
  })
})

describe('Ops Monitor PostHog source', () => {
  afterEach(() => {
    delete process.env.POSTHOG_PERSONAL_API_KEY
    delete process.env.POSTHOG_PROJECT_ID
    vi.unstubAllGlobals()
  })

  it('reports "not configured" without calling PostHog', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const { getPostHogOps } = await import('@/services/opsMonitorService')
    const r = await getPostHogOps()
    expect(r.configured).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('maps HogQL rows and keeps other sections when one query fails', async () => {
    process.env.POSTHOG_PERSONAL_API_KEY = 'phx_test'
    process.env.POSTHOG_PROJECT_ID = '123'
    let call = 0
    vi.stubGlobal('fetch', vi.fn(async () => {
      call++
      if (call === 1) return new Response(JSON.stringify({ results: [[5, 20, 40, 2, 9, 1, 3, 0, 4, 2, 150]] }), { status: 200 })
      if (call === 2) return new Response('bad query', { status: 400 })
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    }))
    const { getPostHogOps } = await import('@/services/opsMonitorService')
    const r = await getPostHogOps()
    expect(r.configured).toBe(true)
    expect(r.summary).toEqual({
      dau: 5, wau: 20, mau: 40, errorsToday: 2, errors7d: 9, sessionLostToday: 1, sessionLost7d: 3,
      loginErrorsToday: 0, loginErrors7d: 4, signOutsToday: 2, pageviewsToday: 150,
    })
    expect(r.errorGroups).toEqual([])
    expect(r.error).toContain('errors: PostHog 400')
  })
})
