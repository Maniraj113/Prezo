'use client'

import { useState } from 'react'
import { X } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  content: string
  priority: 'low' | 'normal' | 'high' | 'critical'
  category: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
  created_at: string
  expires_at: string | null
  is_active: number | boolean
}

interface CriticalBannerProps {
  announcements: Announcement[]
}

export function CriticalBanner({ announcements }: CriticalBannerProps) {
  const [closed, setClosed] = useState(false)

  if (closed || !announcements || announcements.length === 0) return null

  const latest = announcements[0]

  return (
    <div style={{
      width: '100%',
      background: 'linear-gradient(90deg, #F87171 0%, #EF4444 100%)',
      color: '#fff',
      padding: '0.75rem 1.25rem',
      boxShadow: '0 4px 20px rgba(239, 68, 68, 0.25)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '1rem',
      borderBottom: '1px solid #DC2626',
      zIndex: 1000,
      position: 'relative',
      animation: 'slideDown 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
        <div style={{
          width: '8px', height: '8px', borderRadius: '50%', background: '#fff',
          boxShadow: '0 0 10px #fff', animation: 'bannerPulse 1.5s infinite',
          flexShrink: 0
        }} />
        <span style={{
          fontSize: '0.6875rem', fontWeight: 900, textTransform: 'uppercase',
          letterSpacing: '0.05em', background: 'rgba(255,255,255,0.2)',
          padding: '0.15rem 0.4rem', borderRadius: '4px', flexShrink: 0,
          display: 'inline-block'
        }}>
          CRITICAL ALERT
        </span>
        <strong style={{ fontSize: '0.875rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {latest.title}
        </strong>
        <span style={{
          fontSize: '0.8125rem', fontWeight: 600, opacity: 0.95,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
        }}>
          — {latest.content}
        </span>
      </div>

      <button
        onClick={() => setClosed(true)}
        style={{
          background: 'rgba(255, 255, 255, 0.15)',
          border: 'none',
          borderRadius: '50%',
          width: '26px',
          height: '26px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          cursor: 'pointer',
          transition: 'all 0.15s',
          flexShrink: 0
        }}
        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.25)'}
        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)'}
      >
        <X size={14} strokeWidth={2.5} />
      </button>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes slideDown {
          0% { transform: translateY(-100%); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        @keyframes bannerPulse {
          0% { transform: scale(0.9); opacity: 0.5; }
          50% { transform: scale(1.2); opacity: 1; }
          100% { transform: scale(0.9); opacity: 0.5; }
        }
      `}} />
    </div>
  )
}
