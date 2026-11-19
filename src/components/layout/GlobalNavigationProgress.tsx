// src/components/layout/GlobalNavigationProgress.tsx
'use client'

import React, { useState, useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

export function GlobalNavigationProgress() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isNavigating, setIsNavigating] = useState(false)
  const currentUrl = `${pathname}?${searchParams.toString()}`
  const lastUrlRef = useRef(currentUrl)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // Whenever pathname or searchParams change, navigation has completed!
  useEffect(() => {
    if (currentUrl !== lastUrlRef.current) {
      lastUrlRef.current = currentUrl
      setIsNavigating(false)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [currentUrl])

  // Attach global click interceptor for internal links
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      // Find closest anchor tag
      const target = (e.target as HTMLElement)?.closest('a')
      if (!target) return

      const href = target.getAttribute('href')
      if (!href) return

      // Ignore external links, downloads, new tabs, and hash anchors
      if (
        (href.startsWith('http') && !href.startsWith(window.location.origin)) ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('#') ||
        target.getAttribute('target') === '_blank' ||
        target.hasAttribute('download')
      ) {
        return
      }

      // Check if target href is actually a different route
      const resolvedUrl = new URL(href, window.location.href)
      const currentFullUrl = new URL(window.location.href)

      const isSamePathAndSearch =
        resolvedUrl.pathname === currentFullUrl.pathname &&
        resolvedUrl.search === currentFullUrl.search

      if (!isSamePathAndSearch) {
        setIsNavigating(true)
        if (timerRef.current) clearTimeout(timerRef.current)
        // Auto-dismiss safety timer after 8s
        timerRef.current = setTimeout(() => {
          setIsNavigating(false)
        }, 8000)
      }
    }

    const handleCustomStart = () => {
      setIsNavigating(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        setIsNavigating(false)
      }, 8000)
    }

    const handleCustomStop = () => {
      setIsNavigating(false)
      if (timerRef.current) clearTimeout(timerRef.current)
    }

    document.addEventListener('click', handleClick, { capture: true })
    window.addEventListener('app:navigation-start', handleCustomStart)
    window.addEventListener('app:navigation-stop', handleCustomStop)

    return () => {
      document.removeEventListener('click', handleClick, { capture: true })
      window.removeEventListener('app:navigation-start', handleCustomStart)
      window.removeEventListener('app:navigation-stop', handleCustomStop)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  if (!isNavigating) return null

  return (
    <>
      <style>{`
        @keyframes navProgressShimmer {
          0% { background-position: 0% 0%; }
          50% { background-position: 100% 0%; }
          100% { background-position: 0% 0%; }
        }
        @keyframes navSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes navFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>

      {/* Top 3.5px Progress Bar */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '3.5px',
          zIndex: 999999,
          background: 'linear-gradient(90deg, #3B82F6, #10B981, #6366F1, #3B82F6)',
          backgroundSize: '300% 100%',
          animation: 'navProgressShimmer 1.5s ease-in-out infinite',
          boxShadow: '0 2px 8px rgba(59,130,246,0.6)',
          pointerEvents: 'none'
        }}
      />

      {/* Centered Screen Loading Spinner (Exact User Requirement) */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 999998,
          background: 'rgba(255, 255, 255, 0.7)',
          backdropFilter: 'blur(3px)',
          WebkitBackdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'all',
          animation: 'navFadeIn 0.15s ease-out'
        }}
      >
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '1.25rem',
            padding: '1.5rem 2.25rem',
            boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.2)',
            border: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.875rem'
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              border: '3.5px solid #E2E8F0',
              borderTop: '3.5px solid #2563EB',
              animation: 'navSpin 0.75s linear infinite'
            }}
          />
          <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.01em' }}>
            Loading...
          </span>
        </div>
      </div>
    </>
  )
}
