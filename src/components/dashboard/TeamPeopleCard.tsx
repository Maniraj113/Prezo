'use client'
// src/components/dashboard/TeamPeopleCard.tsx
// "People" table: one row per rep / area manager / division manager with their headquarters, doctors by class,
// commitment, and visits by class. Division is a heading row. Tap a rep for their doctors and visit dates; tap an
// area or division manager for their visits headquarters wise. Used by the CEO Command Center and by the
// area / division manager Home ("My team").

import { useMemo, useState, Fragment } from 'react'
import Link from 'next/link'
import type React from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatPersonName } from '@/lib/utils'
import { getDivisionColor } from './trendConfig'
import { ManagerHqPanel, useManagerHq } from './ManagerHqPanel'
import {
  CARD, COMMITTED, EvenColumns, GROUP_START, GROUP_TH, LABEL, ROLE_LABEL, TD, TH, PortfolioCells, PortfolioHead, VisitCells, VisitGroupHead, VisitSubHead, dim, evenTable, n,
} from './teamTableParts'
import type { CeoPersonRow, CeoRole } from '@/services/ceoCommandCenterService'

const PEOPLE_PAGE = 10

export function TeamPeopleCard({
  people, tableView, isWeek = false, periodLabel, month, repHref, daysActive, initialRole = 'rep', initialPage = 1, roles = ['rep', 'area_manager', 'division_manager'], hideNewCommitted = false,
}: {
  people: CeoPersonRow[]
  tableView: 'visits' | 'doctors'
  isWeek?: boolean
  /** e.g. "November 2026" or "9 Nov – 15 Nov" */
  periodLabel: string
  /** YYYY-MM, for the headquarters wise visits of a manager */
  month: string
  repHref: (repId: string) => string
  /** Weekly view only: distinct days with a visit per person */
  daysActive?: Map<string, Set<string>>
  initialRole?: CeoRole
  initialPage?: number
  /** Role tabs to show */
  roles?: CeoRole[]
  /** Leave out the New committed column when the screen already shows it elsewhere */
  hideNewCommitted?: boolean
}) {
  const [activeRole, setActiveRole] = useState<CeoRole>(roles.includes(initialRole) ? initialRole : roles[0])
  const [activePage, setActivePage] = useState<number>(initialPage)
  const hq = useManagerHq(month)
  const isRep = activeRole === 'rep'

  // People are already sorted by division, then headquarters, then name: the division shows as a heading row
  const peopleList = useMemo(() => people.filter(p => p.role === activeRole), [people, activeRole])
  const peopleTotalPages = Math.max(1, Math.ceil(peopleList.length / PEOPLE_PAGE))
  const pp = Math.min(Math.max(1, activePage), peopleTotalPages)
  const peoplePageRows = peopleList.slice((pp - 1) * PEOPLE_PAGE, pp * PEOPLE_PAGE)
  // Real number of columns (the colSpan of heading rows is looser)
  const tableCols = tableView === 'visits' ? (isWeek ? 11 : 14) : (hideNewCommitted ? 8 : 9)
  const peopleCols = tableView === 'visits' ? (isWeek ? 10 : 14) : (hideNewCommitted ? 8 : 9)

  const pagerBtn = (enabled: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 4, height: 32, padding: '0 0.7rem', borderRadius: '0.5rem',
    fontSize: '0.75rem', fontWeight: 700, textDecoration: 'none', border: '1px solid #E2E8F0',
    background: enabled ? '#FFFFFF' : '#F8FAFC', color: enabled ? '#0F172A' : '#CBD5E1', cursor: enabled ? 'pointer' : 'default',
  })

  /** Name with the headquarters under it. Stays in view while the table scrolls sideways on a phone. */
  const personCell = (p: CeoPersonRow) => (
    <td style={{ ...TD, textAlign: 'left', paddingLeft: '1.125rem', position: 'sticky', left: 0, background: p.vacant ? '#FEF2F2' : '#FFFFFF', zIndex: 1, minWidth: 130 }}>
      {p.vacant ? (
        <Link href={repHref(p.id)} style={{ textDecoration: 'none', display: 'inline-block' }} title={`View doctors in ${p.headquarters || 'vacant headquarters'}`}>
          <span style={{ fontWeight: 900, color: '#B91C1C', background: '#FEE2E2', borderRadius: 6, padding: '2px 8px', fontSize: '0.75rem', letterSpacing: '0.04em', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
            VACANT
          </span>
        </Link>
      ) : p.role === 'rep' ? (
        <Link href={repHref(p.id)} style={{ color: '#2563EB', textDecoration: 'none', fontWeight: 800 }} title="Doctors and visit dates">
          {formatPersonName(p.name)}
        </Link>
      ) : !isWeek ? (
        <button
          type="button"
          onClick={() => hq.toggle(p.id)}
          aria-expanded={hq.open === p.id}
          title="Headquarters wise visits"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#2563EB', fontWeight: 800, fontSize: '0.8125rem' }}
        >
          {formatPersonName(p.name)}
          <ChevronDown size={14} style={{ transform: hq.open === p.id ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
        </button>
      ) : (
        formatPersonName(p.name)
      )}
      {p.vacant ? (
        <Link href={repHref(p.id)} style={{ textDecoration: 'none', display: 'block' }} title={`View doctors in ${p.headquarters || 'vacant headquarters'}`}>
          <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#B91C1C', letterSpacing: '0.02em', cursor: 'pointer' }}>
            {p.headquarters || 'No headquarters'} · needs cover
          </div>
        </Link>
      ) : (
        <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', letterSpacing: '0.02em' }}>
          {p.headquarters || 'No headquarters'}
        </div>
      )}
    </td>
  )

  return (
    <>
      {/* ── People: CEO sees everyone; each role has its own tab ── */}
      <div id="people" style={{ ...CARD, padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.75rem 1.125rem', flexWrap: 'wrap' }}>
          <span style={LABEL}>{isWeek ? `People · Week of ${periodLabel}` : `People · ${periodLabel}`}</span>
          <nav style={{ display: 'flex', gap: '0.375rem' }} aria-label="Role">
            {roles.map(r => (
              <button
                key={r}
                type="button"
                onClick={() => { setActiveRole(r); setActivePage(1) }}
                style={{
                  height: 32, display: 'inline-flex', alignItems: 'center', padding: '0 0.8rem', borderRadius: 999,
                  fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s ease',
                  background: r === activeRole ? '#0F172A' : '#FFFFFF', color: r === activeRole ? '#FFFFFF' : '#475569',
                  border: `1px solid ${r === activeRole ? '#0F172A' : '#E2E8F0'}`,
                }}
              >
                {ROLE_LABEL[r]}
              </button>
            ))}
          </nav>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={evenTable(tableCols, '13rem', tableView === 'visits' ? '4.5rem' : '6rem')}>
            <EvenColumns count={tableCols} first="13rem" />
            <thead>
              {tableView === 'visits' ? (
                <>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th colSpan={2} style={{ ...TH, borderBottom: '1px solid #E2E8F0' }} />
                    <VisitGroupHead weekly={isWeek} />
                    {isWeek && <th style={GROUP_TH} />}
                  </tr>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th style={{ ...TH, textAlign: 'left', paddingLeft: '1.125rem' }}>Name · Headquarters</th>
                    <th style={TH}>Visits</th>
                    <VisitSubHead weekly={isWeek} />
                    {isWeek && <th style={{ ...TH, ...GROUP_START, paddingRight: '1.125rem' }}>Days active</th>}
                  </tr>
                </>
              ) : (
                <>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th style={{ ...TH, borderBottom: '1px solid #E2E8F0' }} />
                    <th colSpan={4} style={GROUP_TH}>Doctors</th>
                    <th colSpan={3} style={GROUP_TH}>Commitment</th>
                    {!hideNewCommitted && <th style={GROUP_TH} />}
                  </tr>
                  <tr style={{ background: '#F8FAFC' }}>
                    <th style={{ ...TH, textAlign: 'left', paddingLeft: '1.125rem' }}>Name · Headquarters</th>
                    <PortfolioHead />
                    {!hideNewCommitted && <th style={{ ...TH, ...GROUP_START, paddingRight: '1.125rem' }}>New committed</th>}
                  </tr>
                </>
              )}
            </thead>
            <tbody>
              {peoplePageRows.length === 0 ? (
                <tr><td colSpan={peopleCols} style={{ ...TD, textAlign: 'center', color: '#94A3B8' }}>No one in this role for this selection.</td></tr>
              ) : peoplePageRows.map((p, i) => {
                const newDivision = i === 0 || peoplePageRows[i - 1].division !== p.division
                const heading = newDivision && (
                  <tr>
                    <td colSpan={peopleCols} style={{ ...TD, textAlign: 'left', paddingLeft: '1.125rem', background: '#F1F5F9', fontSize: '0.75rem', fontWeight: 900, color: getDivisionColor(p.division).text, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {p.division}
                    </td>
                  </tr>
                )
                return (
                  <Fragment key={p.id}>
                    {heading}
                    <tr style={p.vacant ? { background: '#FEF2F2' } : undefined}>
                      {personCell(p)}
                      {tableView === 'visits' ? (
                        <>
                          <td style={{ ...TD, fontWeight: 900, color: dim(p.visits) }}>{n(p.visits)}</td>
                          <VisitCells c={p} weekly={isWeek} last={!isWeek} />
                          {isWeek && <td style={{ ...TD, ...GROUP_START, color: dim((daysActive?.get(p.id)?.size ?? 0), '#2563EB'), paddingRight: '1.125rem' }}>{(daysActive?.get(p.id)?.size ?? 0)}</td>}
                        </>
                      ) : (
                        <>
                          <PortfolioCells c={p} />
                          {!hideNewCommitted && <td style={{ ...TD, ...GROUP_START, color: dim(p.newlyCommitted, COMMITTED), paddingRight: '1.125rem' }}>{n(p.newlyCommitted)}</td>}
                        </>
                      )}
                    </tr>
                    {p.role !== 'rep' && !isWeek && hq.open === p.id && (
                      <tr><td colSpan={peopleCols} style={{ padding: 0, borderTop: '1px solid #E2E8F0' }}><ManagerHqPanel state={hq.stateFor(p.id)} repHref={repHref} /></td></tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>

        <div style={{ padding: '0.5rem 1.125rem 0', fontSize: '0.6875rem', color: '#64748B' }}>
          {tableView === 'doctors'
            ? 'Managers and division managers show the doctors they cover (their team’s doctors).'
            : isWeek
              ? 'Visited = doctors with at least one visit by this person in the week, for each class.'
              : isRep
                ? 'Reps should meet each doctor twice a month. Twice / Once / Not met are counted for each class.'
                : 'Managers should meet each doctor at least once a month. Counts cover the team’s doctors, by the manager’s own visits. Tap a name for headquarters wise visits.'}
          {' '}<span style={{ color: '#DC2626', fontWeight: 700 }}>VACANT</span> = rep left; the manager covers these doctors.
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.125rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B' }}>
            Showing {peopleList.length ? (pp - 1) * PEOPLE_PAGE + 1 : 0} to {Math.min(pp * PEOPLE_PAGE, peopleList.length)} of {peopleList.length} Records
          </span>
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            <button type="button" onClick={() => setActivePage(pp - 1)} disabled={pp <= 1} style={pagerBtn(pp > 1)}>
              <ChevronLeft size={14} /> Previous
            </button>
            <button type="button" onClick={() => setActivePage(pp + 1)} disabled={pp >= peopleTotalPages} style={pagerBtn(pp < peopleTotalPages)}>
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
