'use client'

// src/components/dashboard/CeoCommandCenter.tsx
// CEO / admin Home. One layout, top to bottom:
//   tiles → divisions → people (with headquarters) → trend charts → newly committed doctors.
// Each number appears once: the division table and the tiles are sums of the people rows.
// Monthly / Weekly is a period switch on the same layout.

import { useState, useMemo, Fragment } from 'react'
import Link from 'next/link'
import type React from 'react'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { PAGE_TITLE_STYLE, PAGE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'
import { employeeLabel } from '@/lib/utils'
import { CeoFilters } from './CeoFilters'
import { TeamPeopleCard } from './TeamPeopleCard'
import { ClassPill, DoctorName } from '@/components/doctors/DoctorName'
import { CARD, COMMITTED, EvenColumns, GROUP_START, GROUP_TH, LABEL, TD, TH, PortfolioCells, PortfolioHead, VisitCells, VisitGroupHead, VisitSubHead, dim, evenTable, n } from './teamTableParts'
import { VisitTrendsChart } from './VisitTrendsChart'
import { getDivisionColor } from './trendConfig'
import type { CeoCommandCenterData, CeoCounts, CeoRole } from '@/services/ceoCommandCenterService'

const lakhs = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(2)}L` : `₹${Math.round(v).toLocaleString('en-IN')}`)

function Tile({ label, value, sub, color = '#0F172A' }: { label: string; value: React.ReactNode; sub?: React.ReactNode; color?: string }) {
  return (
    <div style={{ ...CARD, padding: '0.75rem 0.9rem' }}>
      <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
      <div style={{ fontSize: '1.5rem', fontWeight: 900, color, lineHeight: 1.15, marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

export function CeoCommandCenter({
  data,
  todayIST,
  displayName,
  role,
  peopleRole: initialPeopleRole = 'rep',
  peoplePage: initialPeoplePage = 1,
  initialCadence = 'monthly',
}: {
  data: CeoCommandCenterData
  todayIST: string
  displayName: string
  role: string
  peopleRole?: CeoRole
  peoplePage?: number
  initialCadence?: 'weekly' | 'monthly'
}) {
  const [cadence, setCadence] = useState<'weekly' | 'monthly'>(initialCadence)
  // Headquarters wise drill-down per manager, loaded on first open
  // Visits split by class (default) or doctors and commitment; Newly committed list is collapsed until opened
  const [tableView, setTableView] = useState<'visits' | 'doctors'>('visits')
  const [showCommitted, setShowCommitted] = useState(data.commitments.page > 1)

  const t = data.totals
  const allVisits = t.visitsByRole.rep + t.visitsByRole.area_manager + t.visitsByRole.division_manager
  
  // Weekly view: the same rows counted over the current Monday–Sunday week (in SQL). Days active come from the daily counts.
  const week = data.week
  const isWeek = cadence === 'weekly'
  const divisionCols = tableView === 'visits' ? 3 + 4 * (isWeek ? 2 : 3) : 10
  const daysActive = useMemo(() => {
    const m = new Map<string, Set<string>>()
    for (const r of data.dailyRepCounts || []) {
      if (r.visit_day < week.start || r.visit_day > week.end || r.visit_count <= 0) continue
      const set = m.get(r.rep_id) ?? new Set<string>()
      set.add(r.visit_day)
      m.set(r.rep_id, set)
    }
    return m
  }, [data.dailyRepCounts, week.start, week.end])
  const view = isWeek ? week : { people: data.people, divisionRows: data.divisionRows, totals: t }
  const weekVisitsByRole = useMemo(() => {
    const out: Record<CeoRole, number> = { rep: 0, area_manager: 0, division_manager: 0 }
    for (const p of week.people) out[p.role] += p.visits
    return out
  }, [week.people])
  const weekRepsActive = week.people.filter(p => p.role === 'rep' && !p.vacant && p.visits > 0).length
  const weekRepsTotal = week.people.filter(p => p.role === 'rep' && !p.vacant).length
  const visitedOf = (c: CeoCounts) => c.twice + c.once

  const c = data.commitments
  const commitPages = Math.max(1, Math.ceil(c.total / c.pageSize))
  
  const pagerBtn = (enabled: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 4, height: 32, padding: '0 0.7rem', borderRadius: '0.5rem',
    fontSize: '0.75rem', fontWeight: 700, textDecoration: 'none', border: '1px solid #E2E8F0',
    background: enabled ? '#FFFFFF' : '#F8FAFC', color: enabled ? '#0F172A' : '#CBD5E1', cursor: enabled ? 'pointer' : 'default',
  })
  const switchBtn = (on: boolean): React.CSSProperties => ({
    padding: '0.35rem 0.8rem', borderRadius: '0.5rem', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: 'none',
    background: on ? '#0F172A' : 'transparent', color: on ? '#FFFFFF' : '#475569', transition: 'all 0.15s ease',
  })
  const repLink = (id: string) => `/dashboard/command-center?month=${data.month}&rep=${id}${data.division ? `&division=${encodeURIComponent(data.division)}` : ''}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', minWidth: 0 }}>
      {/* ── Header, period switch, filters ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={PAGE_TITLE_STYLE}>Command Center</h1>
          <p style={PAGE_SUBTITLE_STYLE}>
            {displayName} ({role.replace('_', ' ').toUpperCase()}) ·{' '}
            {isWeek ? `Week of ${week.label}` : data.monthLabel}
            {data.division ? ` · ${data.division}` : ' · All divisions'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: '0.625rem', border: '1px solid #CBD5E1', gap: 3 }}>
            <button type="button" onClick={() => { setCadence('monthly') }} style={switchBtn(cadence === 'monthly')}>Monthly</button>
            <button type="button" onClick={() => { setCadence('weekly') }} style={switchBtn(cadence === 'weekly')}>Weekly</button>
          </div>
          <CeoFilters month={data.month} division={data.division} months={data.months} divisions={data.divisions} />
        </div>
      </div>

      {/* ── Tiles: each number once ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
        {isWeek ? (
          <>
            <Tile
              label="Visits this week"
              value={n(weekVisitsByRole.rep + weekVisitsByRole.area_manager + weekVisitsByRole.division_manager)}
              sub={`Rep ${n(weekVisitsByRole.rep)} · AM ${n(weekVisitsByRole.area_manager)} · DM ${n(weekVisitsByRole.division_manager)}`}
            />
            <Tile
              label="Doctors visited this week"
              value={n(visitedOf(week.totals))}
              color="#15803D"
              sub={`of ${n(week.totals.doctors)} · not visited ${n(week.totals.notMet)}`}
            />
            <Tile label="Reps active this week" value={`${weekRepsActive} / ${weekRepsTotal}`} sub="at least one visit logged" />
          </>
        ) : (
          <>
            <Tile
              label="Visits this month"
              value={n(allVisits)}
              sub={`Rep ${n(t.visitsByRole.rep)} · AM ${n(t.visitsByRole.area_manager)} · DM ${n(t.visitsByRole.division_manager)}`}
            />
            <Tile label="Doctors met twice" value={n(t.twice)} color="#15803D" sub={`of ${n(t.doctors)} · once ${n(t.once)} · not met ${n(t.notMet)}`} />
          </>
        )}
        <Tile label="Doctors" value={n(t.doctors)} sub={`Focus ${n(t.focus)} · Core ${n(t.core)} · Non-presc ${n(t.nonPrescriber)}`} />
        <Tile
          label="Committed doctors"
          value={n(t.committed)}
          color={COMMITTED}
          sub={`Partial ${n(t.partial)} · Uncommitted ${n(t.uncommitted)}${data.commitmentsFrom ? ` · ${n(t.newlyCommitted)} new this month` : ''}`}
        />
        {!isWeek && <Tile label="Secondary sales" value={lakhs(t.secondary.sec)} sub={`Free offer ${lakhs(t.secondary.fo)} · ${t.secondary.foPct.toFixed(1)}%`} />}
      </div>

      {/* ── Visit trends: right after the tiles; weekly, by week of the month, or last 6 months ── */}
      <VisitTrendsChart
        dailyRepCounts={data.dailyRepCounts}
        employees={data.employees}
        divisions={data.divisions}
        selectedDivision={data.division}
        currentMonth={data.month}
        todayIST={todayIST}
        monthlyData={data.monthly}
      />

      {/* ── View switch: the same two views for the divisions and the people tables ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ ...LABEL, color: '#475569' }}>Show</span>
        <div role="group" aria-label="Table view" style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: '0.625rem', border: '1px solid #CBD5E1', gap: 3 }}>
          <button type="button" aria-pressed={tableView === 'visits'} onClick={() => setTableView('visits')} style={switchBtn(tableView === 'visits')}>Visits by class</button>
          <button type="button" aria-pressed={tableView === 'doctors'} onClick={() => setTableView('doctors')} style={switchBtn(tableView === 'doctors')}>Doctors &amp; commitment</button>
        </div>
      </div>

      {/* ── Divisions ── */}
      <div style={{ ...CARD, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.75rem 1.125rem', ...LABEL }}>
          {isWeek ? `Divisions · Week of ${week.label}` : `Divisions · ${data.monthLabel}`}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={evenTable(divisionCols, '9rem', tableView === 'visits' ? '4.5rem' : '6rem')}>
            <EvenColumns count={divisionCols} first="9rem" />
            <thead>
              {tableView === 'visits' ? (
                <>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th colSpan={3} style={{ ...TH, borderBottom: '1px solid #E2E8F0' }} />
                    <VisitGroupHead weekly={isWeek} />
                  </tr>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th style={{ ...TH, textAlign: 'left', paddingLeft: '1.125rem' }}>Division</th>
                    <th style={TH}>Reps</th>
                    <th style={TH}>Visits</th>
                    <VisitSubHead weekly={isWeek} />
                  </tr>
                </>
              ) : (
                <>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th colSpan={2} style={{ ...TH, borderBottom: '1px solid #E2E8F0' }} />
                    <th colSpan={4} style={GROUP_TH}>Doctors</th>
                    <th colSpan={3} style={GROUP_TH}>Commitment</th>
                    <th style={GROUP_TH} />
                  </tr>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th style={{ ...TH, textAlign: 'left', paddingLeft: '1.125rem' }}>Division</th>
                    <th style={TH}>Reps</th>
                    <PortfolioHead />
                    <th style={{ ...TH, ...GROUP_START, paddingRight: '1.125rem' }}>New committed</th>
                  </tr>
                </>
              )}
            </thead>
            <tbody>
              {view.divisionRows.length === 0 ? (
                <tr><td colSpan={12} style={{ ...TD, textAlign: 'center', color: '#94A3B8' }}>No data for this selection.</td></tr>
              ) : view.divisionRows.map(r => (
                <tr key={r.division}>
                  <td style={{ ...TD, textAlign: 'left', paddingLeft: '1.125rem', fontWeight: 800, color: getDivisionColor(r.division).text }}>{r.division}</td>
                  <td style={TD}>{r.reps}</td>
                  {tableView === 'visits' ? (
                    <>
                      <td style={{ ...TD, fontWeight: 900, color: dim(r.visits) }}>{n(r.visits)}</td>
                      <VisitCells c={r} weekly={isWeek} last />
                    </>
                  ) : (
                    <>
                      <PortfolioCells c={r} />
                      <td style={{ ...TD, ...GROUP_START, color: dim(r.newlyCommitted, COMMITTED), paddingRight: '1.125rem' }}>{n(r.newlyCommitted)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            {view.divisionRows.length > 1 && (
              <tfoot>
                <tr style={{ background: '#F8FAFC', borderTop: '2px solid #CBD5E1' }}>
                  <td style={{ ...TD, textAlign: 'left', paddingLeft: '1.125rem', fontWeight: 900 }}>TOTAL</td>
                  <td style={{ ...TD, fontWeight: 900 }}>{view.divisionRows.reduce((s2, r) => s2 + r.reps, 0)}</td>
                  {tableView === 'visits' ? (
                    <>
                      <td style={{ ...TD, fontWeight: 900 }}>{n(view.totals.visits)}</td>
                      <VisitCells c={view.totals} weekly={isWeek} last />
                    </>
                  ) : (
                    <>
                      <PortfolioCells c={view.totals} />
                      <td style={{ ...TD, ...GROUP_START, color: COMMITTED, paddingRight: '1.125rem' }}>{n(view.totals.newlyCommitted)}</td>
                    </>
                  )}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ── People: each role has its own tab ── */}
      <TeamPeopleCard
        people={view.people}
        tableView={tableView}
        isWeek={isWeek}
        periodLabel={isWeek ? week.label : data.monthLabel}
        month={data.month}
        repHref={repLink}
        daysActive={daysActive}
        initialRole={initialPeopleRole}
        initialPage={initialPeoplePage}
      />

      {/* ── Newly committed doctors, with classification ── */}
      <div id="committed" style={{ ...CARD, padding: 0, overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => setShowCommitted(v => !v)}
          aria-expanded={showCommitted}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.75rem 1.125rem', background: 'none', border: 'none', cursor: 'pointer', ...LABEL, color: COMMITTED }}
        >
          <span>Newly committed doctors · {data.monthLabel} · {c.total}</span>
          <ChevronDown size={16} style={{ transform: showCommitted ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
        </button>
        {showCommitted && (<>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#F8FAFC' }}>
                <th style={{ ...TH, textAlign: 'left', paddingLeft: '1.125rem' }}>Date</th>
                <th style={{ ...TH, textAlign: 'left' }}>Doctor</th>
                <th style={{ ...TH, textAlign: 'left' }}>Class</th>
                <th style={{ ...TH, textAlign: 'left' }}>Division</th>
                <th style={{ ...TH, textAlign: 'left', paddingRight: '1.125rem' }}>Rep · Headquarters</th>
              </tr>
            </thead>
            <tbody>
              {c.rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ ...TD, textAlign: 'center', color: '#94A3B8' }}>
                    {data.commitmentsFrom ? 'No new commitments yet this month.' : 'Commitments are counted from the go-live date.'}
                  </td>
                </tr>
              ) : c.rows.map(d => (
                <tr key={d.id}>
                  <td style={{ ...TD, textAlign: 'left', paddingLeft: '1.125rem', fontWeight: 600 }}>
                    {new Date(`${d.convertedDate}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                  </td>
                  <td style={{ ...TD, textAlign: 'left' }}>
                    <DoctorName name={d.name} classification={d.classification} committed href={`/dashboard/doctors/${d.id}`} />
                  </td>
                  <td style={{ ...TD, textAlign: 'left' }}><ClassPill classification={d.classification} short /></td>
                  <td style={{ ...TD, textAlign: 'left', fontWeight: 600, color: '#475569' }}>{d.division || '—'}</td>
                  <td style={{ ...TD, textAlign: 'left', fontWeight: 600, color: '#475569', paddingRight: '1.125rem' }}>
                    {employeeLabel({ name: d.repName, headquarters: d.repHeadquarters })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.125rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B' }}>
            Showing {c.total ? (c.page - 1) * c.pageSize + 1 : 0} to {Math.min(c.page * c.pageSize, c.total)} of {c.total} Records ·{' '}
            <span style={{ color: COMMITTED, fontWeight: 700 }}>orange names are committed doctors</span>
          </span>
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            {c.page > 1 ? (
              <Link href={`/dashboard?month=${data.month}${data.division ? `&division=${data.division}` : ''}&cpage=${c.page - 1}#committed`} style={pagerBtn(true)}>
                <ChevronLeft size={14} /> Previous
              </Link>
            ) : (
              <span style={pagerBtn(false)}><ChevronLeft size={14} /> Previous</span>
            )}
            {c.page < commitPages ? (
              <Link href={`/dashboard?month=${data.month}${data.division ? `&division=${data.division}` : ''}&cpage=${c.page + 1}#committed`} style={pagerBtn(true)}>
                Next <ChevronRight size={14} />
              </Link>
            ) : (
              <span style={pagerBtn(false)}>Next <ChevronRight size={14} /></span>
            )}
          </div>
        </div>
        </>)}
      </div>
    </div>
  )
}
