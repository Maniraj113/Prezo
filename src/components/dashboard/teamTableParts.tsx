// src/components/dashboard/teamTableParts.tsx
// Shared pieces of the team tables (CEO Command Center and the manager Home "My team" card):
// cell styles and the cells for doctors by class, commitment and visits by class, so every screen
// shows the same numbers the same way.

import { Fragment } from 'react'
import type React from 'react'
import type { CeoCounts, CeoRole } from '@/services/ceoCommandCenterService'

export const CARD: React.CSSProperties = {
  background: '#FFFFFF',
  borderRadius: '0.875rem',
  padding: '0.875rem 1.125rem',
  border: '1.5px solid #E2E8F0',
  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
  minWidth: 0,
}
export const LABEL: React.CSSProperties = {
  fontSize: '0.6875rem',
  fontWeight: 800,
  textTransform: 'uppercase',
  color: '#2563EB',
  letterSpacing: '0.04em',
}
export const ROLE_LABEL: Record<CeoRole, string> = {
  rep: 'Reps',
  area_manager: 'Area managers',
  division_manager: 'Division managers',
}
export const TH: React.CSSProperties = {
  paddingTop: '0.55rem',
  paddingBottom: '0.55rem',
  paddingLeft: '0.6rem',
  paddingRight: '0.6rem',
  fontSize: '0.625rem',
  fontWeight: 800,
  color: '#64748B',
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
  textAlign: 'right',
  whiteSpace: 'nowrap',
}
export const TD: React.CSSProperties = {
  paddingTop: '0.55rem',
  paddingBottom: '0.55rem',
  paddingLeft: '0.6rem',
  paddingRight: '0.6rem',
  fontSize: '0.8125rem',
  fontWeight: 700,
  color: '#0F172A',
  textAlign: 'right',
  whiteSpace: 'nowrap',
  borderTop: '1px solid #F1F5F9',
}

/** Fixed layout: the first column has its own width and every other column gets the same share of the rest. */
export function EvenColumns({ count, first }: { count: number; first: string }) {
  return <colgroup><col style={{ width: first }} />{Array.from({ length: count - 1 }, (_, i) => <col key={i} />)}</colgroup>
}
/** `colMin` is the narrowest a number column may get before the table scrolls sideways. */
export const evenTable = (count: number, first: string, colMin: string): React.CSSProperties => ({
  width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: `calc(${first} + ${count - 1} * ${colMin})`,
})

export const n = (v: number) => v.toLocaleString('en-IN')

// Column groups share a tinted header so the eye can find "Doctors", "Commitment" and "Visits"
export const GROUP_TH: React.CSSProperties = { ...TH, textAlign: 'center', color: '#0F172A', borderBottom: '1px solid #E2E8F0', borderLeft: '1px solid #E2E8F0' }
export const GROUP_START: React.CSSProperties = { borderLeft: '1px solid #E2E8F0' }
export const COMMITTED = '#EA580C'
export const dim = (v: number, color = '#0F172A') => (v ? color : '#CBD5E1')

type ClassKey = 'all' | 'focus' | 'core' | 'np'
const CLASS_META: { key: ClassKey; label: string; color: string }[] = [
  { key: 'all', label: 'All doctors', color: '#0F172A' },
  { key: 'focus', label: 'Focus', color: '#1D4ED8' },
  { key: 'core', label: 'Core', color: '#7C3AED' },
  { key: 'np', label: 'Non-prescribers', color: '#64748B' },
]
/** Doctors in a class and how many were visited twice / once by this person (or division) */
function classCounts(c: CeoCounts, k: ClassKey): { total: number; twice: number; once: number } {
  if (k === 'focus') return { total: c.focus, twice: c.focusTwice, once: c.focusOnce }
  if (k === 'core') return { total: c.core, twice: c.coreTwice, once: c.coreOnce }
  if (k === 'np') return { total: c.nonPrescriber, twice: c.npTwice, once: c.npOnce }
  return { total: c.doctors, twice: c.twice, once: c.once }
}

/**
 * Visits split for All / Focus / Core / Non-prescribers, so every class has the same picture.
 * Monthly: Twice · Once · Not met. Weekly: Visited · Not visited.
 */
export function VisitCells({ c, weekly, last }: { c: CeoCounts; weekly: boolean; last?: boolean }) {
  return (
    <>
      {CLASS_META.map((m, i) => {
        const { total, twice, once } = classCounts(c, m.key)
        const visited = twice + once
        const never = Math.max(0, total - visited)
        const pad = last && i === CLASS_META.length - 1 ? { paddingRight: '1.125rem' } : {}
        return weekly ? (
          <Fragment key={m.key}>
            <td style={{ ...TD, ...GROUP_START, color: dim(visited, '#15803D') }}>{n(visited)}</td>
            <td style={{ ...TD, color: dim(never, '#DC2626'), ...pad }}>{n(never)}</td>
          </Fragment>
        ) : (
          <Fragment key={m.key}>
            <td style={{ ...TD, ...GROUP_START, color: dim(twice, '#15803D') }}>{n(twice)}</td>
            <td style={{ ...TD, color: dim(once, '#B45309') }}>{n(once)}</td>
            <td style={{ ...TD, color: dim(never, '#DC2626'), ...pad }}>{n(never)}</td>
          </Fragment>
        )
      })}
    </>
  )
}

export function VisitGroupHead({ weekly }: { weekly: boolean }) {
  const k = weekly ? 2 : 3
  return (
    <>
      {CLASS_META.map(m => <th key={m.key} colSpan={k} style={{ ...GROUP_TH, color: m.color }}>{m.label}</th>)}
    </>
  )
}

export function VisitSubHead({ weekly }: { weekly: boolean }) {
  return (
    <>
      {CLASS_META.map(m => (
        <Fragment key={m.key}>
          <th style={{ ...TH, ...GROUP_START }}>{weekly ? 'Visited' : 'Twice'}</th>
          {!weekly && <th style={TH}>Once</th>}
          <th style={TH}>{weekly ? 'Not visited' : 'Not met'}</th>
        </Fragment>
      ))}
    </>
  )
}

/** Doctors by classification and by commitment: the same seven cells in the division and people tables. */
export function PortfolioCells({ c }: { c: CeoCounts }) {
  return (
    <>
      <td style={{ ...TD, ...GROUP_START, fontWeight: 900 }}>{n(c.doctors)}</td>
      <td style={{ ...TD, color: dim(c.focus) }}>{n(c.focus)}</td>
      <td style={{ ...TD, color: dim(c.core) }}>{n(c.core)}</td>
      <td style={{ ...TD, color: dim(c.nonPrescriber, '#475569') }}>{n(c.nonPrescriber)}</td>
      <td style={{ ...TD, ...GROUP_START, color: dim(c.committed, COMMITTED), fontWeight: 800 }}>{n(c.committed)}</td>
      <td style={{ ...TD, color: dim(c.partial, '#B45309') }}>{n(c.partial)}</td>
      <td style={{ ...TD, color: dim(c.uncommitted, '#475569') }}>{n(c.uncommitted)}</td>
    </>
  )
}

export function PortfolioHead() {
  return (
    <>
      <th style={{ ...TH, ...GROUP_START }}>Total</th><th style={TH}>Focus</th><th style={TH}>Core</th><th style={TH}>Non-presc</th>
      <th style={{ ...TH, ...GROUP_START }}>Committed</th><th style={TH}>Partial</th><th style={TH}>Uncommitted</th>
    </>
  )
}
