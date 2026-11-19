'use client'
// src/components/dashboard/ManagerHqPanel.tsx
// A manager's visits headquarters wise: for each rep in their team, the rep's headquarters, doctors, doctors the
// manager met, coverage, visits, days worked and last visit. Loaded when a manager's name is tapped.
// Used by the CEO Command Center and by the area / division manager Home.

import { useState } from 'react'
import Link from 'next/link'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { formatPersonName } from '@/lib/utils'
import { loadManagerHqVisitsAction } from '@/app/dashboard/homeActions'
import type { ManagerHqRow } from '@/services/ceoCommandCenterService'
import { LABEL, TD, TH, dim, n } from './teamTableParts'

export type ManagerHqState = { loading: boolean; error?: string; rows?: ManagerHqRow[] }

/** Which manager is open, and the headquarters wise rows loaded so far (one call per manager, on first open). */
export function useManagerHq(month: string) {
  const [open, setOpen] = useState<string | null>(null)
  const [state, setState] = useState<Record<string, ManagerHqState>>({})
  const toggle = (id: string) => {
    if (open === id) { setOpen(null); return }
    setOpen(id)
    if (state[id]?.rows) return
    setState(s => ({ ...s, [id]: { loading: true } }))
    loadManagerHqVisitsAction(id, month)
      .then(res => setState(s => ({ ...s, [id]: res.success ? { loading: false, rows: res.rows } : { loading: false, error: res.error } })))
      .catch(() => setState(s => ({ ...s, [id]: { loading: false, error: 'Could not load headquarters wise visits.' } })))
  }
  return { open, toggle, stateFor: (id: string): ManagerHqState => state[id] ?? { loading: true } }
}

/** A manager's visits headquarters wise. Loaded when the row is opened. */
export function ManagerHqPanel({ state, repHref }: { state: ManagerHqState; /** Link for a rep's doctor list with visit dates */ repHref?: (repId: string) => string }) {
  const pager = usePagination(state.rows ?? [], 10)
  if (state.loading) return <div style={{ padding: '0.75rem 1.125rem', fontSize: '0.8125rem', color: '#64748B' }}>Loading…</div>
  if (state.error) return <div style={{ padding: '0.75rem 1.125rem', fontSize: '0.8125rem', color: '#DC2626' }}>{state.error}</div>
  if (!pager.total) return <div style={{ padding: '0.75rem 1.125rem', fontSize: '0.8125rem', color: '#64748B' }}>No team with doctors under this manager.</div>
  return (
    <div style={{ background: '#F8FAFC', padding: '0.5rem 1.125rem 0.75rem' }}>
      <div style={{ ...LABEL, color: '#0F172A', marginBottom: '0.35rem' }}>Headquarters wise visits</div>
      <div style={{ overflowX: 'auto', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '0.5rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>Headquarters</th>
              <th style={{ ...TH, textAlign: 'left' }}>Rep</th>
              <th style={TH}>Doctors</th><th style={TH}>Met</th><th style={TH}>Coverage</th>
              <th style={TH}>Visits</th><th style={TH}>Days worked</th><th style={TH}>Last visit</th>
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.map(r => {
              const pct = r.doctors > 0 ? Math.round((r.met / r.doctors) * 100) : 0
              return (
                <tr key={r.repId}>
                  <td style={{ ...TD, textAlign: 'left', fontWeight: 800 }}>{r.headquarters || '—'}</td>
                  <td style={{ ...TD, textAlign: 'left', fontWeight: 600, color: '#475569' }}>
                    {repHref ? <Link href={repHref(r.repId)} style={{ color: '#2563EB', textDecoration: 'none', fontWeight: 800 }} title="Doctors and visit dates">{formatPersonName(r.repName)}</Link> : formatPersonName(r.repName)}
                  </td>
                  <td style={TD}>{n(r.doctors)}</td>
                  <td style={{ ...TD, color: dim(r.met, '#15803D') }}>{n(r.met)}</td>
                  <td style={{ ...TD, color: pct >= 80 ? '#15803D' : pct > 0 ? '#B45309' : '#DC2626' }}>{pct}%</td>
                  <td style={{ ...TD, color: dim(r.visits) }}>{n(r.visits)}</td>
                  <td style={{ ...TD, color: r.daysWorked ? '#0F172A' : '#DC2626' }}>{r.daysWorked}</td>
                  <td style={{ ...TD, fontWeight: 600, color: r.lastVisit ? '#475569' : '#DC2626' }}>
                    {r.lastVisit ? new Date(`${r.lastVisit}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Not visited'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pager.total > pager.pageSize && (
        <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="Headquarters" />
      )}
    </div>
  )
}
