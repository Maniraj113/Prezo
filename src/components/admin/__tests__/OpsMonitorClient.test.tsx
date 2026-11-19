// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import fs from 'fs'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/dashboard/admin/monitor/actions', () => ({
  getOpsCheckDetailsAction: vi.fn(async () => ({ success: true, rows: [{ name: 'Dr. TEST', detail: 'committed · REP · TRICHY' }] })),
}))

import { OpsMonitorClient } from '../OpsMonitorClient'

const now = new Date().toISOString()
const props = {
  loadedAt: now,
  snapshot: {
    generated_at: now,
    today: { visits: 42, plans: 30, sales_logs: 3, secondary_sales: 0, doctors_added: 1, active_users: 18, sign_ins: 6 },
    last: { visit: now, plan: now, sales_log: now, secondary: null, active_user: now, sign_in: now },
    totals: { active_doctors: 4001, active_employees: 58, visits: 6629, plans: 3400, sales_logs: 498, secondary_sales: 8538, logins: 51, db_size: '22 MB' },
    checks: { employees_without_login: 11, committed_without_date: 275, logins_without_employee: 4, doctors_without_hq: 0, visits_missing_doctor: 0 },
  },
  snapshotError: null,
  posthog: {
    configured: true, error: null,
    summary: { dau: 21, wau: 40, mau: 52, errorsToday: 2, errors7d: 9, sessionLostToday: 1, sessionLost7d: 4, loginErrorsToday: 1, loginErrors7d: 3, signOutsToday: 2, pageviewsToday: 310 },
    errorGroups: [{ message: "Cannot read properties of undefined (reading 'name')", type: 'TypeError', count: 5, users: 2, lastSeen: now, path: '/dashboard/planner' }],
    issues: [
      { at: now, event: 'session_lost', who: 'RAVI', employeeId: 'MEU0065', role: 'rep', path: '/login', from: '/dashboard/planner', stage: null, reason: 'no_session', message: null, input: null, browser: 'Chrome', os: 'Android', device: 'Mobile' },
      { at: now, event: 'login_error', who: null, employeeId: null, role: null, path: '/login', from: null, stage: 'verify_otp', reason: null, message: 'Token has expired or is invalid', input: 'meu0101@prezo.example.com', browser: 'Safari', os: 'iOS', device: 'Mobile' },
    ],
    screens: [{ path: '/dashboard/doctors', views: 120, users: 15 }],
    trend: [{ day: now.slice(0, 10), users: 21, errors: 2, sessionLost: 1, loginErrors: 1 }],
    people: [{ name: 'RAVI', role: 'rep', views: 40, lastSeen: now }],
  },
  posthogError: null,
  telemetry: null,
  telemetryError: 'BigQuery returned no data (check GCP credentials / dataset)',
  inactive: [{ name: 'AKSHAY.V K', employee_id: 'MEU0132', role: 'rep', division: 'Kerala', last_active_at: null }],
  inactiveError: null,
}

describe('OpsMonitorClient', () => {
  it('renders every tab without crashing and flags problems', async () => {
    const out = process.env.OPS_SNAPSHOT_DIR
    const dump = (name: string) => { if (out) fs.writeFileSync(`${out}/${name}.html`, document.body.innerHTML) }

    render(<OpsMonitorClient {...props} />)
    expect(screen.getByText('Needs attention')).toBeTruthy()
    expect(screen.getByText('App errors')).toBeTruthy()
    expect(screen.getByText(/BigQuery telemetry unavailable/)).toBeTruthy()
    dump('today')

    fireEvent.click(screen.getByRole('button', { name: 'Errors' }))
    expect(screen.getByText(/Cannot read properties/)).toBeTruthy()
    dump('errors')

    fireEvent.click(screen.getByRole('button', { name: 'Logins' }))
    expect(screen.getByText('Wrong or expired code — Token has expired or is invalid')).toBeTruthy()
    expect(screen.getByText('Sent to login from /dashboard/planner')).toBeTruthy()
    dump('logins')

    fireEvent.click(screen.getByRole('button', { name: 'Usage' }))
    expect(screen.getByText('Not active for 3+ days')).toBeTruthy()
    dump('usage')

    fireEvent.click(screen.getByRole('button', { name: 'Data checks' }))
    expect(screen.getByText('Committed doctors with no commitment date')).toBeTruthy()
    dump('data')

    // Drill-down loads on tap and shows committed doctors in orange
    fireEvent.click(screen.getByText('Committed doctors with no commitment date'))
    expect(await screen.findByText('Dr. TEST')).toBeTruthy()
    dump('drilldown')
  }, 15000)

  it('shows "Connect PostHog" when PostHog is not configured', () => {
    render(<OpsMonitorClient {...props} posthog={{ ...props.posthog, configured: false, summary: null }} />)
    expect(screen.getByText('Connect PostHog')).toBeTruthy()
  })
})
