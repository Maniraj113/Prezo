'use client'
// src/components/visits/VisitCalendarView.tsx
// The My days screen: what was done each day. A month grid (visits per day, plus leave / meeting days), then for the chosen day or
// month the counts by division, area manager and rep. Tap a name to see the doctors that person (or that
// manager's team) visited. CEO sees everyone; a division manager and an area manager see their own team.
// All numbers come from the server (counted in SQL). Leave, meeting, training and admin work are recorded here
// (see WorkActivityParts); field work is simply the days with visits. Planning stays in the Daily Planner.

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { addMonths, formatDayText, formatMonthText } from '@/lib/dates'
import { formatPersonName } from '@/lib/utils'
import { ClassPill, DoctorName } from '@/components/doctors/DoctorName'
import { MarkActivitySheet, DayActivityCard, ActivityChip } from '@/components/visits/WorkActivityParts'
import { getWorkActivityLogsAction, getWorkActivityTypesAction, type WorkActivityLogView } from '@/app/dashboard/calendar/workActivityActions'
import type { WorkActivityType } from '@/lib/workActivities'
import {
  getDayVisitsAction, getVisitBreakdownAction, getVisitCalendarAction,
  type BreakdownRow, type CalendarMonth, type DayVisit,
} from '@/app/dashboard/visits/calendarActions'

export type CalendarPerson = {
  id: string
  /** "Name · HEADQUARTERS" */
  label: string
  name: string
  headquarters: string
  division: string
  role: string
  managerId: string | null
}

type Focus =
  | { kind: 'all' }
  | { kind: 'division'; name: string }
  | { kind: 'rep'; id: string; label: string }
type Tab = 'division' | 'manager' | 'rep'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const CARD: React.CSSProperties = { background: '#FFFFFF', borderRadius: '0.875rem', border: '1.5px solid #E2E8F0', boxShadow: '0 2px 6px rgba(0,0,0,0.03)', minWidth: 0 }
const lastDay = (month: string) => `${month}-${String(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()).padStart(2, '0')}`

type CountRow = { key: string; title: string; sub: string; division: string; visits: number; doctors: number; focus: Focus }

export function VisitCalendarView({
  todayIST, scopeLabel, people, divisions, viewerId, viewerRole,
}: {
  todayIST: string
  scopeLabel: string
  people: CalendarPerson[]
  divisions: string[]
  viewerId: string
  viewerRole: string
}) {
  const isRep = viewerRole === 'rep'
  const isExec = viewerRole === 'ceo' || viewerRole === 'admin'
  // Area and division managers open on their own days; "My team" shows the team
  const isManagerRole = viewerRole === 'area_manager' || viewerRole === 'division_manager'
  const tabs: { id: Tab; label: string }[] = isRep ? [] : [
    ...(isExec ? [{ id: 'division' as Tab, label: 'Division' }] : []),
    ...(viewerRole === 'area_manager' ? [] : [{ id: 'manager' as Tab, label: 'Area manager' }]),
    { id: 'rep', label: 'Rep' },
  ]

  const [month, setMonth] = useState(todayIST.slice(0, 7))
  const [day, setDay] = useState<string>(todayIST)
  const [period, setPeriod] = useState<'day' | 'month'>('day')
  const [tab, setTab] = useState<Tab>(tabs[0]?.id ?? 'rep')
  const [focus, setFocus] = useState<Focus>(() => {
    const me = people.find(p => p.id === viewerId)
    return isManagerRole ? { kind: 'rep', id: viewerId, label: me?.label ?? 'Me' } : { kind: 'all' }
  })
  const mode: 'me' | 'team' = isManagerRole && focus.kind === 'rep' && focus.id === viewerId ? 'me' : 'team'
  /** One person's own days (a rep, or a manager on "My days"): no team lists */
  const solo = isRep || (isManagerRole && mode === 'me')
  const [cal, setCal] = useState<CalendarMonth | null>(null)
  const [breakdown, setBreakdown] = useState<BreakdownRow[] | null>(null)
  const [visits, setVisits] = useState<DayVisit[] | null>(null)
  const [entries, setEntries] = useState<WorkActivityLogView[]>([])
  const [activityTypes, setWorkActivityTypes] = useState<WorkActivityType[]>([])
  const [typesError, setTypesError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [sheet, setSheet] = useState<null | { id: string; name: string } | 'me'>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingMonth, startMonth] = useTransition()
  const [loadingList, startList] = useTransition()

  const from = period === 'day' ? day : `${month}-01`
  const to = period === 'day' ? day : lastDay(month)
  const scope = useMemo(() => ({
    repId: focus.kind === 'rep' ? focus.id : null,
    division: focus.kind === 'division' ? focus.name : null,
  }), [focus])

  // Month grid follows the chosen person / team / division
  useEffect(() => {
    startMonth(async () => {
      setError(null)
      const res = await getVisitCalendarAction({ month, ...scope })
      if (res.success) setCal(res.data); else setError(res.error)
    })
  }, [month, scope])

  // Leave, meeting, training and admin work for the same person / team / division
  useEffect(() => {
    getWorkActivityLogsAction({ month, ...scope }).then(res => { if (res.success) setEntries(res.entries); else setError(res.error) })
  }, [month, scope, reload])
  useEffect(() => {
    getWorkActivityTypesAction().then(res => { if (res.success) { setWorkActivityTypes(res.types); setTypesError(null) } else setTypesError(res.error) })
  }, [])

  // Counts by division / area manager / rep for the chosen day or month: always everyone in scope, so the
  // user can jump from one person to another
  useEffect(() => {
    if (solo) return
    startList(async () => {
      const res = await getVisitBreakdownAction({ from, to })
      if (res.success) setBreakdown(res.rows); else setError(res.error)
    })
  }, [from, to, solo])

  // The doctors visited: follows the chosen person / team / division and the chosen day or month
  useEffect(() => {
    startList(async () => {
      setVisits(null)
      const res = await getDayVisitsAction({ day: from, to: period === 'month' ? to : undefined, ...scope })
      if (res.success) setVisits(res.visits); else setError(res.error)
    })
  }, [from, to, period, scope])

  // ── Counts per division / area manager / rep ──
  const rows: CountRow[] = useMemo(() => {
    const byId = new Map((breakdown ?? []).map(r => [r.visitorId, r]))
    const visitsOf = (id: string) => byId.get(id)?.visits ?? 0
    const doctorsOf = (id: string) => byId.get(id)?.doctors ?? 0
    if (tab === 'division') {
      return divisions.map(d => {
        const inDiv = (breakdown ?? []).filter(r => r.division.toLowerCase() === d.toLowerCase())
        return { key: d, title: d, division: d, sub: `${new Set(people.filter(p => p.division.toLowerCase() === d.toLowerCase() && p.role === 'rep').map(p => p.id)).size} reps`, visits: inDiv.reduce((s, r) => s + r.visits, 0), doctors: inDiv.reduce((s, r) => s + r.doctors, 0), focus: { kind: 'division', name: d } as Focus }
      })
    }
    if (tab === 'manager') {
      // The number and the list are the manager's OWN visits (no team total, it only confuses)
      return people.filter(p => p.role === 'area_manager').map(am => ({
        key: am.id, title: formatPersonName(am.name), sub: am.headquarters || 'No headquarters', division: am.division,
        visits: visitsOf(am.id), doctors: doctorsOf(am.id),
        focus: { kind: 'rep', id: am.id, label: am.label } as Focus,
      }))
    }
    // Reps (and the viewer's own row, so a manager sees what they visited themselves)
    return people.filter(p => p.role === 'rep' || p.id === viewerId).map(p => ({
      key: p.id, title: p.id === viewerId ? `${formatPersonName(p.name)} (you)` : formatPersonName(p.name), sub: p.headquarters || 'No headquarters', division: p.division,
      visits: visitsOf(p.id), doctors: doctorsOf(p.id), focus: { kind: 'rep', id: p.id, label: p.label } as Focus,
    }))
  }, [tab, breakdown, people, divisions, viewerId])
  // Search by name or headquarters, and (CEO) filter by division; both apply to the Area manager and Rep lists
  const [search, setSearch] = useState('')
  const [divisionFilter, setDivisionFilter] = useState('')
  const sortedRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter(r => tab === 'division' || ((!q || `${r.title} ${r.sub}`.toLowerCase().includes(q)) && (!divisionFilter || r.division.toLowerCase() === divisionFilter.toLowerCase())))
      .sort((a, b) => b.visits - a.visits || a.title.localeCompare(b.title))
  }, [rows, tab, search, divisionFilter])
  const rowPager = usePagination(sortedRows, 10, [tab, from, to, search, divisionFilter])
  const listPager = usePagination(visits ?? [], 10, [from, to, focus])

  // ── Month grid ──
  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() || 7) - 1
  const cells: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); d++) cells.push(`${month}-${String(d).padStart(2, '0')}`)
  const monthLabel = formatMonthText(month)
  const counts = cal?.month === month ? cal.countsByDay : {}
  // One person on screen (a rep, or a manager who picked someone): colour the days they marked
  const singlePerson = isRep || focus.kind === 'rep'
  const entryByDay = useMemo(() => new Map(singlePerson ? entries.map(e => [e.activityDate, e]) : []), [entries, singlePerson])
  const awayByDay = useMemo(() => { const m = new Map<string, number>(); if (!singlePerson) for (const e of entries) m.set(e.activityDate, (m.get(e.activityDate) ?? 0) + 1); return m }, [entries, singlePerson])
  const entryTotals = useMemo(() => {
    const t = new Map<string, { text: string; color: string; n: number }>()
    for (const e of entries) { const x = t.get(e.activityLabel); if (x) x.n++; else t.set(e.activityLabel, { text: e.activityLabel, color: e.color, n: 1 }) }
    return Array.from(t.values())
  }, [entries])
  const showEveryone = () => { setFocus({ kind: 'all' }); setDivisionFilter(''); setSearch('') }
  const markOther = focus.kind === 'rep' && focus.id !== viewerId ? { id: focus.id, name: focus.label.split(' · ')[0] } : null
  const isCurrentMonth = month >= todayIST.slice(0, 7)
  const periodLabel = period === 'day'
    ? formatDayText(day, 'long')
    : monthLabel
  const focusLabel = focus.kind === 'all' ? null : focus.kind === 'division' ? focus.name : focus.label
  const navBtn: React.CSSProperties = { width: 34, height: 34, borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }
  const pill = (on: boolean): React.CSSProperties => ({ padding: '0.35rem 0.8rem', borderRadius: 999, fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: `1px solid ${on ? '#0F172A' : '#E2E8F0'}`, background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#475569' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', minWidth: 0 }}>
      <div>
        <h1 style={{ fontSize: '1.375rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>My days</h1>
        <p style={{ fontSize: '0.8125rem', color: '#64748B', margin: '2px 0 0' }}>{solo && isManagerRole ? 'My visits' : scopeLabel} · visits, leave and meetings</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 330px), 1fr))', gap: '1rem', alignItems: 'start' }}>
        {/* Month grid */}
        <section style={{ ...CARD, padding: '0.875rem' }} aria-label="Month">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', background: '#F8FAFC', borderRadius: 12, padding: '0.6rem 0.25rem', marginBottom: '0.75rem' }}>
            {[{ v: cal?.month === month ? cal.total : '–', l: 'Visits' }, { v: cal?.month === month ? cal.activeDays : '–', l: 'Active days' }, { v: cal?.month === month ? cal.bestDay : '–', l: 'Best day' }].map(s => (
              <div key={s.l} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>{s.v}</div>
                <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginTop: 2 }}>{s.l}</div>
              </div>
            ))}
          </div>
          {entryTotals.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }} aria-label="Days marked this month">
              {entryTotals.map(t => <ActivityChip key={t.text} text={`${t.text} ${t.n}`} color={t.color} />)}
            </div>
          )}
          {focusLabel && (
            <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#475569', marginBottom: 6 }}>Showing: {focusLabel}</div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <button type="button" aria-label="Previous month" onClick={() => { setMonth(addMonths(month, -1)); setPeriod('month') }} style={navBtn}><ChevronLeft size={16} /></button>
            <span style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>{monthLabel}{loadingMonth ? ' …' : ''}</span>
            <button type="button" aria-label="Next month" disabled={isCurrentMonth} onClick={() => { if (!isCurrentMonth) { setMonth(addMonths(month, 1)); setPeriod('month') } }} style={{ ...navBtn, opacity: isCurrentMonth ? 0.4 : 1, cursor: isCurrentMonth ? 'default' : 'pointer' }}><ChevronRight size={16} /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
            {WEEKDAYS.map(w => <div key={w} style={{ textAlign: 'center', fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8' }}>{w}</div>)}
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />
              const v = counts[d] || 0
              const future = d > todayIST
              const entry = entryByDay.get(d)
              const away = awayByDay.get(d) ?? 0
              const selected = period === 'day' && d === day
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => { setDay(d); setPeriod('day') }}
                  aria-label={`${d}: ${v} visits${entry ? `, ${entry.activityLabel}` : ''}${away ? `, ${away} away or in a meeting` : ''}`}
                  aria-pressed={selected}
                  style={{
                    minHeight: 48, borderRadius: 8, padding: 0, cursor: 'pointer', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1,
                    border: selected ? '2px solid #0F172A' : d === todayIST ? '1.5px solid #F59E0B' : `1px solid ${entry ? entry.color : v > 0 ? '#BBF7D0' : '#F1F5F9'}`,
                    background: entry ? `${entry.color}66` : v > 0 ? '#F0FDF4' : '#FFFFFF',
                  }}
                >
                  {away > 0 && <span aria-hidden title={`${away} away or in a meeting`} style={{ position: 'absolute', top: 2, right: 2, minWidth: 14, height: 14, borderRadius: 7, background: '#EA580C', color: '#FFFFFF', fontSize: '0.5625rem', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{away}</span>}
                  <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: future ? '#CBD5E1' : '#475569' }}>{Number(d.slice(8))}</span>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 900, color: v > 0 ? '#15803D' : entry ? '#0F172A' : '#CBD5E1' }}>{v > 0 ? v : entry ? entry.activityLabel.charAt(0) : future ? '' : '·'}</span>
                </button>
              )
            })}
          </div>
          {!singlePerson && entries.length > 0 && <div style={{ fontSize: '0.625rem', color: '#64748B', marginTop: 6 }}><span style={{ display: 'inline-block', minWidth: 14, height: 14, borderRadius: 7, background: '#EA580C', color: '#FFFFFF', fontWeight: 900, textAlign: 'center', fontSize: '0.5625rem', lineHeight: '14px', marginRight: 5 }}>2</span>people away or in a meeting that day</div>}
          {error && <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B91C1C', marginTop: 6 }}>{error}</div>}
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          {isManagerRole && (
            <div role="tablist" aria-label="My days or my team" style={{ display: 'flex', gap: 6 }}>
              <button type="button" role="tab" aria-selected={mode === 'me'} onClick={() => setFocus({ kind: 'rep', id: viewerId, label: people.find(p => p.id === viewerId)?.label ?? 'Me' })} style={pill(mode === 'me')}>My days</button>
              <button type="button" role="tab" aria-selected={mode === 'team'} onClick={() => { if (mode === 'me') setFocus({ kind: 'all' }) }} style={pill(mode === 'team')}>My team</button>
            </div>
          )}
          {!solo && (!isManagerRole || focus.kind !== 'all') && (
            <div role="status" aria-label="Who you are viewing" style={{ ...CARD, padding: '0.6rem 0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Viewing</div>
                <div style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', overflowWrap: 'anywhere' }}>{focusLabel ?? scopeLabel}</div>
              </div>
              {focus.kind !== 'all' && (
                <button type="button" onClick={showEveryone} style={{ padding: '0.4rem 0.8rem', borderRadius: 8, fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: '1px solid #0F172A', background: '#0F172A', color: '#FFFFFF' }}>
                  {isManagerRole ? 'Show my team' : 'Show everyone'}
                </button>
              )}
            </div>
          )}
          {period === 'day' && (
            <DayActivityCard
              day={day}
              entries={entries}
              singlePerson={singlePerson}
              markLabel="Mark my day"
              onMark={() => setSheet('me')}
              extraMark={markOther ? { label: `Mark for ${markOther.name}`, onClick: () => setSheet(markOther) } : null}
              onChanged={() => setReload(n => n + 1)}
            />
          )}
          {/* Counts by division / area manager / rep */}
          {!solo && (
            <section style={{ ...CARD, padding: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-label="Visits by team">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A' }}>{periodLabel}</div>
                <div role="group" aria-label="Period" style={{ display: 'inline-flex', gap: 4 }}>
                  <button type="button" aria-pressed={period === 'day'} onClick={() => setPeriod('day')} style={pill(period === 'day')}>Day</button>
                  <button type="button" aria-pressed={period === 'month'} onClick={() => setPeriod('month')} style={pill(period === 'month')}>Month</button>
                </div>
              </div>
              <div role="tablist" aria-label="Group by" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {tabs.map(t => (
                  <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} style={pill(tab === t.id)}>{t.label}</button>
                ))}
              </div>
              {tab !== 'division' && (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input
                    type="search"
                    aria-label="Search by name or headquarters"
                    placeholder={tab === 'manager' ? 'Search area manager…' : 'Search rep or headquarters…'}
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{ flex: '1 1 160px', minWidth: 0, height: 36, borderRadius: '0.5rem', border: '1px solid #CBD5E1', padding: '0 0.7rem', fontSize: '0.8125rem', fontWeight: 600, color: '#0F172A', background: '#FFFFFF' }}
                  />
                  {divisions.length > 1 && (
                    <select
                      aria-label="Division"
                      value={divisionFilter}
                      onChange={e => setDivisionFilter(e.target.value)}
                      style={{ height: 36, borderRadius: '0.5rem', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', padding: '0 0.6rem', minWidth: 0 }}
                    >
                      <option value="">All divisions</option>
                      {divisions.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  )}
                </div>
              )}
              {breakdown === null ? (
                <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>Loading…</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {rowPager.pageItems.map(r => {
                    // The chosen division / manager / rep is highlighted; tap it again to go back to everyone
                    const selected = focus.kind === 'division' ? r.focus.kind === 'division' && r.focus.name === focus.name
                      : focus.kind === 'rep' && r.focus.kind === 'rep' && r.focus.id === focus.id
                    return (
                    <button
                      key={r.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => { const next = selected ? ({ kind: 'all' } as Focus) : r.focus; setFocus(next); if (next.kind === 'division') setDivisionFilter(next.name); else if (next.kind === 'all') setDivisionFilter('') }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.45rem 0.6rem', borderRadius: 8, cursor: 'pointer', textAlign: 'left', minWidth: 0,
                        border: selected ? '2px solid #0F172A' : '1px solid #F1F5F9', background: selected ? '#DBEAFE' : '#F8FAFC',
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 800, color: selected ? '#0F172A' : '#2563EB', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</span>
                        <span style={{ display: 'block', fontSize: '0.6875rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.sub}</span>
                      </span>
                      <span style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: r.visits ? '#15803D' : '#CBD5E1' }}>{r.visits}</span>
                        <span style={{ display: 'block', fontSize: '0.625rem', color: '#64748B' }}>{r.doctors} doctors</span>
                      </span>
                    </button>
                    )
                  })}
                  {sortedRows.length > rowPager.pageSize && (
                    <Pagination page={rowPager.page} pageSize={rowPager.pageSize} total={rowPager.total} onPageChange={rowPager.setPage} label="Records" />
                  )}
                  {sortedRows.length === 0 && <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>{search || divisionFilter ? 'No one matches.' : 'No one to show.'}</div>}
                </div>
              )}
            </section>
          )}

          {/* The doctors visited */}
          <section style={{ ...CARD, padding: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-label="Doctors visited">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A' }}>
                {solo ? periodLabel : 'Doctors visited'}{visits ? ` · ${visits.length} ${visits.length === 1 ? 'visit' : 'visits'}` : ''}{loadingList ? ' …' : ''}
              </div>
              {solo && (
                <div role="group" aria-label="Period" style={{ display: 'inline-flex', gap: 4 }}>
                  <button type="button" aria-pressed={period === 'day'} onClick={() => setPeriod('day')} style={pill(period === 'day')}>Day</button>
                  <button type="button" aria-pressed={period === 'month'} onClick={() => setPeriod('month')} style={pill(period === 'month')}>Month</button>
                </div>
              )}
            </div>
            {focusLabel && !solo && (
              <button type="button" onClick={() => setFocus({ kind: 'all' })} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0.3rem 0.6rem', borderRadius: 999, border: '1px solid #BFDBFE', background: '#EFF6FF', color: '#1D4ED8', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer' }}>
                {focusLabel} <X size={12} />
              </button>
            )}
            {!solo && <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>{periodLabel}</div>}
            {visits === null ? (
              <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>Loading…</div>
            ) : visits.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>No visits in this period.</div>
            ) : (
              <>
                {listPager.pageItems.map(v => (
                  <Link key={v.id} href={`/dashboard/doctors/${v.doctorId}`} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem 0.5rem', borderRadius: 8, background: '#F8FAFC', textDecoration: 'none', minWidth: 0 }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', width: period === 'month' ? '4.4rem' : '3.6rem', flexShrink: 0 }}>{period === 'month' ? v.date : v.time}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'flex', fontSize: '0.8125rem' }}>
                        <DoctorName name={v.doctorName} classification={v.classification} committed={v.committedDoctor} />{v.committed ? ' 🏆' : ''}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.6875rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {[v.specialty, v.repName].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <ClassPill classification={v.classification} short />
                  </Link>
                ))}
                {listPager.total > listPager.pageSize && (
                  <Pagination page={listPager.page} pageSize={listPager.pageSize} total={listPager.total} onPageChange={listPager.setPage} label="Visits" />
                )}
                <div style={{ fontSize: '0.625rem', color: '#94A3B8' }}><span style={{ color: '#EA580C', fontWeight: 700 }}>Orange names</span> are committed doctors</div>
              </>
            )}
          </section>
        </div>
      </div>
      {sheet && (
        <MarkActivitySheet
          types={sheet === 'me' ? activityTypes : activityTypes.filter(t => !t.allowedRoles || t.allowedRoles.includes(markOtherRole(people, sheet.id)))}
          defaultDay={day}
          target={sheet === 'me' ? null : sheet}
          loadError={typesError || (activityTypes.length === 0 ? 'No day types are set up for your company yet.' : null)}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); setReload(n => n + 1) }}
        />
      )}
    </div>
  )
}

/** Role of someone in the picker list, so a manager only sees the day types that person can use */
function markOtherRole(people: CalendarPerson[], id: string): string {
  return people.find(p => p.id === id)?.role ?? 'rep'
}
