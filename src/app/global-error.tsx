'use client' // Error boundaries must be Client Components

import { useEffect } from 'react'
import { captureOpsException } from '@/lib/telemetry'

/** Last-resort error page (root layout crashed). Reports the crash to the Ops Monitor. */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
    captureOpsException(error, {
      boundary: 'global',
      digest: error.digest ?? null,
      path: typeof window !== 'undefined' ? window.location.pathname : null,
    })

    const msg = error?.message || ''
    if (msg.includes('Failed to find Server Action') || msg.includes('older or newer deployment') || msg.includes('ChunkLoadError') || msg.includes('Loading chunk')) {
      if (typeof window !== 'undefined' && !sessionStorage.getItem('deploy_reload')) {
        sessionStorage.setItem('deploy_reload', '1')
        window.location.reload()
      }
    }
  }, [error])

  const handleRetry = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('deploy_reload')
      window.location.reload()
    } else {
      unstable_retry()
    }
  }

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'Inter, system-ui, sans-serif', background: '#F0F2F8' }}>
        <title>Meu Amor</title>
        <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ maxWidth: 420, width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16, padding: '1.5rem', textAlign: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: '#0F172A' }}>Something went wrong</h2>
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
      </body>
    </html>
  )
}
