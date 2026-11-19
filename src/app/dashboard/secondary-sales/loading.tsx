// src/app/dashboard/secondary-sales/loading.tsx
import React from 'react'

export default function SecondarySalesLoading() {
  return (
    <div style={{
      maxWidth: '1440px',
      margin: '0 auto',
      padding: '1.25rem 1rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.25rem'
    }}>
      {/* Header Skeleton */}
      <div style={{
        height: '90px',
        background: '#E2E8F0',
        borderRadius: '1rem',
        animation: 'pulse 1.5s infinite ease-in-out'
      }} />

      {/* KPI Cards Skeleton */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '0.75rem'
      }}>
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} style={{
            height: '95px',
            background: '#F1F5F9',
            borderRadius: '0.75rem',
            animation: 'pulse 1.5s infinite ease-in-out'
          }} />
        ))}
      </div>

      {/* Division Split Skeleton */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '0.75rem'
      }}>
        {[1, 2].map(i => (
          <div key={i} style={{
            height: '140px',
            background: '#F1F5F9',
            borderRadius: '0.875rem',
            animation: 'pulse 1.5s infinite ease-in-out'
          }} />
        ))}
      </div>

      {/* Chart Skeleton */}
      <div style={{
        height: '300px',
        background: '#F8FAFC',
        borderRadius: '0.875rem',
        border: '1px solid #E2E8F0',
        animation: 'pulse 1.5s infinite ease-in-out'
      }} />

      {/* Tables Skeleton */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(450px, 100%), 1fr))', gap: '1.25rem' }}>
        <div style={{ height: '360px', background: '#F8FAFC', borderRadius: '0.875rem', border: '1px solid #E2E8F0' }} />
        <div style={{ height: '360px', background: '#F8FAFC', borderRadius: '0.875rem', border: '1px solid #E2E8F0' }} />
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  )
}
