'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Globe, MousePointerClick, Users, Video, FileText, RefreshCw, Search } from 'lucide-react'
import { LEAD_STATUSES } from '@/lib/prezo/siteLead'
import type { SiteLeadRow, SiteTrackingDashboardData } from '@/services/siteTrackingService'

const STATUS_COLORS: Record<string, string> = {
  new: 'bg-amber-100 text-amber-800 border-amber-200',
  contacted: 'bg-blue-100 text-blue-800 border-blue-200',
  qualified: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  pilot: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  won: 'bg-green-100 text-green-900 border-green-300',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
}

function escapeCsv(v: string | null | undefined): string {
  const s = (v ?? '').replace(/\r?\n/g, ' ')
  return `"${s.replace(/"/g, '""')}"`
}

export function WebsiteLeadsClient({ initialData }: { initialData: SiteTrackingDashboardData }) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<string | null>(null)

  const filteredLeads = data.leads.filter((lead) => {
    if (statusFilter !== 'all' && lead.status !== statusFilter) return false
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.company.toLowerCase().includes(q) ||
      lead.contact.toLowerCase().includes(q) ||
      (lead.utm_source || '').toLowerCase().includes(q)
    )
  })

  async function refreshDays(days: number) {
    router.push(`/dashboard/admin/leads?days=${days}`)
    const res = await fetch(`/api/site/leads?days=${days}`, { cache: 'no-store' })
    if (res.ok) {
      const next = (await res.json()) as SiteTrackingDashboardData
      setData(next)
    }
  }

  async function saveLead(lead: SiteLeadRow, nextStatus: string, nextNotes?: string) {
    setSavingId(lead.id)
    setFeedback(null)
    try {
      const notesValue = nextNotes !== undefined ? nextNotes : (draftNotes[lead.id] ?? lead.notes ?? '')
      const res = await fetch('/api/site/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: lead.id, status: nextStatus, notes: notesValue || null }),
      })
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(j.error || 'Update failed')
      }
      setData((prev) => ({
        ...prev,
        leads: prev.leads.map((l) => (l.id === lead.id ? { ...l, status: nextStatus, notes: notesValue || null } : l)),
      }))
      setFeedback(`Updated ${lead.company}`)
    } catch (e) {
      setFeedback((e as Error).message)
    } finally {
      setSavingId(null)
    }
  }

  function exportCsv() {
    const header = ['Date', 'Name', 'Company', 'Role', 'Team Size', 'Contact', 'Status', 'UTM Source', 'UTM Campaign', 'Referrer', 'Message', 'Notes']
    const rows = filteredLeads.map((l) => [
      escapeCsv(l.created_at),
      escapeCsv(l.name),
      escapeCsv(l.company),
      escapeCsv(l.role),
      escapeCsv(l.team_size),
      escapeCsv(l.contact),
      escapeCsv(l.status),
      escapeCsv(l.utm_source),
      escapeCsv(l.utm_campaign),
      escapeCsv(l.referrer),
      escapeCsv(l.message),
      escapeCsv(l.notes),
    ].join(','))
    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `prezo-website-leads-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Website Visitors &amp; Pilot Leads</h1>
          <p className="text-sm text-slate-600">
            Tracks traffic, UTM campaigns (including Explee Auto-GTM), engagement, and pilot requests from the standalone website.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[1, 7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => refreshDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                data.days === d
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {d === 1 ? '24h' : `${d}d`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => refreshDays(data.days)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredLeads.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {data.setupNeeded && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Database migration needed for full tracking:</strong> Run{' '}
          <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
            node testing/apply_sql.mjs db/alloydb/07_site_leads.sql db/alloydb/08_site_tracking.sql
          </code>{' '}
          to enable visitor events, UTM columns, and lead status updates.
        </div>
      )}

      {data.notifications && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong>Instant Enquiry Alerts:</strong>{' '}
            {data.notifications.emailConfigured || data.notifications.webhookConfigured ? (
              <span className="text-emerald-700 font-semibold">
                Active ({[data.notifications.emailConfigured && `Email -> ${data.notifications.emailTo}`, data.notifications.webhookConfigured && 'Webhook'].filter(Boolean).join(' + ')})
              </span>
            ) : (
              <span className="text-amber-800">
                Set <code className="px-1 py-0.5 rounded bg-slate-200 font-mono">RESEND_API_KEY</code> + <code className="px-1 py-0.5 rounded bg-slate-200 font-mono">LEAD_NOTIFY_EMAIL</code> or <code className="px-1 py-0.5 rounded bg-slate-200 font-mono">LEAD_ALERT_WEBHOOK_URL</code> to get notified immediately when someone enquires.
              </span>
            )}
          </div>
          <span className="font-mono text-slate-500">
            New enquiries: <strong className="text-slate-900">{data.leads.filter((l) => l.status === 'new').length}</strong>
          </span>
        </div>
      )}

      {feedback && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-medium inline-block">
          {feedback}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Unique Visitors</span>
            <Globe className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.uniqueVisitors}</div>
          <div className="text-xs text-slate-500 mt-0.5">{data.summary.pageviews} pageviews</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>CTA &amp; Login Clicks</span>
            <MousePointerClick className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.ctaClicks}</div>
          <div className="text-xs text-slate-500 mt-0.5">Last {data.days}d</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Video Plays</span>
            <Video className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.videoPlays}</div>
          <div className="text-xs text-slate-500 mt-0.5">Demo engagement</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Pitch Downloads</span>
            <FileText className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.deckDownloads}</div>
          <div className="text-xs text-slate-500 mt-0.5">PDF guide clicks</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Pilot Leads</span>
            <Users className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.summary.totalLeads}</div>
          <div className="text-xs text-slate-500 mt-0.5">{data.summary.conversionRate}% visitor-to-lead</div>
        </div>
      </div>

      {/* Attribution + Top Actions */}
      <div className="grid md:grid-cols-2 gap-4">
        <section className="rounded-xl bg-white border border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Traffic &amp; Lead Sources (UTM / Referrer)</h2>
          {data.sources.length === 0 ? (
            <p className="text-xs text-slate-500">No tracked visitor events yet for this timeframe.</p>
          ) : (
            <div className="space-y-2">
              {data.sources.map((s) => (
                <div key={s.source} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-slate-800 truncate max-w-[55%]">{s.source}</span>
                  <span className="text-slate-600 font-mono">
                    {s.visitors} visitors · {s.pageviews} views · <strong>{s.leads} leads</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl bg-white border border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Top Sections &amp; Interactions</h2>
          {data.actions.length === 0 ? (
            <p className="text-xs text-slate-500">No interaction events logged yet.</p>
          ) : (
            <div className="space-y-2">
              {data.actions.map((a, idx) => (
                <div key={`${a.event_type}-${a.label}-${idx}`} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="text-slate-800 truncate max-w-[70%]">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] mr-2">
                      {a.event_type}
                    </span>
                    {a.label}
                  </span>
                  <span className="font-bold font-mono text-slate-900">{a.count}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Leads Table */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Pilot Requests ({filteredLeads.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, name, UTM..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All statuses</option>
              {LEAD_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No pilot leads match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-3 font-semibold">Date</th>
                  <th className="p-3 font-semibold">Contact &amp; Company</th>
                  <th className="p-3 font-semibold">Team</th>
                  <th className="p-3 font-semibold">Source / UTM</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.map((lead) => {
                  const noteVal = draftNotes[lead.id] ?? lead.notes ?? ''
                  return (
                    <tr key={lead.id} className="align-top hover:bg-slate-50/60">
                      <td className="p-3 whitespace-nowrap text-slate-500 font-mono">
                        {new Date(lead.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{lead.company}</div>
                        <div className="text-slate-700">{lead.name} · {lead.role}</div>
                        <div className="text-blue-700 font-medium mt-0.5">{lead.contact}</div>
                        {lead.message && <div className="text-slate-500 mt-1 max-w-xs">{lead.message}</div>}
                      </td>
                      <td className="p-3 whitespace-nowrap font-medium text-slate-700">{lead.team_size}</td>
                      <td className="p-3 text-slate-600">
                        <div>{lead.utm_source || lead.referrer || 'direct'}</div>
                        {lead.utm_campaign && <div className="text-[11px] text-slate-400">{lead.utm_campaign}</div>}
                      </td>
                      <td className="p-3">
                        <select
                          aria-label={`Status for ${lead.company}`}
                          disabled={savingId === lead.id || data.setupNeeded}
                          value={lead.status}
                          onChange={(e) => saveLead(lead, e.target.value)}
                          className={`px-2 py-1 rounded-md border text-xs font-semibold ${STATUS_COLORS[lead.status] || STATUS_COLORS.new}`}
                        >
                          {LEAD_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3 min-w-[220px]">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={noteVal}
                            disabled={data.setupNeeded}
                            onChange={(e) => setDraftNotes((prev) => ({ ...prev, [lead.id]: e.target.value }))}
                            placeholder="Follow-up note..."
                            className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                          />
                          <button
                            type="button"
                            disabled={savingId === lead.id || data.setupNeeded}
                            onClick={() => saveLead(lead, lead.status, noteVal)}
                            className="px-2.5 py-1 rounded bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
