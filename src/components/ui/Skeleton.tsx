// src/components/ui/Skeleton.tsx
// G-07: Standardized Skeleton Loaders for mobile cards and compact rows

import React from 'react'

export function SkeletonRow({ height = 64 }: { height?: number }) {
  return (
    <div
      style={{
        height: `${height}px`,
        background: '#FFFFFF',
        borderRadius: '0.75rem',
        border: '1px solid #E2E8F0',
        padding: '0.5rem 0.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.625rem',
        boxSizing: 'border-box',
        width: '100%',
        animation: 'skeletonPulse 1.5s ease-in-out infinite'
      }}
    >
      <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#F1F5F9', flexShrink: 0 }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <div style={{ width: '55%', height: '14px', background: '#F1F5F9', borderRadius: '4px' }} />
        <div style={{ width: '35%', height: '11px', background: '#F8FAFC', borderRadius: '4px' }} />
      </div>
      <div style={{ display: 'flex', gap: '0.35rem' }}>
        <div style={{ width: '40px', height: '40px', borderRadius: '0.5rem', background: '#F8FAFC' }} />
        <div style={{ width: '40px', height: '40px', borderRadius: '0.5rem', background: '#F8FAFC' }} />
      </div>
    </div>
  )
}

export function SkeletonCard({ height = 110 }: { height?: number }) {
  return (
    <div
      style={{
        height: `${height}px`,
        background: '#FFFFFF',
        borderRadius: '0.875rem',
        border: '1px solid #E2E8F0',
        padding: '1rem',
        boxSizing: 'border-box',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        animation: 'skeletonPulse 1.5s ease-in-out infinite'
      }}
    >
      <div style={{ width: '40%', height: '16px', background: '#F1F5F9', borderRadius: '4px' }} />
      <div style={{ width: '70%', height: '24px', background: '#E2E8F0', borderRadius: '6px' }} />
      <div style={{ width: '50%', height: '12px', background: '#F8FAFC', borderRadius: '4px' }} />
    </div>
  )
}

export function SkeletonList({ count = 8, height = 64 }: { count?: number; height?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', width: '100%' }}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonRow key={i} height={height} />
      ))}
      <style>{`
        @keyframes skeletonPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.55; }
        }
      `}</style>
    </div>
  )
}
