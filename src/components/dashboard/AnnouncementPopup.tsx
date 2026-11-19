'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { X, Gift, FileText, Calendar, Check, Info, Sparkles } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  content: string
  priority: 'low' | 'normal' | 'high' | 'critical'
  category: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
  created_at: string
  expires_at: string | null
  is_active: number | boolean
  banner_type: string | null
  icon_type: string | null
  link_url: string | null
  link_text: string | null
  start_date: string | null
  display_priority: number
  target_role?: string | null
  target_division?: string | null
}

interface AnnouncementPopupProps {
  announcements: Announcement[]
}

const BANNER_STYLES: Record<string, { bg: string; border: string; iconColor: string; buttonBg: string; headerGradient?: string }> = {
  info_blue: {
    bg: 'rgba(59, 111, 255, 0.08)',
    border: 'rgba(59, 111, 255, 0.2)',
    iconColor: '#3B6FFF',
    buttonBg: 'linear-gradient(135deg, #3B6FFF 0%, #1E4FF0 100%)'
  },
  success_green: {
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.3)',
    iconColor: '#10B981',
    buttonBg: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
    headerGradient: 'linear-gradient(135deg, #D97706 0%, #10B981 100%)'
  },
  warning_yellow: {
    bg: 'rgba(245, 158, 11, 0.08)',
    border: 'rgba(245, 158, 11, 0.2)',
    iconColor: '#D97706',
    buttonBg: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)'
  },
  error_red: {
    bg: 'rgba(239, 68, 68, 0.08)',
    border: 'rgba(239, 68, 68, 0.2)',
    iconColor: '#EF4444',
    buttonBg: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)'
  }
}

export function AnnouncementPopup({ announcements }: AnnouncementPopupProps) {
  const router = useRouter()
  const [activeAnn, setActiveAnn] = useState<Announcement | null>(null)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (!announcements || announcements.length === 0) return

    const sorted = [...announcements].sort((a, b) => {
      const prioDiff = (b.display_priority || 0) - (a.display_priority || 0)
      if (prioDiff !== 0) return prioDiff
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    const now = new Date()
    const target = sorted.find(ann => {
      if (ann.start_date && new Date(ann.start_date) > now) {
        return false
      }
      const isDismissed = sessionStorage.getItem(`announcement_seen_${ann.id}`) === 'true'
      return !isDismissed
    })

    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage (dismissed announcements) is only readable after hydration
      setActiveAnn(target)
      setIsOpen(true)
    }
  }, [announcements])

  useEffect(() => {
    const handleOpenTrigger = () => {
      if (!announcements || announcements.length === 0) return

      const sorted = [...announcements].sort((a, b) => {
        const prioDiff = (b.display_priority || 0) - (a.display_priority || 0)
        if (prioDiff !== 0) return prioDiff
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      })

      const now = new Date()
      const target = sorted.find(ann => {
        if (ann.start_date && new Date(ann.start_date) > now) {
          return false
        }
        return true
      })

      if (target) {
        setActiveAnn(target)
        setIsOpen(true)
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('open-announcements-popup', handleOpenTrigger)
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('open-announcements-popup', handleOpenTrigger)
      }
    }
  }, [announcements])

  const handleClose = () => {
    if (activeAnn) {
      sessionStorage.setItem(`announcement_seen_${activeAnn.id}`, 'true')
    }
    setIsOpen(false)
  }

  const handleNavigate = (url: string) => {
    handleClose()
    if (url.startsWith('http://') || url.startsWith('https://')) {
      window.location.href = url
    } else {
      router.push(url)
    }
  }

  if (!isOpen || !activeAnn) return null

  const getIcon = (type: string | null) => {
    const size = 32
    const color = styleCfg.iconColor
    switch (type) {
      case 'sparkles':
        return <Sparkles size={size} color={color} />
      case 'gift':
        return <Gift size={size} color="#D97706" style={{ animation: 'giftBounce 1.5s infinite ease-in-out' }} />
      case 'file':
        return <FileText size={size} color={color} />
      case 'calendar':
        return <Calendar size={size} color={color} />
      case 'check':
        return <Check size={size} color={color} />
      default:
        return <Info size={size} color={color} />
    }
  }

  const styleCfg = BANNER_STYLES[activeAnn.banner_type || 'info_blue'] || BANNER_STYLES.info_blue
  const isIncentive = activeAnn.banner_type === 'success_green' || activeAnn.icon_type === 'gift'

  return (
    <div 
      style={{
        position: 'fixed', inset: 0, zIndex: 100000,
        background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '0.75rem'
      }} 
      onClick={handleClose}
    >
      <div 
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: '420px',
          maxHeight: '88vh',
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          position: 'relative',
          color: '#1E293B',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          overflow: 'hidden',
          animation: isIncentive ? 'annCelebrationIn 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)' : 'annModalFadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Top Header Section with prominent Close Button */}
        {isIncentive ? (
          <div style={{
            width: '100%',
            background: styleCfg.headerGradient,
            padding: '1rem 1.25rem',
            color: '#FFFFFF',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.2)', padding: '0.2rem 0.6rem', borderRadius: '99px', fontSize: '0.625rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <Sparkles size={10} />
              Special Reward
            </div>
            <button
              onClick={handleClose}
              style={{
                background: 'rgba(255,255,255,0.25)', border: 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: '#FFFFFF',
                width: '32px', height: '32px', borderRadius: '50%'
              }}
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem 0.5rem 1.25rem', flexShrink: 0 }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#64748B', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Announcement
            </span>
            <button
              onClick={handleClose}
              style={{
                background: '#F1F5F9', border: 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: '#475569',
                width: '32px', height: '32px', borderRadius: '50%',
                transition: 'background 0.2s'
              }}
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div style={{
          padding: '0.5rem 1.25rem 1rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.875rem',
          width: '100%',
          overflowY: 'auto',
          flex: '1 1 auto'
        }}>
          {/* Big Alert Icon in Circle wrapper */}
          <div style={{
            width: '52px', height: '52px', borderRadius: '50%',
            background: styleCfg.bg,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: `1.5px solid ${styleCfg.border}`,
            boxShadow: '0 4px 12px -2px rgba(0,0,0,0.06)',
            flexShrink: 0
          }}>
            {getIcon(activeAnn.icon_type)}
          </div>

          {/* Text Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 900, color: '#0F172A', margin: 0, lineHeight: 1.3 }}>
              {activeAnn.title}
            </h3>
            <div style={{
              width: '100%',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '0.875rem',
              padding: '1rem',
              textAlign: 'left'
            }}>
              <p style={{
                fontSize: '0.8125rem',
                color: '#334155',
                fontWeight: 600,
                margin: 0,
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit'
              }}>
                {activeAnn.content}
              </p>
            </div>
          </div>
        </div>

        {/* Fixed Footer Buttons (Always visible at bottom) */}
        <div style={{ 
          width: '100%', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '0.5rem', 
          padding: '0.75rem 1.25rem 1rem 1.25rem', 
          borderTop: '1px solid #F1F5F9',
          background: '#FFFFFF',
          flexShrink: 0
        }}>
          {activeAnn.link_url ? (
            <button
              onClick={() => handleNavigate(activeAnn.link_url!)}
              style={{
                width: '100%',
                height: '2.625rem',
                background: styleCfg.buttonBg,
                border: 'none',
                borderRadius: '0.75rem',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.875rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
              }}
            >
              {activeAnn.link_text || 'Open Screen'}
            </button>
          ) : null}

          {/* Dismiss / Close Button */}
          <button
            onClick={handleClose}
            style={{
              width: '100%',
              height: '2.5rem',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '0.75rem',
              color: '#475569',
              fontWeight: 700,
              fontSize: '0.8125rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            Got it, close
          </button>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes annModalFadeUp {
          from {
            transform: translateY(20px);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        @keyframes annCelebrationIn {
          0% {
            transform: scale(0.7) translateY(40px);
            opacity: 0;
          }
          70% {
            transform: scale(1.05) translateY(-5px);
          }
          100% {
            transform: scale(1) translateY(0);
            opacity: 1;
          }
        }
        @keyframes giftBounce {
          0%, 100% { transform: translateY(0) rotate(0); }
          50% { transform: translateY(-4px) rotate(5deg); }
        }
      `}} />
    </div>
  )
}
