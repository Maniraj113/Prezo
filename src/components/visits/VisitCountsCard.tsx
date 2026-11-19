'use client'
// src/components/visits/VisitCountsCard.tsx
// The Home visits card: visits this month and doctors met twice / once / not met, for All, Focus, Core and
// Non-prescriber. Area and division managers switch between "My visits" (the doctors they cover, by their own
// visits) and "My team" (their reps' visits). Reps see their own card only.

import { useState } from 'react'
import type React from 'react'
import type { VisitCounts, VisitSplit } from '@/services/visitCadenceService'

const CARD: React.CSSProperties = {
  background: '#FFFFFF', borderRadius: '0.875rem', padding: '0.875rem 1.125rem', border: '1.5px solid #E2E8F0',
  boxShadow: '0 2px 6px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', minWidth: 0,
}
const LABEL: React.CSSProperties = { fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: '#2563EB', letterSpacing: '0.04em' }

function Ring({ pct }: { pct: number }) {
  const r = 23
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: 56, height: 56, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="56" height="56" viewBox="0 0 56 56" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx="28" cy="28" r={r} stroke="#F1F5F9" strokeWidth="5" fill="none" />
        <circle cx="28" cy="28" r={r} stroke={pct >= 100 ? '#10B981' : '#2563EB'} strokeWidth="5" fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} strokeLinecap="round" />
      </svg>
      <div style={{ position: 'absolute', fontSize: '0.75rem', fontWeight: 900, color: '#0F172A' }}>{pct}%</div>
    </div>
  )
}

function SplitRow({ label, split, color }: { label: string; split: VisitSplit; color: string }) {
  const cell = (n: number, c: string, l: string) => (
    <div style={{ background: '#F8FAFC', borderRadius: '0.625rem', padding: '0.45rem 0.25rem', textAlign: 'center', minWidth: 0 }}>
      <div style={{ fontSize: '1rem', fontWeight: 900, color: n === 0 ? '#CBD5E1' : c, lineHeight: 1.1 }}>{n.toLocaleString('en-IN')}</div>
      <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', marginTop: 2 }}>{l}</div>
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '5.25rem repeat(3, minmax(0, 1fr))', gap: '0.5rem', alignItems: 'center' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>{split.total.toLocaleString('en-IN')} doctors</div>
      </div>
      {cell(split.twice, '#15803D', 'Twice')}
      {cell(split.once, '#B45309', 'Once')}
      {cell(split.never, '#DC2626', 'Not met')}
    </div>
  )
}

export function VisitCountsCard({ mine, team, monthLabel, isRep, badge }: {
  /** The viewer's own numbers */
  mine: VisitCounts
  /** Their reps' numbers (area / division managers only) */
  team?: VisitCounts
  monthLabel: string
  isRep: boolean
  badge?: { icon: string; label: string; color: string; bg: string } | null
}) {
  const [tab, setTab] = useState<'mine' | 'team'>('mine')
  const showTeam = !isRep && Boolean(team) && tab === 'team'
  const c = showTeam && team ? team : mine
  // Reps must meet each doctor twice; a manager's own visits count once. The team is made of reps.
  const metCount = isRep || showTeam ? c.twice : c.twice + c.once
  const ringPct = c.total > 0 ? Math.round((metCount / c.total) * 100) : 0
  const tabBtn = (on: boolean): React.CSSProperties => ({
    padding: '0.3rem 0.8rem', borderRadius: '0.5rem', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: 'none',
    background: on ? '#0F172A' : 'transparent', color: on ? '#FFFFFF' : '#475569',
  })

  return (
    <section aria-label="Visit cadence" style={CARD}>
      {!isRep && team && (
        <div role="tablist" aria-label="Visits" style={{ display: 'inline-flex', alignSelf: 'flex-start', background: '#F1F5F9', padding: 3, borderRadius: '0.625rem', border: '1px solid #CBD5E1', gap: 3 }}>
          <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')} style={tabBtn(tab === 'mine')}>My visits</button>
          <button type="button" role="tab" aria-selected={tab === 'team'} onClick={() => setTab('team')} style={tabBtn(tab === 'team')}>My team</button>
        </div>
      )}

      {/* Headline: visits this month + ring */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={LABEL}>Visits · {monthLabel}</span>
            {badge && !showTeam && (
              <span style={{ fontSize: '0.625rem', fontWeight: 800, color: badge.color, background: badge.bg, borderRadius: 999, padding: '0.1rem 0.45rem' }}>
                {badge.icon} {badge.label}
              </span>
            )}
          </div>
          <div style={{ fontSize: '1.0625rem', fontWeight: 900, color: '#0F172A', marginTop: '0.15rem', letterSpacing: '-0.01em' }}>
            {c.visits.toLocaleString('en-IN')} {isRep ? 'visits this month' : showTeam ? 'team visits this month' : 'visits by you this month'}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>
            {metCount.toLocaleString('en-IN')} of {c.total.toLocaleString('en-IN')} doctors {isRep ? 'met twice' : showTeam ? 'met twice by their reps' : 'visited by you'}
          </div>
        </div>
        <Ring pct={ringPct} />
      </div>

      {/* Doctors met twice / once / not met: all, Focus, Core and Non-prescriber */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <SplitRow label="All" split={c} color="#0F172A" />
        {c.focus && <SplitRow label="Focus" split={c.focus} color="#1D4ED8" />}
        {c.core && <SplitRow label="Core" split={c.core} color="#7C3AED" />}
        {c.nonPrescriber && <SplitRow label="Non-presc" split={c.nonPrescriber} color="#64748B" />}
      </div>
    </section>
  )
}
