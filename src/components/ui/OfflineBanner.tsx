'use client'
// src/components/ui/OfflineBanner.tsx
// G-08: Small mobile-friendly offline indicator banner

import React, { useState, useEffect } from 'react'
import { WifiOff, Wifi } from 'lucide-react'
import { useOnlineStatus } from '@/lib/hooks'

export function OfflineBanner() {
  const isOnline = useOnlineStatus()
  const [justReconnected, setJustReconnected] = useState(false)

  // Show "Back online" for 3 seconds after reconnecting (set from the event, not during an effect body)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const handleOnline = () => {
      setJustReconnected(true)
      clearTimeout(timer)
      timer = setTimeout(() => setJustReconnected(false), 3000)
    }
    const handleOffline = () => setJustReconnected(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (isOnline && !justReconnected) return null

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        width: '100%',
        padding: '0.45rem 1rem',
        background: justReconnected ? '#10B981' : '#F59E0B',
        color: '#FFFFFF',
        fontSize: '0.75rem',
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        zIndex: 50,
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
        transition: 'background-color 0.3s ease'
      }}
    >
      {justReconnected ? (
        <>
          <Wifi size={14} />
          <span>Back online. Syncing visits...</span>
        </>
      ) : (
        <>
          <WifiOff size={14} />
          <span>You are offline. Logged visits will queue locally.</span>
        </>
      )}
    </div>
  )
}

