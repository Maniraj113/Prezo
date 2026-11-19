'use client'
// src/components/admin/OpsMonitorClient.tsx — Ops Monitor (single place to check app health daily)

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw, X, Activity } from 'lucide-react'
import type { BigQueryAnalyticsBundle } from '@/services/bigqueryAnalyticsService'
import type { OpsCheckRow, OpsSnapshot, PostHogOps, IssueEvent } from '@/services/opsMonitorService'
import { getOpsCheckDetailsAction } from '@/app/dashboard/admin/monitor/actions'

type Inactive = { name: string; employee_id: string | null; role: string; division: string | null; last_active_at: string | null }

type Props = {
  loadedAt: string
  snapshot: OpsSnapshot | null
  snapshotError: string | null
  posthog: PostHogOps | null
  posthogError: string | null
  telemetry: BigQueryAnalyticsBundle | null
  telemetryError: string | null
  inactive: Inactive[]
  inactiveError: string | null
}

type Tab = 'today' | 'errors' | 'logins' | 'usage' | 'data'
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'errors', label: 'Errors' },
  { key: 'logins', label: 'Logins' },
  { key: 'usage', label: 'Usage' },
  { key: 'data', label: 'Data checks' },
]

type Severity = 'critical' | 'warning' | 'info'
const CHECKS: { key: string; label: string; help: string; severity: Severity; doctors?: boolean }[] = [
  { key: 'visits_missing_doctor', label: 'Visits for missing doctors', help: 'Visit points to a doctor that no longer exists.', severity: 'critical' },
  { key: 'plans_bad_visit_link', label: 'Plans with a broken visit link', help: 'Completed plan without a visit, or linked visit missing.', severity: 'critical', doctors: false },
  { key: 'sales_total_mismatch', label: 'Sales totals that don’t add up', help: 'quantity × price ≠ total.', severity: 'critical' },
  { key: 'secondary_total_mismatch', label: 'Secondary sales totals that don’t add up', help: 'secondary + FO ≠ total.', severity: 'critical' },
  { key: 'rows_without_tenant', label: 'Rows without a company (tenant)', help: 'Invisible in the app. Must be 0.', severity: 'critical' },
  { key: 'inactive_with_doctors', label: 'Offboarded staff still owning doctors', help: 'Reassign their doctors from Employees.', severity: 'critical' },
  { key: 'future_visits', label: 'Visits dated in the future', help: 'Wrong device date or bad import.', severity: 'critical' },
  { key: 'employees_without_login', label: 'Employees who never logged in', help: 'Ask them to sign up with their employee ID.', severity: 'warning' },
  { key: 'duplicate_employee_emails', label: 'Employees sharing one email', help: 'Only one of them can log in.', severity: 'warning' },
  { key: 'doctors_without_rep', label: 'Doctors with no rep', help: 'Nobody will plan or visit them.', severity: 'warning' },
  { key: 'doctors_without_hq', label: 'Doctors with no headquarters', help: 'Missing from HQ filters.', severity: 'warning' },
  { key: 'committed_without_date', label: 'Committed doctors with no commitment date', help: 'Not counted in “newly committed”.', severity: 'warning', doctors: true },
  { key: 'date_but_uncommitted', label: 'Commitment date on uncommitted doctors', help: 'Status and date disagree.', severity: 'warning' },
  { key: 'logins_without_employee', label: 'Logins not linked to an employee', help: 'They see nothing in the app.', severity: 'info' },
]

const SEV_STYLE: Record<Severity, { color: string; bg: string; border: string; label: string }> = {
  critical: { color: '#B91C1C', bg: '#FEF2F2', border: '#FECACA', label: 'Fix now' },
  warning: { color: '#B45309', bg: '#FFFBEB', border: '#FDE68A', label: 'Review' },
  info: { color: '#475569', bg: '#F8FAFC', border: '#E2E8F0', label: 'Info' },
}

// ---------------------------------------------------------------- helpers
const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' }
function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso.includes('T') || iso.includes(' ') ? iso.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? '' : 'Z') : iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
function ago(iso: string | null | undefined): string {
  if (!iso) return 'never'
  const t = Date.parse(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')
  if (Number.isNaN(t)) return '—'
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}
const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN')

function usePaged<T>(rows: T[], size = 10) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(page, pages)
  return { rows: rows.slice((p - 1) * size, p * size), page: p, pages, setPage, total: rows.length, from: rows.length ? (p - 1) * size + 1 : 0, to: Math.min(p * size, rows.length) }
}

// ---------------------------------------------------------------- small UI
const card: React.CSSProperties = { background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, padding: '0.875rem' }
const h3: React.CSSProperties = { margin: '0 0 0.5rem', fontSize: '0.875rem', fontWeight: 800, color: '#0F172A' }
const muted: React.CSSProperties = { fontSize: '0.75rem', color: '#64748B' }
const ellipsis: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'bad' | 'warn' | 'good' }) {
  const color = tone === 'bad' ? '#B91C1C' : tone === 'warn' ? '#B45309' : tone === 'good' ? '#15803D' : '#0F172A'
  return (
    <div style={{ ...card, padding: '0.625rem 0.75rem', minWidth: 0 }}>
      <div style={{ fontSize: '1.125rem', fontWeight: 900, color, lineHeight: 1.2 }}>{value}</div>
      <div style={{ ...muted, ...ellipsis, fontWeight: 600 }}>{label}</div>
    </div>
  )
}

function Pager({ p, onPage }: { p: { page: number; pages: number; total: number; from: number; to: number }; onPage: (x: number) => void }) {
  if (p.total <= 10) return null
  const btn = (disabled: boolean): React.CSSProperties => ({ minHeight: 36, padding: '0 0.875rem', borderRadius: 8, border: '1px solid #CBD5E1', background: disabled ? '#F1F5F9' : '#FFFFFF', color: disabled ? '#94A3B8' : '#0F172A', fontWeight: 700, cursor: disabled ? 'default' : 'pointer' })
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginTop: '0.625rem' }}>
      <span style={muted}>Showing {p.from} to {p.to} of {p.total} Records</span>
      <div style={{ display: 'flex', gap: '0.375rem' }}>
        <button style={btn(p.page <= 1)} disabled={p.page <= 1} onClick={() => onPage(p.page - 1)}>Previous</button>
        <button style={btn(p.page >= p.pages)} disabled={p.page >= p.pages} onClick={() => onPage(p.page + 1)}>Next</button>
      </div>
    </div>
  )
}

function SourceNote({ label, error, hint }: { label: string; error: string | null; hint?: string }) {
  if (!error) return null
  return (
    <div style={{ ...card, background: '#FFFBEB', borderColor: '#FDE68A', fontSize: '0.75rem', color: '#92400E' }}>
      <strong>{label} unavailable.</strong> {hint ? `${hint} ` : ''}<span style={{ color: '#B45309' }}>{error}</span>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div style={{ ...muted, padding: '0.75rem 0', textAlign: 'center' }}>{text}</div>
}

// ---------------------------------------------------------------- main
export function OpsMonitorClient(props: Props) {
  const { snapshot, posthog, telemetry } = props
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('today')
  const [refreshing, startRefresh] = useTransition()

  const ph = posthog?.summary ?? null
  const phMissing = !posthog?.configured
  const checks = snapshot?.checks ?? {}
  const critical = CHECKS.filter(c => c.severity === 'critical' && (checks[c.key] ?? 0) > 0).length
  const warnings = CHECKS.filter(c => c.severity === 'warning' && (checks[c.key] ?? 0) > 0).length
  const failedActions = telemetry?.summary.failedApiCallsToday ?? 0
  const sourcesDown = [props.snapshotError, phMissing ? 'PostHog not connected' : props.posthogError, props.telemetryError].filter(Boolean).length

  const status: { label: string; color: string; bg: string; text: string } =
    (ph?.errorsToday ?? 0) > 0 || critical > 0 || failedActions > 0
      ? { label: 'Needs attention', color: '#B91C1C', bg: '#FEF2F2', text: 'Errors today or data problems to fix.' }
      : (ph?.sessionLostToday ?? 0) > 0 || (ph?.loginErrorsToday ?? 0) > 0 || warnings > 0 || sourcesDown > 0
        ? { label: 'Review', color: '#B45309', bg: '#FFFBEB', text: 'Nothing broken, a few things to review.' }
        : { label: 'Healthy', color: '#15803D', bg: '#F0FDF4', text: 'No errors, no login problems, data checks clean.' }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: '#0F172A' }}>Ops Monitor</h1>
          <div style={muted}>Updated {fmtTime(props.loadedAt)} IST</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          <a
            href="/dashboard/admin/analytics"
            style={{
              minHeight: 40,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '0 0.875rem',
              borderRadius: 10,
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.8125rem',
              color: '#0F172A',
              textDecoration: 'none',
              flexShrink: 0,
            }}
          >
            <Activity size={16} color="#2563EB" />
            App Analytics
          </a>
          <button
            onClick={() => startRefresh(() => router.refresh())}
            disabled={refreshing}
            style={{ minHeight: 40, display: 'flex', alignItems: 'center', gap: 6, padding: '0 0.875rem', borderRadius: 10, border: '1px solid #CBD5E1', background: '#FFFFFF', fontWeight: 700, color: '#0F172A', cursor: 'pointer', flexShrink: 0 }}
          >
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} /> {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Overall status */}
      <div style={{ ...card, background: status.bg, borderColor: status.color + '33', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
        <span style={{ width: 12, height: 12, borderRadius: '50%', background: status.color, flexShrink: 0 }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 900, color: status.color }}>{status.label}</div>
          <div style={{ fontSize: '0.8125rem', color: '#334155' }}>{status.text}</div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.375rem', overflowX: 'auto', paddingBottom: 2 }}>
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              minHeight: 40, padding: '0 0.875rem', borderRadius: 999, flexShrink: 0, cursor: 'pointer', fontWeight: 700, fontSize: '0.8125rem',
              border: tab === t.key ? '1px solid #0F172A' : '1px solid #CBD5E1',
              background: tab === t.key ? '#0F172A' : '#FFFFFF', color: tab === t.key ? '#FFFFFF' : '#334155',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'today' && <TodayTab {...props} critical={critical} warnings={warnings} />}
      {tab === 'errors' && <ErrorsTab {...props} />}
      {tab === 'logins' && <LoginsTab {...props} />}
      {tab === 'usage' && <UsageTab {...props} />}
      {tab === 'data' && <DataTab {...props} />}
    </div>
  )
}

// ---------------------------------------------------------------- Today
function TodayTab(props: Props & { critical: number; warnings: number }) {
  const { snapshot: s, posthog, telemetry } = props
  const ph = posthog?.summary
  const tone = (v: number | undefined, bad = true): 'bad' | 'warn' | 'good' => ((v ?? 0) > 0 ? (bad ? 'bad' : 'warn') : 'good')
  const trend = posthog?.trend ?? []

  return (
    <>
      <PostHogSetupNote {...props} />
      <SourceNote label="Database" error={props.snapshotError} />
      <SourceNote label="BigQuery telemetry" error={props.telemetryError} />

      <div style={{ ...h3, margin: '0.25rem 0 0' }}>Problems today</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem' }}>
        <Stat label="App errors" value={ph ? n(ph.errorsToday) : '—'} tone={ph ? tone(ph.errorsToday) : undefined} />
        <Stat label="Failed server actions" value={telemetry ? n(telemetry.summary.failedApiCallsToday) : '—'} tone={telemetry ? tone(telemetry.summary.failedApiCallsToday) : undefined} />
        <Stat label="Unexpected logouts" value={ph ? n(ph.sessionLostToday) : '—'} tone={ph ? tone(ph.sessionLostToday, false) : undefined} />
        <Stat label="Login failures" value={ph ? n(ph.loginErrorsToday) : '—'} tone={ph ? tone(ph.loginErrorsToday, false) : undefined} />
        <Stat label="Data checks to fix" value={s ? props.critical : '—'} tone={s ? tone(props.critical) : undefined} />
        <Stat label="Data checks to review" value={s ? props.warnings : '—'} tone={s ? tone(props.warnings, false) : undefined} />
      </div>

      <div style={{ ...h3, margin: '0.25rem 0 0' }}>Activity today</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem' }}>
        <Stat label="Active users" value={ph ? n(ph.dau) : s ? n(s.today.active_users) : '—'} />
        <Stat label="Visits" value={s ? n(s.today.visits) : '—'} />
        <Stat label="Plans" value={s ? n(s.today.plans) : '—'} />
        <Stat label="Sales logs" value={s ? n(s.today.sales_logs) : '—'} />
        <Stat label="Sign-ins" value={s ? n(s.today.sign_ins) : '—'} />
        <Stat label="Page views" value={ph ? n(ph.pageviewsToday) : '—'} />
      </div>

      {s && (
        <div style={card}>
          <div style={h3}>Last activity</div>
          {([
            ['Visit logged', s.last.visit], ['Plan created', s.last.plan], ['Sales log', s.last.sales_log],
            ['Secondary sales update', s.last.secondary], ['Someone used the app', s.last.active_user], ['Sign-in', s.last.sign_in],
          ] as [string, string | null][]).map(([label, at]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.3rem 0', borderTop: '1px solid #F1F5F9', fontSize: '0.8125rem' }}>
              <span style={{ color: '#334155', ...ellipsis }}>{label}</span>
              <span style={{ color: '#0F172A', fontWeight: 700, flexShrink: 0 }}>{ago(at)} <span style={{ ...muted, fontWeight: 500 }}>· {fmtTime(at)}</span></span>
            </div>
          ))}
        </div>
      )}

      {trend.length > 0 && (
        <div style={card}>
          <div style={h3}>Last 14 days</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ color: '#64748B', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', padding: '0.25rem 0', fontWeight: 700 }}>Day</th>
                  <th style={{ fontWeight: 700 }}>Users</th><th style={{ fontWeight: 700 }}>Errors</th>
                  <th style={{ fontWeight: 700 }}>Logouts</th><th style={{ fontWeight: 700 }}>Login</th>
                </tr>
              </thead>
              <tbody>
                {trend.map(d => (
                  <tr key={d.day} style={{ borderTop: '1px solid #F1F5F9', textAlign: 'right' }}>
                    <td style={{ textAlign: 'left', padding: '0.3rem 0', color: '#334155' }}>{new Date(d.day + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</td>
                    <td style={{ fontWeight: 700 }}>{d.users}</td>
                    <td style={{ fontWeight: 700, color: d.errors ? '#B91C1C' : '#94A3B8' }}>{d.errors}</td>
                    <td style={{ fontWeight: 700, color: d.sessionLost ? '#B45309' : '#94A3B8' }}>{d.sessionLost}</td>
                    <td style={{ fontWeight: 700, color: d.loginErrors ? '#B45309' : '#94A3B8' }}>{d.loginErrors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', fontSize: '0.75rem' }}>
        <span style={{ fontWeight: 800, color: '#0F172A' }}>Sources</span>
        <SourceDot label="Database" ok={!props.snapshotError} />
        <SourceDot label="PostHog" ok={Boolean(posthog?.configured) && !props.posthogError} />
        <SourceDot label="BigQuery" ok={!props.telemetryError} />
        {s && <span style={muted}>DB size {s.totals.db_size} · {n(s.totals.active_doctors)} doctors · {n(s.totals.active_employees)} staff · {n(s.totals.logins)} logins</span>}
      </div>
    </>
  )
}

function SourceDot({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#334155', fontWeight: 600 }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: ok ? '#16A34A' : '#DC2626' }} /> {label}
    </span>
  )
}

function PostHogSetupNote({ posthog, posthogError }: Props) {
  if (posthog?.configured) return <SourceNote label="PostHog" error={posthogError} />
  return (
    <div style={{ ...card, background: '#EFF6FF', borderColor: '#BFDBFE', fontSize: '0.8125rem', color: '#1E3A8A' }}>
      <strong>Connect PostHog</strong> to see app errors, logouts, login failures and usage here.
      Add <code>POSTHOG_PERSONAL_API_KEY</code> (read-only Query key) and <code>POSTHOG_PROJECT_ID</code> to the server environment, then redeploy.
    </div>
  )
}

// ---------------------------------------------------------------- Errors
function ErrorsTab(props: Props) {
  const groups = props.posthog?.errorGroups ?? []
  const actions = props.telemetry?.apiErrorsList ?? []
  const g = usePaged(groups)
  const a = usePaged(actions)
  return (
    <>
      <PostHogSetupNote {...props} />
      <div style={card}>
        <div style={h3}>App errors · last 7 days</div>
        <div style={{ ...muted, marginBottom: '0.375rem' }}>Crashes and unhandled errors on users’ phones and browsers, grouped by message.</div>
        {!props.posthog?.configured ? <Empty text="PostHog not connected." /> : groups.length === 0 ? <Empty text="No app errors in the last 7 days." /> : g.rows.map((e, i) => (
          <div key={i} style={{ padding: '0.5rem 0', borderTop: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.8125rem', ...ellipsis }}>{e.message}</span>
              <span style={{ flexShrink: 0, background: '#FEF2F2', color: '#B91C1C', borderRadius: 999, padding: '0 0.5rem', fontWeight: 800, fontSize: '0.75rem' }}>{e.count}×</span>
            </div>
            <div style={{ ...muted, ...ellipsis }}>{e.type} · {e.users} user{e.users === 1 ? '' : 's'} · last {ago(e.lastSeen)}{e.path ? ` · ${e.path}` : ''}</div>
          </div>
        ))}
        <Pager p={g} onPage={g.setPage} />
      </div>

      <SourceNote label="BigQuery telemetry" error={props.telemetryError} />
      <div style={card}>
        <div style={h3}>Failed server actions · last 7 days</div>
        <div style={{ ...muted, marginBottom: '0.375rem' }}>Saves and loads that failed on the server (e.g. a visit that couldn’t be saved).</div>
        {actions.length === 0 ? <Empty text="No failed server actions." /> : a.rows.map(r => (
          <div key={r.id} style={{ padding: '0.5rem 0', borderTop: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.8125rem', ...ellipsis }}>{r.endpoint || 'unknown'}</span>
              <span style={{ flexShrink: 0, color: '#B91C1C', fontWeight: 800, fontSize: '0.75rem' }}>{r.statusCode ?? ''}</span>
            </div>
            <div style={{ ...muted, ...ellipsis }}>{r.errorMessage || 'No message'}</div>
            <div style={muted}>{fmtTime(r.createdAt)}{r.userRole ? ` · ${r.userRole}` : ''}</div>
          </div>
        ))}
        <Pager p={a} onPage={a.setPage} />
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Logins & sessions
const ISSUE_FILTERS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'session_lost', label: 'Unexpected logout' },
  { key: 'login_error', label: 'Login failure' }, { key: 'signed_out', label: 'Signed out' }, { key: '$exception', label: 'Error' },
]
const EVENT_LABEL: Record<string, { label: string; color: string; bg: string }> = {
  session_lost: { label: 'Unexpected logout', color: '#B45309', bg: '#FFFBEB' },
  login_error: { label: 'Login failure', color: '#B91C1C', bg: '#FEF2F2' },
  signed_out: { label: 'Signed out', color: '#475569', bg: '#F1F5F9' },
  $exception: { label: 'Error', color: '#B91C1C', bg: '#FEF2F2' },
}
const STAGE_LABEL: Record<string, string> = {
  lookup: 'Employee ID / email not found', send_otp: 'Could not send code', verify_otp: 'Wrong or expired code', callback: 'Email link failed',
}

function LoginsTab(props: Props) {
  const [filter, setFilter] = useState('all')
  const issues = useMemo(() => (props.posthog?.issues ?? []).filter(i => filter === 'all' || i.event === filter), [props.posthog, filter])
  const p = usePaged(issues)
  const ph = props.posthog?.summary
  return (
    <>
      <PostHogSetupNote {...props} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem' }}>
        <Stat label="Unexpected logouts · 7d" value={ph ? n(ph.sessionLost7d) : '—'} tone={ph ? (ph.sessionLost7d ? 'warn' : 'good') : undefined} />
        <Stat label="Login failures · 7d" value={ph ? n(ph.loginErrors7d) : '—'} tone={ph ? (ph.loginErrors7d ? 'warn' : 'good') : undefined} />
        <Stat label="Signed out today" value={ph ? n(ph.signOutsToday) : '—'} />
        <Stat label="Staff never logged in" value={props.snapshot ? n(props.snapshot.checks.employees_without_login) : '—'} tone={props.snapshot?.checks.employees_without_login ? 'warn' : 'good'} />
      </div>
      <div style={card}>
        <div style={h3}>Who and when · last 7 days</div>
        <div style={{ display: 'flex', gap: '0.375rem', overflowX: 'auto', marginBottom: '0.375rem' }}>
          {ISSUE_FILTERS.map(f => (
            <button key={f.key} onClick={() => { setFilter(f.key); p.setPage(1) }} style={{
              minHeight: 32, padding: '0 0.625rem', borderRadius: 999, flexShrink: 0, cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700,
              border: filter === f.key ? '1px solid #0F172A' : '1px solid #CBD5E1', background: filter === f.key ? '#0F172A' : '#FFFFFF', color: filter === f.key ? '#FFFFFF' : '#334155',
            }}>{f.label}</button>
          ))}
        </div>
        {!props.posthog?.configured ? <Empty text="PostHog not connected." /> : issues.length === 0 ? <Empty text="Nothing in the last 7 days." /> : p.rows.map((i, k) => <IssueRow key={k} i={i} />)}
        <Pager p={p} onPage={p.setPage} />
        <div style={{ ...muted, marginTop: '0.5rem' }}>Unexpected logout = the user was sent to the login page without pressing Sign out.</div>
      </div>
    </>
  )
}

function IssueRow({ i }: { i: IssueEvent }) {
  const tag = EVENT_LABEL[i.event] ?? { label: i.event, color: '#475569', bg: '#F1F5F9' }
  const what = i.event === 'login_error' ? (STAGE_LABEL[i.stage || ''] || i.stage || 'Login failed')
    : i.event === 'session_lost' ? `Sent to login from ${i.from || i.path || 'the app'}`
    : i.event === 'signed_out' ? `From ${i.path || 'the app'}`
    : i.message || 'Error'
  const device = [i.device, i.os, i.browser].filter(Boolean).join(' · ')
  return (
    <div style={{ padding: '0.5rem 0', borderTop: '1px solid #F1F5F9' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.8125rem', ...ellipsis }}>{i.who || i.input || 'Unknown user'}{i.employeeId ? ` · ${i.employeeId}` : ''}</span>
        <span style={{ flexShrink: 0, background: tag.bg, color: tag.color, borderRadius: 999, padding: '0 0.5rem', fontWeight: 800, fontSize: '0.6875rem' }}>{tag.label}</span>
      </div>
      <div style={{ fontSize: '0.75rem', color: '#334155', ...ellipsis }}>{what}{i.event === 'login_error' && i.message ? ` — ${i.message}` : ''}</div>
      <div style={{ ...muted, ...ellipsis }}>{fmtTime(i.at)}{i.role ? ` · ${i.role}` : ''}{device ? ` · ${device}` : ''}</div>
    </div>
  )
}

// ---------------------------------------------------------------- Usage
function UsageTab(props: Props) {
  const ph = props.posthog?.summary
  const screens = usePaged(props.posthog?.screens ?? [])
  const people = usePaged(props.posthog?.people ?? [])
  const features = usePaged(props.telemetry?.topFeatures ?? [])
  const inactive = usePaged(props.inactive)
  return (
    <>
      <PostHogSetupNote {...props} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem' }}>
        <Stat label="Active today" value={ph ? n(ph.dau) : '—'} />
        <Stat label="Active 7 days" value={ph ? n(ph.wau) : '—'} />
        <Stat label="Active 30 days" value={ph ? n(ph.mau) : '—'} />
        <Stat label="Staff" value={props.snapshot ? n(props.snapshot.totals.active_employees) : '—'} />
      </div>

      <div style={card}>
        <div style={h3}>Who used the app · last 7 days</div>
        {people.total === 0 ? <Empty text={props.posthog?.configured ? 'No visits to the app.' : 'PostHog not connected.'} /> : people.rows.map((u, k) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.375rem 0', borderTop: '1px solid #F1F5F9', fontSize: '0.8125rem' }}>
            <span style={{ fontWeight: 700, color: '#0F172A', ...ellipsis }}>{u.name}{u.role ? <span style={{ ...muted, fontWeight: 500 }}> · {u.role}</span> : null}</span>
            <span style={{ flexShrink: 0, color: '#334155' }}>{u.views} views · {ago(u.lastSeen)}</span>
          </div>
        ))}
        <Pager p={people} onPage={people.setPage} />
      </div>

      <div style={card}>
        <div style={h3}>Not active for 3+ days</div>
        <SourceNote label="Employees" error={props.inactiveError} />
        {inactive.total === 0 ? <Empty text="Everyone used the app in the last 3 days." /> : inactive.rows.map((u, k) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.375rem 0', borderTop: '1px solid #F1F5F9', fontSize: '0.8125rem' }}>
            <span style={{ fontWeight: 700, color: '#0F172A', ...ellipsis }}>{u.name}<span style={{ ...muted, fontWeight: 500 }}> · {u.employee_id || ''} · {u.role}{u.division ? ` · ${u.division}` : ''}</span></span>
            <span style={{ flexShrink: 0, color: '#B45309', fontWeight: 700 }}>{u.last_active_at ? ago(u.last_active_at) : 'never'}</span>
          </div>
        ))}
        <Pager p={inactive} onPage={inactive.setPage} />
      </div>

      <div style={card}>
        <div style={h3}>Top screens · last 7 days</div>
        {screens.total === 0 ? <Empty text={props.posthog?.configured ? 'No page views.' : 'PostHog not connected.'} /> : screens.rows.map(s => (
          <div key={s.path} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.375rem 0', borderTop: '1px solid #F1F5F9', fontSize: '0.8125rem' }}>
            <span style={{ color: '#0F172A', fontWeight: 600, ...ellipsis }}>{s.path || '/'}</span>
            <span style={{ flexShrink: 0, color: '#334155' }}>{n(s.views)} views · {s.users} users</span>
          </div>
        ))}
        <Pager p={screens} onPage={screens.setPage} />
      </div>

      <div style={card}>
        <div style={h3}>Most used features · last 7 days</div>
        <SourceNote label="BigQuery telemetry" error={props.telemetryError} />
        {features.total === 0 ? <Empty text="No feature events." /> : features.rows.map(f => (
          <div key={f.eventName} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.375rem 0', borderTop: '1px solid #F1F5F9', fontSize: '0.8125rem' }}>
            <span style={{ color: '#0F172A', fontWeight: 600, ...ellipsis }}>{f.eventName}</span>
            <span style={{ flexShrink: 0, color: '#334155' }}>{n(f.count)}</span>
          </div>
        ))}
        <Pager p={features} onPage={features.setPage} />
        <a href="/dashboard/admin/analytics" style={{ display: 'inline-block', marginTop: '0.5rem', fontSize: '0.8125rem', fontWeight: 700, color: '#2563EB' }}>Open App Analytics →</a>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Data checks
function DataTab(props: Props) {
  const checks = props.snapshot?.checks ?? {}
  const [open, setOpen] = useState<(typeof CHECKS)[number] | null>(null)
  const [detail, setDetail] = useState<{ rows: OpsCheckRow[] | null; error: string | null }>({ rows: null, error: null })
  const [loading, startLoad] = useTransition()
  // Drill-down records load on tap (never with the page)
  const openCheck = (c: (typeof CHECKS)[number]) => {
    setOpen(c)
    setDetail({ rows: null, error: null })
    startLoad(async () => {
      const res = await getOpsCheckDetailsAction(c.key)
      setDetail(res.success ? { rows: res.rows || [], error: null } : { rows: [], error: res.error || 'Could not load.' })
    })
  }
  const sorted = [...CHECKS].sort((a, b) => {
    const order = { critical: 0, warning: 1, info: 2 }
    const ap = (checks[a.key] ?? 0) > 0 ? 0 : 1
    const bp = (checks[b.key] ?? 0) > 0 ? 0 : 1
    return ap - bp || order[a.severity] - order[b.severity]
  })
  return (
    <>
      <SourceNote label="Database" error={props.snapshotError} />
      <div style={card}>
        <div style={h3}>Data checks</div>
        <div style={{ ...muted, marginBottom: '0.375rem' }}>Tap a check with a count to see the exact records.</div>
        {sorted.map(c => {
          const count = checks[c.key] ?? 0
          const sev = SEV_STYLE[c.severity]
          const bad = count > 0
          return (
            <button
              key={c.key}
              disabled={!bad || c.key === 'rows_without_tenant' || c.key === 'visits_missing_doctor'}
              onClick={() => openCheck(c)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.625rem 0', border: 'none', borderTop: '1px solid #F1F5F9', background: 'transparent', textAlign: 'left', cursor: bad ? 'pointer' : 'default' }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700, color: '#0F172A', fontSize: '0.8125rem', ...ellipsis }}>{c.label}</span>
                <span style={{ display: 'block', ...muted, ...ellipsis }}>{c.help}</span>
              </span>
              <span style={{ flexShrink: 0, minWidth: 64, textAlign: 'center', borderRadius: 999, padding: '0.125rem 0.5rem', fontWeight: 800, fontSize: '0.75rem',
                color: bad ? sev.color : '#15803D', background: bad ? sev.bg : '#F0FDF4', border: `1px solid ${bad ? sev.border : '#BBF7D0'}` }}>
                {bad ? `${n(count)} · ${sev.label}` : 'OK'}
              </span>
            </button>
          )
        })}
      </div>
      {open && <CheckDrilldown check={open} rows={detail.rows} error={detail.error} loading={loading} onClose={() => setOpen(null)} />}
    </>
  )
}

function CheckDrilldown({ check, rows, error, loading, onClose }: {
  check: (typeof CHECKS)[number]; rows: OpsCheckRow[] | null; error: string | null; loading: boolean; onClose: () => void
}) {
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows || []).filter(r => !s || r.name.toLowerCase().includes(s) || r.detail.toLowerCase().includes(s))
  }, [rows, q])
  const p = usePaged(filtered)

  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(13,17,23,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#FFFFFF', borderRadius: 16, width: '100%', maxWidth: 560, padding: '1rem', maxHeight: '90dvh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 900, color: '#0F172A' }}>{check.label}</div>
            <div style={muted}>{check.help}</div>
          </div>
          <button aria-label="Close" onClick={onClose} style={{ minWidth: 40, minHeight: 40, border: 'none', background: '#F1F5F9', borderRadius: 10, cursor: 'pointer' }}><X size={18} /></button>
        </div>
        <input
          value={q}
          onChange={e => { setQ(e.target.value); p.setPage(1) }}
          placeholder="Search"
          style={{ marginTop: '0.75rem', minHeight: 40, padding: '0 0.75rem', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: '0.875rem' }}
        />
        <div style={{ marginTop: '0.5rem' }}>
          {loading || (!rows && !error) ? <Empty text="Loading…" /> : error ? <Empty text={error} /> : filtered.length === 0 ? <Empty text="No records." /> : p.rows.map((r, k) => (
            <div key={k} style={{ padding: '0.5rem 0', borderTop: '1px solid #F1F5F9' }}>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: check.doctors ? '#EA580C' : '#0F172A', ...ellipsis }}>{r.name}</div>
              <div style={{ ...muted, ...ellipsis }}>{r.detail}</div>
            </div>
          ))}
        </div>
        <Pager p={p} onPage={p.setPage} />
        {check.doctors && <div style={{ ...muted, marginTop: '0.5rem' }}><span style={{ color: '#EA580C', fontWeight: 700 }}>Orange</span> = committed doctor</div>}
      </div>
    </div>
  )
}
