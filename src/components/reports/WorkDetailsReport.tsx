'use client'
// src/components/reports/WorkDetailsReport.tsx
// Work details: for each rep and area manager, the days of a month with visits, leave, meetings and so on.
// Pick a month (and a division as CEO), read the table, tap a person to see every day. Download day by day for Excel.

import { useEffect, useMemo, useState, useTransition } from 'react'
import { Download, X } from 'lucide-react'
import { useModalBehavior } from '@/components/ui/Modal'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { addMonths, formatDayText, formatMonthText } from '@/lib/dates'
import { getWorkDetailsAction, type WorkDetailsData } from '@/app/dashboard/reports/workDetailsActions'
import {
  addSummaries, buildPersonDays, dayLabel, summariseDays, toDayByDayCsv,
  type ActivityMark, type DayRow, type PersonSummary,
} from '@/lib/workDetails'

const CARD: React.CSSProperties = { background: '#FFFFFF', borderRadius: '1rem', border: '1px solid rgba(0,0,0,0.06)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)', minWidth: 0 }
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
type Role = 'rep' | 'area_manager'
type Sort = 'visits_desc' | 'visits_asc' | 'leave_desc' | 'noupdate_desc' | 'name_asc'

type Row = { id: string; name: string; headquarters: string; role: Role; days: DayRow[]; s: PersonSummary }

const label: React.CSSProperties = { display: 'block', fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }
const control: React.CSSProperties = { height: 38, borderRadius: '0.625rem', border: '1px solid #CBD5E1', padding: '0 0.6rem', fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', background: '#FFFFFF' }
const pill = (on: boolean): React.CSSProperties => ({ padding: '0.4rem 0.9rem', borderRadius: 999, fontSize: '0.8125rem', fontWeight: 800, cursor: 'pointer', border: `1px solid ${on ? '#0F172A' : '#E2E8F0'}`, background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#475569' })

export function WorkDetailsReport({ todayIST, divisions, lockedDivision }: {
  todayIST: string
  /** CEO / admin can pick a division; a division manager sees only their own */
  divisions: string[]
  lockedDivision?: string | null
}) {
  const thisMonth = todayIST.slice(0, 7)
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, -i)), [thisMonth])
  const [month, setMonth] = useState(thisMonth)
  const [division, setDivision] = useState('')
  const [role, setRole] = useState<Role>('rep')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<Sort>('visits_desc')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [data, setData] = useState<WorkDetailsData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, startLoad] = useTransition()

  useEffect(() => {
    startLoad(async () => {
      setError(null)
      const res = await getWorkDetailsAction({ month, division: division || null })
      if (res.success) setData(res.data); else { setError(res.error); setData(null) }
    })
  }, [month, division])

  // One row per person: their days and totals (pure functions, tested in workDetails.test.ts)
  const rows: Row[] = useMemo(() => {
    if (!data) return []
    const visitsBy = new Map<string, Record<string, number>>()
    for (const v of data.visits) { const m = visitsBy.get(v.personId) ?? {}; m[v.day] = (m[v.day] ?? 0) + v.visits; visitsBy.set(v.personId, m) }
    const marksBy = new Map<string, Record<string, ActivityMark>>()
    for (const m of data.marks) { const x = marksBy.get(m.personId) ?? {}; x[m.day] = { code: m.code, label: m.label, color: m.color, note: m.note, countsAsWorkingDay: m.countsAsWorkingDay }; marksBy.set(m.personId, x) }
    return data.people.map(p => {
      const days = buildPersonDays({ month: data.month, todayIST: data.todayIST, workingWeekdays: data.workingWeekdays, visitsByDay: visitsBy.get(p.id) ?? {}, marksByDay: marksBy.get(p.id) ?? {} })
      return { id: p.id, name: p.name, headquarters: p.headquarters, role: p.role, days, s: summariseDays(days, data.workingWeekdays) }
    })
  }, [data])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = rows.filter(r => r.role === role && (!q || `${r.name} ${r.headquarters}`.toLowerCase().includes(q)))
    const by: Record<Sort, (a: Row, b: Row) => number> = {
      visits_desc: (a, b) => b.s.visits - a.s.visits, visits_asc: (a, b) => a.s.visits - b.s.visits,
      leave_desc: (a, b) => b.s.leaveDays - a.s.leaveDays, noupdate_desc: (a, b) => b.s.noUpdateDays - a.s.noUpdateDays,
      name_asc: (a, b) => a.name.localeCompare(b.name),
    }
    return list.sort((a, b) => by[sort](a, b) || a.name.localeCompare(b.name))
  }, [rows, role, search, sort])

  const totals = useMemo(() => addSummaries(shown.map(r => r.s)), [shown])
  const pager = usePagination(shown, 10, [month, division, role, search, sort])
  const selected = rows.find(r => r.id === selectedId) ?? null

  const downloadCsv = () => {
    const csv = toDayByDayCsv(shown.map(r => ({ name: r.name, headquarters: r.headquarters, role: r.role === 'rep' ? 'Rep' : 'Area manager', days: r.days })))
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `work_details_${month}_${role === 'rep' ? 'reps' : 'area_managers'}.csv`
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url)
  }

  const stat = (v: number | string, l: string, color = '#0F172A') => (
    <div style={{ textAlign: 'center', minWidth: 0 }}>
      <div style={{ fontSize: '1.25rem', fontWeight: 900, color, lineHeight: 1.1 }}>{v}</div>
      <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
    </div>
  )
  const th: React.CSSProperties = { padding: '0.55rem 0.5rem', fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', textAlign: 'right', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '0.6rem 0.5rem', fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', textAlign: 'right' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Controls */}
      <section className="no-print" style={{ ...CARD, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }} aria-label="Work details filters">
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div><span style={label}>Month</span>
            <select aria-label="Month" value={month} onChange={e => { setMonth(e.target.value); setSelectedId(null) }} style={control}>
              {months.map(m => <option key={m} value={m}>{formatMonthText(m)}</option>)}
            </select>
          </div>
          {!lockedDivision && divisions.length > 0 && (
            <div><span style={label}>Division</span>
              <select aria-label="Division" value={division} onChange={e => { setDivision(e.target.value); setSelectedId(null) }} style={control}>
                <option value="">All divisions</option>
                {divisions.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          )}
          {lockedDivision && <div><span style={label}>Division</span><div style={{ ...control, display: 'flex', alignItems: 'center' }}>{lockedDivision}</div></div>}
          <div><span style={label}>Sort</span>
            <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as Sort)} style={control}>
              <option value="visits_desc">Most visits</option><option value="visits_asc">Fewest visits</option>
              <option value="noupdate_desc">Most no-update days</option><option value="leave_desc">Most leave days</option><option value="name_asc">Name</option>
            </select>
          </div>
          <div style={{ flex: '1 1 180px', minWidth: 0 }}><span style={label}>Search</span>
            <input aria-label="Search people" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or headquarters…" style={{ ...control, width: '100%', boxSizing: 'border-box' }} />
          </div>
          <button type="button" onClick={downloadCsv} disabled={shown.length === 0} style={{ ...control, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: shown.length ? 'pointer' : 'default', opacity: shown.length ? 1 : 0.5, background: '#2563EB', color: '#FFFFFF', border: 'none' }}>
            <Download size={14} /> Download day by day
          </button>
        </div>
        <div role="tablist" aria-label="Who" style={{ display: 'flex', gap: 6 }}>
          <button type="button" role="tab" aria-selected={role === 'rep'} onClick={() => { setRole('rep'); setSelectedId(null) }} style={pill(role === 'rep')}>Reps</button>
          <button type="button" role="tab" aria-selected={role === 'area_manager'} onClick={() => { setRole('area_manager'); setSelectedId(null) }} style={pill(role === 'area_manager')}>Area managers</button>
        </div>
      </section>

      {error && <div role="alert" style={{ ...CARD, padding: '0.75rem 1rem', color: '#B91C1C', fontWeight: 700, fontSize: '0.8125rem' }}>{error}</div>}

      {/* Totals for the people shown */}
      <section style={{ ...CARD, padding: '0.9rem 1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: '0.75rem' }} aria-label="Totals">
        {stat(totals.visits.toLocaleString('en-IN'), 'Visits', '#15803D')}
        {stat(totals.fieldDays.toLocaleString('en-IN'), 'Field days')}
        {stat(totals.leaveDays, 'Leave days', '#B91C1C')}
        {stat(totals.meetingDays + totals.otherDays, 'Meeting & other', '#2563EB')}
        {stat(totals.noUpdateDays, 'No update days', '#B45309')}
      </section>

      {/* One row per person */}
      <section style={{ ...CARD, overflow: 'hidden' }} aria-label="People">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
            <thead><tr style={{ background: '#F8FAFC' }}>
              <th style={{ ...th, textAlign: 'left', paddingLeft: '1rem' }}>Name · HQ</th>
              <th style={th}>Working days</th><th style={th}>Field days</th><th style={th}>Visits</th>
              <th style={th}>Leave</th><th style={th}>Meeting</th><th style={th}>Other</th><th style={{ ...th, paddingRight: '1rem' }}>No update</th>
            </tr></thead>
            <tbody>
              {loading && !data ? <tr><td colSpan={8} style={{ padding: '1rem', color: '#64748B', fontSize: '0.8125rem' }}>Loading…</td></tr>
                : pager.pageItems.length === 0 ? <tr><td colSpan={8} style={{ padding: '1rem', color: '#64748B', fontSize: '0.8125rem' }}>No one to show.</td></tr>
                : pager.pageItems.map(r => {
                  const on = r.id === selectedId
                  return (
                    <tr key={r.id} onClick={() => setSelectedId(on ? null : r.id)} aria-selected={on} style={{ cursor: 'pointer', borderTop: '1px solid #F1F5F9', background: on ? '#DBEAFE' : '#FFFFFF' }}>
                      <td style={{ ...td, textAlign: 'left', paddingLeft: '1rem' }}>
                        <button type="button" onClick={e => { e.stopPropagation(); setSelectedId(on ? null : r.id) }} aria-pressed={on} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit', color: '#0F172A' }}>
                          <span style={{ display: 'block', fontWeight: 800 }}>{r.name}</span>
                          <span style={{ display: 'block', fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>{r.headquarters || '—'}</span>
                        </button>
                      </td>
                      <td style={td}>{r.s.workingDays}</td><td style={td}>{r.s.fieldDays}</td>
                      <td style={{ ...td, color: '#15803D', fontWeight: 900 }}>{r.s.visits}</td>
                      <td style={{ ...td, color: r.s.leaveDays ? '#B91C1C' : '#94A3B8' }}>{r.s.leaveDays}</td>
                      <td style={{ ...td, color: r.s.meetingDays ? '#2563EB' : '#94A3B8' }}>{r.s.meetingDays}</td>
                      <td style={{ ...td, color: r.s.otherDays ? '#2563EB' : '#94A3B8' }}>{r.s.otherDays}</td>
                      <td style={{ ...td, paddingRight: '1rem', color: r.s.noUpdateDays ? '#B45309' : '#94A3B8' }}>{r.s.noUpdateDays}</td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
        <Pagination className="no-print" page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="People" />
        <div style={{ padding: '0.6rem 1rem', fontSize: '0.6875rem', color: '#64748B', borderTop: '1px solid #F1F5F9' }}>
          Counted from the 1st of the month up to today. A day is <b>Leave</b> if marked leave, otherwise <b>Field</b> if there was a visit, otherwise <b>Meeting</b> or <b>Other</b> if marked, otherwise <b>No update</b> (a working day with nothing recorded). Weekends are not counted. Tap a person to see every day.
        </div>
      </section>

      {selected && <DayByDay person={selected} month={month} onClose={() => setSelectedId(null)} />}
    </div>
  )
}

/** Pop-up with every day of the month for one person: a small calendar, then the marked days with their notes. */
function DayByDay({ person, month, onClose }: { person: Row; month: string; onClose: () => void }) {
  useModalBehavior(onClose)
  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() || 7) - 1
  const byDate = new Map(person.days.map(d => [d.date, d]))
  const cells: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); d++) cells.push(`${month}-${String(d).padStart(2, '0')}`)
  const marked = person.days.filter(d => d.mark)
  const pager = usePagination(marked, 10, [person.id, month])

  const cellStyle = (d: DayRow | undefined): { bg: string; border: string; text: string } => {
    if (!d) return { bg: '#FFFFFF', border: '#F1F5F9', text: '#CBD5E1' }
    if (d.status === 'leave') return { bg: `${d.mark?.color ?? '#FCA5A5'}88`, border: d.mark?.color ?? '#FCA5A5', text: '#0F172A' }
    if (d.status === 'field') return { bg: '#F0FDF4', border: d.mark?.color ?? '#BBF7D0', text: '#15803D' }
    if (d.status === 'activity') return { bg: `${d.mark?.color ?? '#CBD5E1'}66`, border: d.mark?.color ?? '#CBD5E1', text: '#0F172A' }
    if (d.status === 'no_update') return { bg: '#FEF3C7', border: '#FCD34D', text: '#B45309' }
    return { bg: '#F1F5F9', border: '#E2E8F0', text: '#94A3B8' }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Day by day" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
    <section onClick={e => e.stopPropagation()} style={{ background: '#FFFFFF', borderRadius: '1rem', boxShadow: '0 20px 50px rgba(15,23,42,0.25)', padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', maxWidth: 560, maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '1.0625rem', fontWeight: 900, color: '#0F172A' }}>Day by day · {person.name}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{person.headquarters} · {formatMonthText(month)}</div>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} style={{ border: 0, background: '#F1F5F9', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#475569', flexShrink: 0 }}><X size={16} /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {WEEKDAYS.map(w => <div key={w} style={{ textAlign: 'center', fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8' }}>{w}</div>)}
        {cells.map((date, i) => {
          if (!date) return <div key={`e${i}`} />
          const d = byDate.get(date)
          const st = cellStyle(d)
          const text = !d ? '' : d.visits > 0 ? String(d.visits) : d.status === 'leave' || d.status === 'activity' ? (d.mark?.label.charAt(0) ?? '') : d.status === 'no_update' ? '?' : '·'
          return (
            <div key={date} title={d ? `${formatDayText(date)} · ${dayLabel(d)}${d.visits ? ` · ${d.visits} visits` : ''}` : ''} style={{ minHeight: 46, borderRadius: 8, border: `1px solid ${st.border}`, background: st.bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: d ? '#475569' : '#CBD5E1' }}>{Number(date.slice(8))}</span>
              <span style={{ fontSize: '0.8125rem', fontWeight: 900, color: st.text }}>{text}</span>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.6875rem', color: '#64748B' }}>
        <span><b style={{ color: '#15803D' }}>12</b> visits</span><span><b>L</b> leave</span><span><b>M</b> meeting</span><span><b style={{ color: '#B45309' }}>?</b> no update</span><span>grey = weekend</span>
      </div>
      {marked.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>Marked days</div>
          {pager.pageItems.map(d => (
            <div key={d.date} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '0.4rem 0.6rem', borderRadius: 8, background: '#F8FAFC', borderLeft: `4px solid ${d.mark?.color ?? '#CBD5E1'}`, fontSize: '0.8125rem' }}>
              <span style={{ fontWeight: 800, minWidth: 90 }}>{formatDayText(d.date)}</span>
              <span style={{ fontWeight: 800 }}>{d.mark?.label}{d.visits > 0 ? ` · ${d.visits} visits` : ''}</span>
              {d.mark?.note && <span style={{ color: '#475569', overflowWrap: 'anywhere' }}>{d.mark.note}</span>}
            </div>
          ))}
          {marked.length > pager.pageSize && <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="Marked days" />}
        </div>
      )}
    </section>
    </div>
  )
}
