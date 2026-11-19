// src/components/admin/AnalyticsDashboardClient.tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { 
  AnalyticsAllTimeframes,
  TimeframeBundle
} from '@/app/dashboard/admin/analytics/actions'
import { 
  Users, 
  Activity, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  TrendingUp, 
  Search,
  Filter,
  BarChart3,
  Layers,
  UserX,
  Calendar,
  LineChart,
  Check
} from 'lucide-react'
import { PAGE_TITLE_STYLE, PAGE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'
import { LoadingOverlay } from '@/components/ui/LoadingOverlay'

interface Props {
  initialTimeframe?: 'today' | '7days' | 'month' | '30days'
  allTimeframesData: AnalyticsAllTimeframes
}

const ROLE_COLORS: Record<string, { bg: string; color: string; label: string }> = {
  rep: { bg: '#E0F2FE', color: '#0369A1', label: 'Doctor Rep' },
  area_manager: { bg: '#F3E8FF', color: '#6B21A8', label: 'Area Manager' },
  division_manager: { bg: '#D1FAE5', color: '#047857', label: 'Division Manager' },
  admin: { bg: '#FEF3C7', color: '#B45309', label: 'Admin' },
  ceo: { bg: '#FCE7F3', color: '#BE185D', label: 'CEO' }
}

export function AnalyticsDashboardClient({
  initialTimeframe = '30days',
  allTimeframesData
}: Props) {
  const [currentTimeframe, setCurrentTimeframe] = useState<'today' | '7days' | 'month' | '30days'>(initialTimeframe)
  const [activeTab, setActiveTab] = useState<'usage' | 'api' | 'inactive'>('usage')
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [chartType, setChartType] = useState<'bar' | 'curve'>('bar')

  // The server loads one timeframe at a time: switching asks it for the new one
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const handleTimeframeChange = (tf: 'today' | '7days' | 'month' | '30days') => {
    setCurrentTimeframe(tf)
    const params = new URLSearchParams(window.location.search)
    params.set('timeframe', tf)
    startTransition(() => router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false }))
  }

  // Active dataset for selected timeframe
  const activeBundle: TimeframeBundle = allTimeframesData[currentTimeframe] || allTimeframesData['30days']
  const { summary, roleFeatureUsage, topFeatures, topApis, apiErrorsList, inactiveEmployees, dailyTrend } = activeBundle

  const filteredRoleUsage = roleFeatureUsage.filter(r => roleFilter === 'all' || r.role === roleFilter)
  const filteredInactive = inactiveEmployees.filter(emp => 
    emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    emp.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    emp.division.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const maxActive = Math.max(...dailyTrend.map(d => d.activeUsers), 1)
  const maxApiCalls = Math.max(...dailyTrend.map(d => d.apiCalls), 1)

  const getTimeframeLabel = () => {
    if (currentTimeframe === 'today') return 'Today'
    if (currentTimeframe === '7days') return 'This Week'
    if (currentTimeframe === 'month') return 'This Month'
    return 'Last 30 Days'
  }

  const getTimeframeTitle = () => {
    if (currentTimeframe === 'today') return 'Hourly Active Users (Today — IST)'
    if (currentTimeframe === '7days') return 'Daily Active Users (This Week)'
    if (currentTimeframe === 'month') return 'Daily Active Users (This Month)'
    return 'Daily Active Users (Last 30 Days)'
  }

  const getInactiveTitle = () => {
    if (currentTimeframe === 'today') return 'Inactive Users (No Activity Recorded Today)'
    if (currentTimeframe === '7days') return 'Inactive Users (No Activity This Week)'
    if (currentTimeframe === 'month') return 'Inactive Users (No Activity This Month)'
    return 'Inactive Users (No Activity in 30 Days)'
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '2rem' }}>
      <LoadingOverlay show={isPending} />
      
      {/* ── Page Header & Instant Timeframe Selector ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <Link
          href="/dashboard/admin/monitor"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.8125rem',
            fontWeight: 700,
            color: '#2563EB',
            textDecoration: 'none',
            width: 'fit-content'
          }}
        >
          ← Back to Ops Monitor
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={PAGE_TITLE_STYLE}>
              Application Analytics & Telemetry
            </h1>
            <p style={PAGE_SUBTITLE_STYLE}>
              Real-Time System Telemetry & Cross-Verified User Engagement
            </p>
          </div>

          {/* Instant Timeframe Selector Bar (0ms Latency) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#F1F5F9', padding: '0.25rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0 0.4rem', color: '#64748B', fontSize: '0.75rem', fontWeight: 700 }}>
            <Calendar size={13} />
            <span>Timeframe:</span>
          </div>
          
          {[
            { id: 'today', label: 'Today' },
            { id: '7days', label: 'This Week' },
            { id: 'month', label: 'This Month' },
            { id: '30days', label: 'Last 30 Days' }
          ].map(tf => (
            <button
              key={tf.id}
              onClick={() => handleTimeframeChange(tf.id as Parameters<typeof handleTimeframeChange>[0])}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.5rem',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer',
                background: currentTimeframe === tf.id ? '#0F172A' : 'transparent',
                color: currentTimeframe === tf.id ? '#FFFFFF' : '#64748B',
                boxShadow: currentTimeframe === tf.id ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
                transition: 'all 0.1s ease'
              }}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>
    </div>

      {/* ── KPI Summary Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.875rem' }}>
        {/* Card 1: Active Users in selected timeframe window */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>Active Users ({getTimeframeLabel()})</span>
            <Users size={15} color="#3B6FFF" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0F172A' }}>{summary.dauToday}</div>
        </div>

        {/* Card 2: Rolling 30-Day MAU */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>MAU (30 Days)</span>
            <TrendingUp size={15} color="#10B981" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0F172A' }}>{summary.mau30Days}</div>
        </div>

        {/* Card 3: Total Events in window */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>Events ({getTimeframeLabel()})</span>
            <Activity size={15} color="#8B5CF6" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0F172A' }}>{summary.totalLogsIn30Days.toLocaleString()}</div>
        </div>

        {/* Card 4: Errors in window */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>API Errors ({getTimeframeLabel()})</span>
            <AlertTriangle size={15} color={summary.failedApiCallsToday > 0 ? '#EF4444' : '#64748B'} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: summary.failedApiCallsToday > 0 ? '#EF4444' : '#0F172A' }}>{summary.failedApiCallsToday}</div>
        </div>

        {/* Card 5: Avg Latency */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>Avg Latency ({getTimeframeLabel()})</span>
            <Clock size={15} color="#F59E0B" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0F172A' }}>{summary.avgResponseTimeMs} <span style={{ fontSize: '0.75rem', color: '#64748B' }}>ms</span></div>
        </div>

        {/* Card 6: Health Index */}
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>Success Rate</span>
            <CheckCircle2 size={15} color="#10B981" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10B981' }}>{summary.successRatePercent}%</div>
        </div>
      </div>

      {/* ── Segmented Navigation Tabs ── */}
      <div style={{ display: 'flex', gap: '0.35rem', borderBottom: '1px solid #E2E8F0', paddingBottom: '0.35rem' }}>
        <button
          onClick={() => setActiveTab('usage')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '0.5rem',
            border: 'none',
            fontSize: '0.8125rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: activeTab === 'usage' ? '#0F172A' : 'transparent',
            color: activeTab === 'usage' ? '#fff' : '#64748B'
          }}
        >
          <BarChart3 size={14} />
          <span>Feature Usage</span>
        </button>

        <button
          onClick={() => setActiveTab('api')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '0.5rem',
            border: 'none',
            fontSize: '0.8125rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: activeTab === 'api' ? '#0F172A' : 'transparent',
            color: activeTab === 'api' ? '#fff' : '#64748B'
          }}
        >
          <Activity size={14} />
          <span>API Metrics</span>
        </button>

        <button
          onClick={() => setActiveTab('inactive')}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '0.5rem',
            border: 'none',
            fontSize: '0.8125rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: activeTab === 'inactive' ? '#0F172A' : 'transparent',
            color: activeTab === 'inactive' ? '#fff' : '#64748B'
          }}
        >
          <UserX size={14} />
          <span>Inactive Users ({inactiveEmployees.length})</span>
        </button>
      </div>

      {/* ── TAB 1: User & Feature Usage ── */}
      {activeTab === 'usage' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Active Users Chart Container */}
          <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.875rem', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                  {getTimeframeTitle()}
                </h3>
                <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>
                  Peak Active Users: <span style={{ fontWeight: 800, color: '#3B6FFF' }}>{maxActive} Users</span>
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: '#F8FAFC', padding: '0.2rem', borderRadius: '0.5rem', border: '1px solid #E2E8F0' }}>
                <button
                  onClick={() => setChartType('bar')}
                  style={{
                    padding: '0.25rem 0.5rem',
                    borderRadius: '0.375rem',
                    border: 'none',
                    fontSize: '0.6875rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    background: chartType === 'bar' ? '#FFFFFF' : 'transparent',
                    color: chartType === 'bar' ? '#0F172A' : '#64748B',
                    boxShadow: chartType === 'bar' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                  }}
                >
                  <BarChart3 size={12} />
                  <span>Bar Chart</span>
                </button>

                <button
                  onClick={() => setChartType('curve')}
                  style={{
                    padding: '0.25rem 0.5rem',
                    borderRadius: '0.375rem',
                    border: 'none',
                    fontSize: '0.6875rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    background: chartType === 'curve' ? '#FFFFFF' : 'transparent',
                    color: chartType === 'curve' ? '#0F172A' : '#64748B',
                    boxShadow: chartType === 'curve' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                  }}
                >
                  <LineChart size={12} />
                  <span>Curve</span>
                </button>
              </div>
            </div>

            {chartType === 'bar' ? (
              /* High-Contrast Clear Bar Chart */
              <div style={{ height: '170px', display: 'flex', alignItems: 'flex-end', gap: '4px', borderBottom: '1px solid #F1F5F9', paddingBottom: '0.25rem' }}>
                {dailyTrend.map((pt, i) => {
                  const heightPercent = Math.max((pt.activeUsers / maxActive) * 100, 6)
                  const isToday = i === dailyTrend.length - 1
                  return (
                    <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }} title={`${pt.date}: ${pt.activeUsers} active users`}>
                      {pt.activeUsers > 0 && (
                        <span style={{ fontSize: '0.625rem', fontWeight: 800, color: isToday ? '#2563EB' : '#475569', marginBottom: '2px' }}>
                          {pt.activeUsers}
                        </span>
                      )}
                      <div 
                        style={{
                          width: '100%',
                          borderRadius: '4px 4px 0 0',
                          background: pt.activeUsers > 0 ? (isToday ? 'linear-gradient(to top, #2563EB, #3B82F6)' : '#3B6FFF') : '#E2E8F0',
                          height: `${heightPercent}%`,
                          transition: 'height 0.3s ease'
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            ) : (
              /* Smooth SVG Line Chart */
              <div style={{ width: '100%', overflowX: 'auto' }}>
                <svg viewBox="0 0 800 180" style={{ width: '100%', height: 'auto', minWidth: '600px', display: 'block' }}>
                  <defs>
                    <linearGradient id="dauGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B6FFF" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#3B6FFF" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid lines */}
                  {[0, 0.5, 1].map((pct, idx) => {
                    const y = 140 - pct * 110
                    return <line key={idx} x1="40" y1={y} x2="760" y2={y} stroke="#F1F5F9" strokeWidth="1" strokeDasharray="4,4" />
                  })}

                  {/* Area & Line */}
                  {(() => {
                    const pts = dailyTrend.map((pt, i) => {
                      const x = 40 + (dailyTrend.length > 1 ? (i / (dailyTrend.length - 1)) * 720 : 360)
                      const y = 140 - (pt.activeUsers / maxActive) * 110
                      return { x, y, val: pt.activeUsers, date: pt.date }
                    })

                    let pathD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
                    for (let i = 0; i < pts.length - 1; i++) {
                      const p0 = pts[Math.max(0, i - 1)]
                      const p1 = pts[i]
                      const p2 = pts[i + 1]
                      const p3 = pts[Math.min(pts.length - 1, i + 2)]
                      const cp1x = p1.x + (p2.x - p0.x) / 6
                      const cp1y = p1.y + (p2.y - p0.y) / 6
                      const cp2x = p2.x - (p3.x - p1.x) / 6
                      const cp2y = p2.y - (p3.y - p1.y) / 6
                      pathD += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
                    }

                    const areaD = `${pathD} L ${pts[pts.length - 1].x} 140 L ${pts[0].x} 140 Z`

                    return (
                      <>
                        <path d={areaD} fill="url(#dauGradient)" />
                        <path d={pathD} fill="none" stroke="#3B6FFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        {pts.map((pt, i) => (
                          <circle key={i} cx={pt.x} cy={pt.y} r="3.5" fill="#FFF" stroke="#3B6FFF" strokeWidth="2" />
                        ))}
                      </>
                    )
                  })()}
                </svg>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#94A3B8', marginTop: '0.4rem', fontWeight: 600 }}>
              <span>{currentTimeframe === 'today' ? '00:00 (midnight)' : (dailyTrend[0]?.date || '')}</span>
              <span>{currentTimeframe === 'today' ? '23:00' : (dailyTrend[dailyTrend.length - 1]?.date || '')}</span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1.25rem' }}>
            
            {/* Top 10 Features Used */}
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.875rem', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '1rem' }}>
                <Layers size={15} color="#16A34A" />
                <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>Top Features Used</h3>
              </div>

              {topFeatures.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94A3B8', fontSize: '0.75rem' }}>
                  No feature events recorded for selected timeframe.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {topFeatures.slice(0, 10).map((feat, idx) => {
                    const maxCount = topFeatures[0].count || 1
                    const widthPct = Math.max((feat.count / maxCount) * 100, 8)
                    return (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                          <span>{feat.eventName}</span>
                          <span style={{ color: '#0F172A', fontWeight: 800 }}>{feat.count}</span>
                        </div>
                        <div style={{ width: '100%', background: '#F1F5F9', borderRadius: '999px', height: '8px', overflow: 'hidden' }}>
                          <div style={{ width: `${widthPct}%`, background: '#16A34A', height: '100%', borderRadius: '999px' }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Role Breakdown Details */}
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.875rem', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Users size={15} color="#8B5CF6" />
                  <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>Role Breakdown</h3>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: '#F8FAFC', padding: '0.2rem 0.4rem', borderRadius: '0.375rem', border: '1px solid #E2E8F0' }}>
                  <Filter size={11} color="#64748B" />
                  <select 
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    style={{ background: 'transparent', border: 'none', fontSize: '0.6875rem', fontWeight: 700, color: '#475569', outline: 'none', cursor: 'pointer' }}
                  >
                    <option value="all">All Roles</option>
                    <option value="rep">Doctor Reps</option>
                    <option value="area_manager">Area Managers</option>
                    <option value="division_manager">Division Managers</option>
                  </select>
                </div>
              </div>

              {filteredRoleUsage.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94A3B8', fontSize: '0.75rem' }}>
                  No usage data for selected role.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '250px', overflowY: 'auto' }}>
                  {filteredRoleUsage.map((item, idx) => {
                    const badge = ROLE_COLORS[item.role] || { bg: '#F1F5F9', color: '#475569', label: item.role }
                    return (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '0.5rem 0.75rem', background: '#F8FAFC', borderRadius: '0.5rem', border: '1px solid #F1F5F9'
                      }}>
                        <div>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1E293B' }}>{item.eventName}</div>
                          <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 700, background: badge.bg, color: badge.color }}>
                            {badge.label}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#0F172A' }}>
                          {item.count}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: API Metrics & System Request Volume ── */}
      {activeTab === 'api' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* API Volume Chart — Fixed Container Height so Bars render 100% visible */}
          <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.875rem', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                System Request Volume ({currentTimeframe})
              </h3>
              <span style={{ fontSize: '0.6875rem', color: '#8B5CF6', fontWeight: 700, background: '#F5F3FF', padding: '0.2rem 0.5rem', borderRadius: '0.375rem', border: '1px solid #DDD6FE' }}>
                Peak Requests: {maxApiCalls.toLocaleString()}
              </span>
            </div>

            <div style={{ height: '160px', width: '100%', position: 'relative', display: 'flex', alignItems: 'flex-end', gap: '4px', borderBottom: '1px solid #F1F5F9', paddingBottom: '0.25rem', boxSizing: 'border-box' }}>
              {dailyTrend.map((pt, i) => {
                const heightPercent = Math.max((pt.apiCalls / maxApiCalls) * 100, 5)
                return (
                  <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }} title={`${pt.date}: ${pt.apiCalls} requests`}>
                    {pt.apiCalls > 0 && (
                      <span style={{ fontSize: '0.55rem', fontWeight: 800, color: '#7C3AED', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                        {pt.apiCalls}
                      </span>
                    )}
                    <div 
                      style={{
                        width: '100%',
                        borderRadius: '4px 4px 0 0',
                        background: 'linear-gradient(to top, #7C3AED, #8B5CF6)',
                        height: `${heightPercent}%`,
                        minHeight: pt.apiCalls > 0 ? '4px' : '0px',
                        transition: 'height 0.3s ease'
                      }}
                    />
                  </div>
                )
              })}
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#94A3B8', marginTop: '0.4rem', fontWeight: 600 }}>
              <span>{dailyTrend[0]?.date}</span>
              <span>{dailyTrend[dailyTrend.length - 1]?.date}</span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '1.25rem' }}>
            
            {/* Top Slow APIs Table */}
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '1rem' }}>
                <Clock size={15} color="#F59E0B" />
                <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0F172A', margin: 0 }}>API & Feature Latency</h3>
              </div>

              {topApis.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94A3B8', fontSize: '0.75rem' }}>
                  No API request telemetry logged for this timeframe.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #E2E8F0', color: '#94A3B8', fontWeight: 700, fontSize: '0.625rem', letterSpacing: '0.05em' }}>
                        <th style={{ paddingBottom: '0.5rem' }}>Endpoint / Feature</th>
                        <th style={{ paddingBottom: '0.5rem' }}>Avg</th>
                        <th style={{ paddingBottom: '0.5rem' }}>Max</th>
                        <th style={{ paddingBottom: '0.5rem', textAlign: 'right' }}>Calls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topApis.slice(0, 10).map((api, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #F8FAFC' }}>
                          <td style={{ padding: '0.5rem 0', fontFamily: 'monospace', fontWeight: 600, color: '#1E293B', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={api.endpoint}>
                            {api.endpoint}
                          </td>
                          <td style={{ padding: '0.5rem 0', fontWeight: 700, color: api.avgTimeMs > 300 ? '#EF4444' : '#334155' }}>
                            {api.avgTimeMs} ms
                          </td>
                          <td style={{ padding: '0.5rem 0', color: '#64748B' }}>{api.maxTimeMs} ms</td>
                          <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>{api.callCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent API Error Logs */}
            <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '1rem' }}>
                <AlertTriangle size={15} color="#EF4444" />
                <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0F172A', margin: 0 }}>API & System Errors</h3>
              </div>

              {apiErrorsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#10B981', fontSize: '0.75rem', fontWeight: 700 }}>
                  <CheckCircle2 size={24} color="#10B981" style={{ margin: '0 auto 0.5rem auto' }} />
                  Zero API / Exception Errors Recorded
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '250px', overflowY: 'auto' }}>
                  {apiErrorsList.map((err) => (
                    <div key={err.id} style={{ padding: '0.5rem 0.625rem', background: '#FEF2F2', border: '1px solid #FEE2E2', borderRadius: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontFamily: 'monospace', fontSize: '0.6875rem', marginBottom: '0.2rem' }}>
                        <span style={{ fontWeight: 700, color: '#991B1B' }}>{err.endpoint || 'Unknown Route'}</span>
                        <span style={{ background: '#FCA5A5', color: '#7F1D1D', padding: '1px 4px', borderRadius: '3px', fontSize: '0.625rem', fontWeight: 800 }}>
                          {err.statusCode || 500}
                        </span>
                      </div>
                      {err.errorMessage && (
                        <div style={{ fontSize: '0.625rem', color: '#451A03', fontFamily: 'monospace' }}>
                          {err.errorMessage}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: Inactive Users (Timeframe-Aware & Cross-Verified) ── */}
      {activeTab === 'inactive' && (
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                  {getInactiveTitle()}
                </h3>
                <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#047857', background: '#D1FAE5', padding: '2px 8px', borderRadius: '99px', display: 'flex', alignItems: 'center', gap: '2px' }}>
                  <Check size={11} /> Dynamic Threshold
                </span>
              </div>
              <p style={{ fontSize: '0.6875rem', color: '#64748B', margin: '2px 0 0 0', fontWeight: 600 }}>
                Verified across telemetry event logs & field doctor visit logs
              </p>
            </div>

            <div style={{ position: 'relative', minWidth: '200px' }}>
              <Search size={13} color="#94A3B8" style={{ position: 'absolute', left: '8px', top: '8px' }} />
              <input
                type="text"
                placeholder="Search by name, email, division..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.4rem 0.625rem 0.4rem 2rem',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '0.5rem',
                  fontSize: '0.75rem',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {filteredInactive.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#10B981', fontSize: '0.75rem', fontWeight: 700 }}>
              Zero inactive users found for this timeframe. All active staff members have logged activity within this period.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E2E8F0', color: '#94A3B8', fontWeight: 700, fontSize: '0.625rem', letterSpacing: '0.05em' }}>
                    <th style={{ paddingBottom: '0.5rem' }}>User</th>
                    <th style={{ paddingBottom: '0.5rem' }}>Role</th>
                    <th style={{ paddingBottom: '0.5rem' }}>Division</th>
                    <th style={{ paddingBottom: '0.5rem', textAlign: 'right' }}>Last Active Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInactive.map((emp) => {
                    const badge = ROLE_COLORS[emp.role] || { bg: '#F1F5F9', color: '#475569', label: emp.role }
                    return (
                      <tr key={emp.id} style={{ borderBottom: '1px solid #F8FAFC' }}>
                        <td style={{ padding: '0.5rem 0', fontWeight: 700, color: '#0F172A' }}>
                          <div>{emp.name}</div>
                          <div style={{ fontSize: '0.625rem', color: '#64748B', fontWeight: 500 }}>{emp.email}</div>
                        </td>
                        <td style={{ padding: '0.5rem 0' }}>
                          <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 700, background: badge.bg, color: badge.color }}>
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ padding: '0.5rem 0', color: '#475569', fontWeight: 600 }}>{emp.division}</td>
                        <td style={{ padding: '0.5rem 0', textAlign: 'right' }}>
                          {emp.lastActive ? (
                            <span style={{ color: '#EF4444', fontWeight: 800 }}>
                              {new Date(emp.lastActive).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}
                            </span>
                          ) : (
                            <span style={{ color: '#94A3B8', fontStyle: 'italic', fontWeight: 700 }}>No Recorded Activity</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

    </div>
  )
}
