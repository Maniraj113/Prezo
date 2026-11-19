'use client'

// src/components/dashboard/VisitTrendsChart.tsx
// High-visibility weekly & monthly visit trends chart for CEO & leadership.
// Displays direct numbers above every pillar (matching executive UI invariants).

import { useState, useMemo } from 'react'
import { TrendingUp, ChevronRight, ChevronLeft, Calendar, CheckCircle2 } from 'lucide-react'
import { addDays, todayISTStr } from '@/lib/dates'
import { TREND_WEEKS_BACK, getDivisionColor, type DailyRepCount } from './trendConfig'

interface VisitTrendsChartProps {
  dailyRepCounts?: DailyRepCount[]
  employees?: { id: string; name: string; role: string; division: string | null }[]
  divisions?: string[]
  selectedDivision?: string | null
  currentMonth?: string
  todayIST?: string
  monthlyData?: { month: string; label: string; visits: number }[]
  weeklyCommittedCount?: number
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dayOfWeek(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay()
}

function formatShort(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export function VisitTrendsChart({
  dailyRepCounts = [],
  employees = [],
  divisions = ['Beta', 'Alpha', 'Kerala'],
  selectedDivision = null,
  currentMonth,
  todayIST = todayISTStr(),
  monthlyData = [],
  weeklyCommittedCount,
}: VisitTrendsChartProps) {
  const [chartMode, setChartMode] = useState<'weekly' | 'monthly' | 'months'>('weekly')
  const [weekOffset, setWeekOffset] = useState(0) // 0 = current week, -1 = 1 week ago, etc.

  const empMap = useMemo(() => {
    return new Map(employees.map(e => [e.id, e]))
  }, [employees])

  // Active divisions to display (filtered if user selected one division)
  const activeDivisions = useMemo(() => {
    if (selectedDivision) {
      return [selectedDivision]
    }
    // Include all divisions passed, preserving known order
    return divisions.length > 0 ? divisions : ['Beta', 'Alpha', 'Kerala']
  }, [divisions, selectedDivision])

  // Monday-to-Sunday week on the IST calendar, shifted by weekOffset
  const weeklyData = useMemo(() => {
    const today = todayIST
    const dow = dayOfWeek(today) // 0 = Sun
    const currentMonday = addDays(today, dow === 0 ? -6 : 1 - dow)
    const startStr = addDays(currentMonday, weekOffset * 7)
    const endStr = addDays(startStr, 6)

    // Index visit counts by day and division
    const byDay = new Map<string, { total: number; committed: number; divCounts: Record<string, number> }>()
    for (const r of dailyRepCounts) {
      if (r.visit_day < startStr || r.visit_day > endStr) continue
      const entry = byDay.get(r.visit_day) || { total: 0, committed: 0, divCounts: {} }
      const emp = empMap.get(r.rep_id)
      const empDiv = emp?.division || 'Other'

      // Check division filter
      if (selectedDivision && empDiv.toLowerCase() !== selectedDivision.toLowerCase()) {
        continue
      }

      entry.total += r.visit_count
      entry.committed += r.committed_count || 0
      entry.divCounts[empDiv] = (entry.divCounts[empDiv] || 0) + r.visit_count
      byDay.set(r.visit_day, entry)
    }

    let maxSingle = 1
    let weekTotal = 0
    let weekCommitted = 0

    const days = Array.from({ length: 7 }).map((_, i) => {
      const dayStr = addDays(startStr, i)
      const entry = byDay.get(dayStr) || { total: 0, committed: 0, divCounts: {} }
      weekTotal += entry.total
      weekCommitted += entry.committed

      for (const d of activeDivisions) {
        const c = entry.divCounts[d] || 0
        if (c > maxSingle) maxSingle = c
      }

      return {
        dayStr,
        dayName: DAY_NAMES[dayOfWeek(dayStr)].toUpperCase(),
        dateNum: Number(dayStr.slice(8, 10)),
        fullDateStr: formatShort(dayStr),
        total: entry.total,
        committed: entry.committed,
        divCounts: entry.divCounts,
      }
    })

    return {
      days,
      weekTotal,
      weekCommitted,
      dateRangeLabel: `${formatShort(startStr)} – ${formatShort(endStr)}`,
      maxBar: Math.max(maxSingle, 10),
    }
  }, [todayIST, weekOffset, dailyRepCounts, empMap, selectedDivision, activeDivisions])

  // Monthly breakdown by weeks of the active month
  const monthlyBreakdown = useMemo(() => {
    const monthKey = currentMonth || todayIST.slice(0, 7)
    const [y, m] = monthKey.split('-').map(Number)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()

    // 5 week buckets: 1-7, 8-14, 15-21, 22-28, 29-end
    const buckets = [
      { start: 1, end: 7, label: `1–7 ${formatShort(`${monthKey}-01`).split(' ')[1]}` },
      { start: 8, end: 14, label: `8–14 ${formatShort(`${monthKey}-01`).split(' ')[1]}` },
      { start: 15, end: 21, label: `15–21 ${formatShort(`${monthKey}-01`).split(' ')[1]}` },
      { start: 22, end: 28, label: `22–28 ${formatShort(`${monthKey}-01`).split(' ')[1]}` },
      { start: 29, end: lastDay, label: `29–${lastDay} ${formatShort(`${monthKey}-01`).split(' ')[1]}` },
    ].filter(b => b.start <= lastDay)

    let maxSingle = 1
    const weeks = buckets.map(b => {
      const startStr = `${monthKey}-${String(b.start).padStart(2, '0')}`
      const endStr = `${monthKey}-${String(b.end).padStart(2, '0')}`
      const divCounts: Record<string, number> = {}
      let total = 0
      let committed = 0

      for (const r of dailyRepCounts) {
        if (r.visit_day < startStr || r.visit_day > endStr) continue
        const emp = empMap.get(r.rep_id)
        const empDiv = emp?.division || 'Other'
        if (selectedDivision && empDiv.toLowerCase() !== selectedDivision.toLowerCase()) continue

        total += r.visit_count
        committed += r.committed_count || 0
        divCounts[empDiv] = (divCounts[empDiv] || 0) + r.visit_count
      }

      for (const d of activeDivisions) {
        const c = divCounts[d] || 0
        if (c > maxSingle) maxSingle = c
      }

      return {
        label: b.label,
        total,
        committed,
        divCounts,
      }
    })

    return {
      weeks,
      maxBar: Math.max(maxSingle, 10),
    }
  }, [currentMonth, todayIST, dailyRepCounts, empMap, selectedDivision, activeDivisions])

  return (
    <div style={{
      background: '#FFFFFF',
      borderRadius: '0.875rem',
      padding: '0.875rem 1.125rem',
      border: '1.5px solid #E2E8F0',
      boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: '0.75rem',
    }}>
      {/* Top Title Row: Header on Left, Mode Switcher on Right */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.5rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: 'rgba(59,111,255,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <TrendingUp size={16} color="#3B6FFF" />
          </div>
          <div>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', margin: 0, lineHeight: 1.2 }}>
              Visit Trends
            </h3>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>
              {chartMode === 'weekly' ? 'Visits per day this week' : chartMode === 'monthly' ? 'Visits per week of the month' : 'Visits per month, last 6 months'}
            </span>
          </div>
        </div>

        {/* Week / Month / 6 months toggle */}
        <div style={{
          display: 'flex',
          background: '#F1F5F9',
          padding: '2px',
          borderRadius: '0.5rem',
          border: '1px solid #E2E8F0',
        }}>
          {([['weekly', 'Week'], ['monthly', 'Month'], ['months', '6 months']] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setChartMode(mode)}
              style={{
                padding: '0.25rem 0.65rem',
                borderRadius: '0.375rem',
                fontSize: '0.6875rem',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                background: chartMode === mode ? '#0F172A' : 'transparent',
                color: chartMode === mode ? '#FFFFFF' : '#475569',
                transition: 'all 0.15s ease',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Week Navigator (Visible when in Weekly mode) */}
      {chartMode === 'weekly' && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '0.75rem',
          padding: '0.4rem 0.65rem',
        }}>
          <button
            type="button"
            onClick={() => setWeekOffset(w => Math.max(-TREND_WEEKS_BACK, w - 1))}
            disabled={weekOffset <= -TREND_WEEKS_BACK}
            style={{
              background: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '0.5rem',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: weekOffset <= -TREND_WEEKS_BACK ? 'not-allowed' : 'pointer',
              color: weekOffset <= -TREND_WEEKS_BACK ? '#CBD5E1' : '#334155',
              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
              transition: 'all 0.15s',
            }}
            title="Previous Week"
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.01em' }}>
              {weekOffset === 0 ? 'This Week' : `${Math.abs(weekOffset)} Week${Math.abs(weekOffset) > 1 ? 's' : ''} Ago`}
            </span>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>
              {weeklyData.dateRangeLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setWeekOffset(w => Math.min(0, w + 1))}
            disabled={weekOffset >= 0}
            style={{
              background: weekOffset >= 0 ? '#F1F5F9' : '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '0.5rem',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: weekOffset >= 0 ? 'not-allowed' : 'pointer',
              color: weekOffset >= 0 ? '#94A3B8' : '#334155',
              opacity: weekOffset >= 0 ? 0.5 : 1,
              boxShadow: weekOffset >= 0 ? 'none' : '0 1px 2px rgba(0,0,0,0.04)',
              transition: 'all 0.15s',
            }}
            title="Next Week"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}

      {/* KPI Summary Tiles matching screenshot */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: '0.6rem',
      }}>
        {/* Total Visits Tile */}
        <div style={{
          background: '#F8FAFC',
          padding: '0.65rem 0.75rem',
          borderRadius: '0.75rem',
          border: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: 'rgba(59,111,255,0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <Calendar size={16} color="#3B6FFF" />
          </div>
          <div>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              {chartMode === 'weekly' ? 'Visits This Week' : chartMode === 'monthly' ? 'Visits This Month' : 'Visits · 6 months'}
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>
              {chartMode === 'weekly' ? weeklyData.weekTotal : chartMode === 'monthly' ? monthlyBreakdown.weeks.reduce((acc, w) => acc + w.total, 0) : monthlyData.reduce((acc, m) => acc + m.visits, 0)}{' '}
              <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 700 }}>Visits</span>
            </div>
          </div>
        </div>

        {/* Committed Doctors Tile */}
        <div style={{
          background: '#F8FAFC',
          padding: '0.65rem 0.75rem',
          borderRadius: '0.75rem',
          border: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: 'rgba(16,185,129,0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <CheckCircle2 size={16} color="#10B981" />
          </div>
          <div>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              {chartMode === 'months' ? 'Visits to committed doctors · this month' : chartMode === 'weekly' ? 'Visits to committed doctors · week' : 'Visits to committed doctors · month'}
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#10B981', lineHeight: 1.1 }}>
              {weeklyCommittedCount !== undefined
                ? weeklyCommittedCount
                : (chartMode === 'weekly' ? weeklyData.weekCommitted : monthlyBreakdown.weeks.reduce((acc, w) => acc + w.committed, 0))}{' '}
              <span style={{ fontSize: '0.6875rem', color: '#047857', fontWeight: 700 }}>Visits</span>
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic Division Legend */}
      <div style={{
        display: 'flex',
        gap: '0.85rem',
        justifyContent: 'center',
        flexWrap: 'wrap',
        fontSize: '0.75rem',
        fontWeight: 800,
        padding: '0.1rem 0.5rem',
      }}>
        {activeDivisions.map(d => {
          const col = getDivisionColor(d)
          return (
            <div key={d} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '3px', background: col.gradient }} />
              <span style={{ color: '#475569' }}>{d}</span>
            </div>
          )
        })}
      </div>

      {/* ── BAR CHART CONTAINER (NUMBERS CLEARLY VISIBLE ABOVE PILLARS) ── */}
      {chartMode === 'months' ? (
        <div style={{ height: '175px', display: 'flex', alignItems: 'flex-end', gap: '8px', padding: '0 0.25rem', marginTop: '0.25rem' }}>
          {(() => {
            const max = Math.max(1, ...monthlyData.map(m => m.visits))
            return monthlyData.map((m, i) => (
              <div key={m.month} title={`${m.label}: ${m.visits} visits`} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', height: '100%' }}>
                <div style={{ fontSize: '0.6875rem', fontWeight: 900, color: '#0F172A', marginBottom: 4 }}>{m.visits.toLocaleString('en-IN')}</div>
                <div style={{
                  width: '70%', height: `${Math.max(3, (m.visits / max) * 78)}%`, borderRadius: '4px 4px 0 0',
                  background: i === monthlyData.length - 1 ? 'linear-gradient(to top, #2563EB, #3B82F6)' : 'linear-gradient(to top, #93C5FD, #BFDBFE)',
                }} />
                <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', marginTop: 4 }}>{m.label}</span>
              </div>
            ))
          })()}
        </div>
      ) : chartMode === 'weekly' ? (
        <div style={{
          height: '175px',
          display: 'flex',
          alignItems: 'flex-end',
          gap: '8px',
          padding: '0 0.25rem',
          marginTop: '0.25rem',
        }}>
          {weeklyData.days.map((day, idx) => (
            <div
              key={idx}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                height: '100%',
                justifyContent: 'flex-end',
                gap: '4px',
                minWidth: 0,
              }}
            >
              {/* Day Pillars */}
              <div style={{
                width: '100%',
                flex: 1,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: '3px',
                position: 'relative',
              }}>
                {activeDivisions.map(d => {
                  const count = day.divCounts[d] || 0
                  const heightPct = count > 0 ? Math.max((count / weeklyData.maxBar) * 100, 6) : 0
                  const col = getDivisionColor(d)

                  return (
                    <div
                      key={d}
                      style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        height: '100%',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: `${heightPct}%`,
                          background: count > 0 ? col.gradient : 'transparent',
                          borderRadius: '4px 4px 0 0',
                          position: 'relative',
                          transition: 'height 0.3s ease',
                        }}
                      >
                        {/* Number directly visible on top of bar */}
                        {count > 0 && (
                          <div style={{
                            position: 'absolute',
                            top: '-18px',
                            width: '100%',
                            textAlign: 'center',
                            fontSize: '0.6875rem',
                            fontWeight: 900,
                            color: col.text,
                            lineHeight: 1,
                          }}>
                            {count}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Day Labels at bottom */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '2px' }}>
                <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase' }}>
                  {day.dayName}
                </span>
                <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#CBD5E1' }}>
                  {day.dateNum}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Monthly breakdown by weeks of month */
        <div style={{
          height: '175px',
          display: 'flex',
          alignItems: 'flex-end',
          gap: '12px',
          padding: '0 0.5rem',
          marginTop: '0.25rem',
        }}>
          {monthlyBreakdown.weeks.map((week, idx) => (
            <div
              key={idx}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                height: '100%',
                justifyContent: 'flex-end',
                gap: '4px',
                minWidth: 0,
              }}
            >
              {/* Week Pillars */}
              <div style={{
                width: '100%',
                flex: 1,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: '4px',
                position: 'relative',
              }}>
                {activeDivisions.map(d => {
                  const count = week.divCounts[d] || 0
                  const heightPct = count > 0 ? Math.max((count / monthlyBreakdown.maxBar) * 100, 6) : 0
                  const col = getDivisionColor(d)

                  return (
                    <div
                      key={d}
                      style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        height: '100%',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: `${heightPct}%`,
                          background: count > 0 ? col.gradient : 'transparent',
                          borderRadius: '4px 4px 0 0',
                          position: 'relative',
                          transition: 'height 0.3s ease',
                        }}
                      >
                        {/* Number directly visible on top of bar */}
                        {count > 0 && (
                          <div style={{
                            position: 'absolute',
                            top: '-18px',
                            width: '100%',
                            textAlign: 'center',
                            fontSize: '0.6875rem',
                            fontWeight: 900,
                            color: col.text,
                            lineHeight: 1,
                          }}>
                            {count}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Week Label at bottom */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '2px' }}>
                <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', whiteSpace: 'nowrap' }}>
                  {week.label}
                </span>
                <span style={{ fontSize: '0.5625rem', fontWeight: 700, color: '#94A3B8' }}>
                  {week.total} visits
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

