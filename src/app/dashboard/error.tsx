'use client' // Error boundaries must be Client Components

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { captureOpsException } from '@/lib/telemetry'

/** Shown when a dashboard screen crashes. Reports the crash to the Ops Monitor (PostHog). */
export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  const pathname = usePathname()

  useEffect(() => {
    console.error(error)
    captureOpsException(error, { boundary: 'dashboard', digest: error.digest ?? null, path: pathname })

    // If caused by deployment skew (old server action hash or old chunk), auto-reload once to fetch fresh assets
    const msg = error?.message || ''
    if (msg.includes('Failed to find Server Action') || msg.includes('older or newer deployment') || msg.includes('ChunkLoadError') || msg.includes('Loading chunk')) {
      if (typeof window !== 'undefined' && !sessionStorage.getItem('deploy_reload')) {
        sessionStorage.setItem('deploy_reload', '1')
        window.location.reload()
      }
    }
  }, [error, pathname])

  const handleRetry = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('deploy_reload')
      window.location.reload()
    } else {
      unstable_retry()
    }
  }

  return (
    <div style={{ padding: '2rem 1rem', display: 'flex', justifyContent: 'center' }}>
      <div style={{ maxWidth: 420, width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16, padding: '1.5rem', textAlign: 'center' }}>
        <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: '#0F172A' }}>This screen didn&apos;t load</h2>
        <p style={{ margin: '0.5rem 0 1.25rem', fontSize: '0.875rem', color: '#64748B' }}>
          The problem has been reported. Please try again.
        </p>
        <button
          onClick={handleRetry}
          style={{ minHeight: 44, padding: '0 1.25rem', borderRadius: 10, border: 'none', background: '#0F172A', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
        >
          Try again
        </button>
        {error.digest && (
          <div style={{ marginTop: '1rem', fontSize: '0.6875rem', color: '#94A3B8' }}>Ref: {error.digest}</div>
        )}
      </div>
    </div>
  )
}
