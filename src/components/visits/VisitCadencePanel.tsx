// src/components/visits/VisitCadencePanel.tsx
// Home "Visit Cadence" card for every role. Server component: plain HTML, no client JS.
// Rule of the month: rep ≥ 2 visits, area manager ≥ 1, division manager ≥ 1 per doctor.

import type React from 'react'
import { ChevronDown, Flame } from 'lucide-react'
import type { CadenceOverview, VisitCounts } from '@/services/visitCadenceService'
import { getTenantConfig } from '@/lib/config/tenant'
import { VisitCountsCard } from './VisitCountsCard'

/** "9 Nov" from the tenant's pointsCountFrom date (when points last restarted) */
const POINTS_FROM = getTenantConfig().settings.pointsCountFrom
const pointsFromLabel = POINTS_FROM
  ? new Date(`${POINTS_FROM}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  : null

// Same visual language as the Home "Today's Mission" card (inline styles on purpose).
const CARD: React.CSSProperties = {
  background: '#FFFFFF',
  borderRadius: '0.875rem',
  padding: '0.875rem 1.125rem',
  border: '1.5px solid #E2E8F0',
  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
  width: '100%',
  minWidth: 0,
}

function Stat({ label, value, color = '#0F172A' }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <div style={{ background: '#F8FAFC', borderRadius: '0.625rem', padding: '0.5rem 0.25rem', textAlign: 'center', minWidth: 0 }}>
      <div style={{ fontSize: '1rem', fontWeight: 900, color, lineHeight: 1.1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>{value}</div>
      <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div>
    </div>
  )
}

export function VisitCadencePanel({ data, counts, teamCounts }: {
  data: CadenceOverview
  /** Twice / once / not met counts (with Focus split) from the Overview data; falls back to the scoreboard */
  counts?: VisitCounts
  /** Area / division managers: their reps' numbers, for the "My team" tab of the visits card */
  teamCounts?: VisitCounts
}) {
  const { me } = data
  const c = counts ?? data.counts
  const isRep = me?.role === 'rep'
  // Day streak, points, rank and the leaderboard are for reps and area managers; a division manager does not use them
  const showGamification = me?.role !== 'division_manager'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', minWidth: 0 }}>
    <VisitCountsCard
      mine={c}
      team={teamCounts}
      monthLabel={data.monthLabel.split(' ')[0]}
      isRep={isRep}
      badge={me?.badge ?? null}
    />

    {/* Newly committed + your progress: own section */}
    {(c.newlyCommitted !== undefined || (me && showGamification)) && (
    <section aria-label="Newly committed and progress" style={CARD}>
      {/* Newly committed doctors this month (from go-live) */}
      {c.newlyCommitted !== undefined && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.15rem 0.5rem', background: '#FFF7ED', borderRadius: '0.625rem', padding: '0.55rem 0.75rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#9A3412', textTransform: 'uppercase', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>Newly committed</span>
          <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#9A3412', whiteSpace: 'nowrap' }}>
            <strong style={{ fontSize: '1rem', color: '#EA580C' }}>{c.newlyCommitted}</strong> doctors · <strong style={{ fontSize: '1rem', color: '#EA580C' }}>{c.focusNewlyCommitted ?? 0}</strong> focus
          </span>
        </div>
      )}

      {/* Gamification: streak, points, rank */}
      {me && showGamification && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
          <Stat label="Day streak" value={<><Flame size={14} color="#EA580C" />{me.streakDays}</>} />
          <Stat label="Points" value={me.points.toLocaleString('en-IN')} color="#2563EB" />
          {/* No rank until someone has points (otherwise everyone ties at #1) */}
          <Stat label={me.points > 0 ? `Rank of ${me.peers}` : 'Rank'} value={me.points > 0 ? `#${me.rank}` : '—'} />
        </div>
      )}

    </section>
    )}

      {/* Leaderboard: own collapsible section (closed by default; ranks only once someone has points) */}
      {showGamification && data.leaders.length > 1 && (
        <details className="cadence-leaderboard" style={{ ...CARD, gap: 0 }}>
          <summary style={{ listStyle: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8125rem', fontWeight: 800, color: '#0F172A', minHeight: 32 }}>
            <span>🏆 {me?.role === 'rep' ? 'Leaderboard' : 'Top reps'} · {data.monthLabel.split(' ')[0]}</span>
            <ChevronDown className="cadence-leaderboard__chev" size={16} color="#64748B" />
          </summary>
          <style>{`.cadence-leaderboard summary::-webkit-details-marker{display:none}.cadence-leaderboard[open] .cadence-leaderboard__chev{transform:rotate(180deg)}.cadence-leaderboard[open] summary{margin-bottom:0.25rem}`}</style>
          {data.leaders.every(l => l.points === 0) ? (
            <div style={{ fontSize: '0.8125rem', color: '#64748B', padding: '0.5rem 0.1rem' }}>
              No points yet this month — the first visit puts you on the board.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.6rem', padding: '0 0.6rem', fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase' }}>
                <span style={{ width: '1.75rem' }}>Rank</span>
                <span style={{ flex: 1 }}>Name</span>
                <span style={{ width: '3.25rem', textAlign: 'right' }}>Points</span>
              </div>
              {data.leaders.map(l => (
                <div key={l.employeeId} style={{
                  display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem 0.6rem', borderRadius: '0.5rem', minWidth: 0,
                  background: l.isMe ? '#EFF6FF' : 'transparent',
                }}>
                  <span style={{ width: '1.75rem', flexShrink: 0, fontSize: '0.75rem', fontWeight: 900, color: l.points > 0 && l.rank <= 3 ? '#B45309' : '#64748B' }}>
                    {l.points > 0 ? `#${l.rank}` : '—'}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {l.name}{l.isMe ? ' (you)' : ''}
                  </span>
                  <span style={{ flexShrink: 0, width: '3.25rem', textAlign: 'right', fontSize: '0.8125rem', fontWeight: 900, color: '#2563EB' }}>{l.points.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          )}
          <div style={{ fontSize: '0.6875rem', color: '#94A3B8', marginTop: '0.25rem' }}>
            {pointsFromLabel ? `Points from ${pointsFromLabel}: ` : 'Points: '}visit 5 · daily target of 10 visits +25 · newly committed doctor 50
          </div>
        </details>
      )}
    </div>
  )
}

/** Shown instead of the card when the cadence data can't load (usually: migration v22 not run on this database). */
export function VisitCadenceUnavailable({ reason }: { reason: string }) {
  const missingMigration = /migration v22|could not find the function|does not exist/i.test(reason)
  return (
    <section
      aria-label="Visit cadence unavailable"
      style={{ ...CARD, gap: '0.25rem', border: '1.5px dashed #FCD34D', background: '#FFFBEB', color: '#78350F', fontSize: '0.75rem' }}
    >
      <p style={{ fontWeight: 800 }}>Visit Cadence card is off</p>
      <p>
        {missingMigration
          ? 'This database does not have migration v22 yet. Run db/migrations/migration_v22_visit_cadence.sql in Supabase, then reload.'
          : `Could not load visit cadence: ${reason.slice(0, 160)}`}
      </p>
    </section>
  )
}
