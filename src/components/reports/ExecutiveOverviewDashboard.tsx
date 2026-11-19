// src/components/reports/ExecutiveOverviewDashboard.tsx
'use client'

import React from 'react'
export interface ContextualStat {
  label: string
  value: string | number
  sub: string
  color: string
}

/** The KPI cards at the top of a report. */
export function ExecutiveOverviewDashboard({ contextualStats }: { contextualStats: ContextualStat[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── 4 CONTEXTUAL KPI METRIC CARDS ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem'
      }}>
        {contextualStats.map((stat, idx) => (
          <div
            key={idx}
            style={{
              background: '#fff',
              borderRadius: '1rem',
              padding: '1.25rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
            }}
          >
            <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {stat.label}
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 900, color: stat.color, marginTop: '0.25rem' }}>
              {stat.value}
            </div>
            <div style={{ fontSize: '0.6875rem', color: '#64748B', marginTop: '2px' }}>
              {stat.sub}
            </div>
          </div>
        ))}
      </div>

      {/* ── CEO EXECUTIVE VISUAL CHARTS (SHOWN ONLY ON REPORT #1: DOCTOR PRESCRIPTION CONTINUITY) ── */}
    </div>
  )
}
