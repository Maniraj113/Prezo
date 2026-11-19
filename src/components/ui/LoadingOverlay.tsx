'use client'
// src/components/ui/LoadingOverlay.tsx
// Centered "Loading..." card over the page while a filter change (month, division) reloads data.
// Same look as src/app/dashboard/loading.tsx.

export function LoadingOverlay({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(248, 250, 252, 0.55)', padding: '1rem',
      }}
    >
      <div style={{
        background: '#FFFFFF', borderRadius: '1.25rem', padding: '1.5rem 2.25rem', border: '1px solid #E2E8F0',
        boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.875rem',
      }}>
        <div style={{
          width: 40, height: 40, borderRadius: '50%', border: '3.5px solid #E2E8F0', borderTop: '3.5px solid #2563EB',
          animation: 'loadingOverlaySpin 0.75s linear infinite',
        }} />
        <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.01em' }}>Loading...</span>
      </div>
      <style>{'@keyframes loadingOverlaySpin { to { transform: rotate(360deg) } }'}</style>
    </div>
  )
}
