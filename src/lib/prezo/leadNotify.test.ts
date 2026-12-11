import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLeadNotificationConfig, notifyNewLead } from './leadNotify'

const origEnv = { ...process.env }

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(() => {
  process.env = { ...origEnv }
})

describe('lead notifications', () => {
  it('reports unconfigured when env vars are missing', () => {
    delete process.env.RESEND_API_KEY
    delete process.env.LEAD_NOTIFY_EMAIL
    delete process.env.LEAD_ALERT_WEBHOOK_URL
    expect(getLeadNotificationConfig()).toEqual({
      emailConfigured: false,
      webhookConfigured: false,
      emailTo: null,
    })
  })

  it('sends email via Resend and webhook alert when configured', async () => {
    process.env.RESEND_API_KEY = 're_test_123'
    process.env.LEAD_NOTIFY_EMAIL = 'founder@example.com'
    process.env.LEAD_ALERT_WEBHOOK_URL = 'https://hooks.example.com/abc'

    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    const result = await notifyNewLead({
      name: 'Karthik',
      company: 'Apex Pharma',
      role: 'Sales head',
      team_size: '10-50 reps',
      contact: '+91 9876543210',
      utm_source: 'explee',
    })

    expect(result).toEqual({ emailed: true, webhooked: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails')
    expect(fetchMock.mock.calls[1][0]).toBe('https://hooks.example.com/abc')
  })
})
