'use client'
// src/components/layout/Sidebar.tsx — Premium Redesign with Collapsible Hamburger

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { UserRole } from '@/types/database'
import {
  LayoutDashboard, Stethoscope, ClipboardList,
  LogOut, Package, ChevronRight, Zap, Users,
  BarChart3, FileSpreadsheet, CalendarDays, CalendarRange,
  Menu, Shield, Gauge, Sparkles
} from 'lucide-react'
import { getTenantBranding } from '@/lib/config/tenant'
import { useHasMounted } from '@/lib/hooks'

interface NavItem {
  href: string
  label: string
  icon: React.ElementType
  roles: UserRole[]
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard',          label: 'Overview',       icon: LayoutDashboard, roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/prep',     label: "Today's prep (AI)", icon: Sparkles,       roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/planner',   label: 'Daily Planner', icon: Zap,             roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/doctors',  label: 'My Doctors',     icon: Stethoscope,     roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/visits',   label: 'Visit Log',      icon: ClipboardList,   roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/calendar', label: 'My days', icon: CalendarRange,   roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/followups', label: 'Follow-ups',    icon: CalendarDays,    roles: ['area_manager', 'division_manager', 'admin', 'ceo'] },
  { href: '/dashboard/secondary-sales', label: 'Sales',   icon: FileSpreadsheet, roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/products',  label: 'Products',      icon: Package,         roles: ['rep', 'division_manager', 'admin', 'area_manager', 'ceo'] },
  { href: '/dashboard/reports',  label: 'Executive Reports', icon: BarChart3,    roles: ['ceo'] },
  { href: '/dashboard/employees',label: 'Employees',     icon: Users,           roles: ['ceo', 'admin'] },
  { href: '/dashboard/admin',    label: 'Admin Panel',   icon: Shield,          roles: ['ceo', 'admin'] },
  // Shown only to the Ops Monitor allow-list (canSeeOpsMonitor), whatever the role
  { href: '/dashboard/admin/monitor', label: 'Ops Monitor', icon: Gauge, roles: [] },
]

interface SidebarProps {
  role: UserRole
  userName: string
  onSignOut: () => void
  allowDivisionManagerReports?: boolean
  canSeeOpsMonitor?: boolean
}

export function Sidebar({ role, userName, onSignOut, allowDivisionManagerReports, canSeeOpsMonitor }: SidebarProps) {
  const pathname = usePathname()
  const mounted = useHasMounted()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const branding = getTenantBranding()

  // localStorage is only available after hydration, so the saved preference is applied in an effect
  useEffect(() => {
    const saved = localStorage.getItem('sidebar_collapsed')
    if (saved === 'true') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only storage read after hydration
      setIsCollapsed(true)
    }
  }, [])

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev
      localStorage.setItem('sidebar_collapsed', String(next))
      return next
    })
  }

  const visibleItems = mounted ? NAV_ITEMS.filter(item => {
    if (item.href === '/dashboard/admin/monitor') return Boolean(canSeeOpsMonitor)
    if (item.href === '/dashboard/reports') {
      return role === 'ceo' || (Boolean(allowDivisionManagerReports) && role === 'division_manager')
    }
    return item.roles.includes(role)
  }) : []

  const handleSignOut = () => {
    onSignOut()
  }

  return (
    <aside style={{
      width: isCollapsed ? '76px' : '260px',
      flexShrink: 0,
      height: '100dvh',
      position: 'sticky',
      top: 0,
      background: 'linear-gradient(180deg, #0A0F1E 0%, #0D1530 100%)',
      borderRight: '1px solid rgba(255,255,255,0.06)',
      zIndex: 50,
      overflow: 'hidden',
      transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
    }} className="hidden lg:flex flex-col">

      {/* Ambient glow */}
      <div style={{
        position: 'absolute', top: '-40px', left: '-40px',
        width: '200px', height: '200px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(59,111,255,0.08) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* ── Brand Header with Hamburger Toggle ── */}
      <div style={{
        padding: isCollapsed ? '1.25rem 0.5rem 1rem' : '1.25rem 1.25rem 1rem',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: isCollapsed ? 'center' : 'space-between',
        flexDirection: isCollapsed ? 'column' : 'row',
        gap: isCollapsed ? '0.75rem' : '0.5rem'
      }}>
        <Link href="/dashboard" style={{
          textDecoration: 'none',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          minWidth: 0
        }}>
          <div style={{
            width: '38px', height: '38px', borderRadius: '10px',
            background: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(0,0,0,0.1)',
            flexShrink: 0,
            overflow: 'hidden'
          }}>
            <Image src="/logo.png" alt="Logo" width={38} height={38} priority style={{ objectFit: 'contain' }} />
          </div>
          {!isCollapsed && (
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: '0.9375rem', color: '#fff', letterSpacing: '-0.01em', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {branding.name}
              </div>
              <div style={{ fontSize: '0.5625rem', fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.18em', textTransform: 'uppercase', marginTop: '3px' }}>
                Field Intelligence
              </div>
            </div>
          )}
        </Link>

        {/* Desktop Hamburger Toggle Button */}
        <button
          type="button"
          onClick={toggleCollapse}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse to icons'}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '0.5rem',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'rgba(255,255,255,0.6)',
            transition: 'all 0.15s ease',
            flexShrink: 0
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.12)'
            e.currentTarget.style.color = '#fff'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.06)'
            e.currentTarget.style.color = 'rgba(255,255,255,0.6)'
          }}
        >
          <Menu size={16} />
        </button>
      </div>

      {/* ── Navigation ── */}
      <div style={{
        flex: 1,
        padding: isCollapsed ? '1rem 0.5rem' : '1.25rem 0.875rem',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem'
      }}>
        {!isCollapsed && (
          <div style={{
            fontSize: '0.5625rem',
            fontWeight: 700,
            color: 'rgba(255,255,255,0.2)',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            padding: '0 0.625rem',
            marginBottom: '0.5rem'
          }}>
            Command Center
          </div>
        )}

        {visibleItems.map((item) => {
          const Icon = item.icon
          const isExact = pathname === item.href
          const isSubPath = item.href !== '/dashboard' && pathname.startsWith(item.href + '/')
          const hasMoreSpecificMatch = visibleItems.some(
            other => other.href !== item.href && other.href.startsWith(item.href) && (pathname === other.href || pathname.startsWith(other.href + '/'))
          )
          const isActive = isExact || (isSubPath && !hasMoreSpecificMatch)

          return (
            <Link
              key={item.href}
              href={item.href}
              title={isCollapsed ? item.label : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: isCollapsed ? 'center' : 'space-between',
                padding: isCollapsed ? '0.625rem 0' : '0.6875rem 0.875rem',
                borderRadius: '0.75rem',
                textDecoration: 'none',
                transition: 'all 0.2s ease',
                background: isActive ? 'rgba(59,111,255,0.18)' : 'transparent',
                border: isActive ? '1px solid rgba(59,111,255,0.25)' : '1px solid transparent',
                color: isActive ? '#fff' : 'rgba(255,255,255,0.45)',
                marginBottom: '1px',
                position: 'relative'
              }}
              className={cn('sidebar-nav-item', isActive && 'active')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isActive ? 'rgba(59,111,255,0.3)' : 'rgba(255,255,255,0.05)',
                  flexShrink: 0,
                  transition: 'all 0.2s ease',
                }}>
                  <Icon size={16} color={isActive ? '#93BBFF' : 'rgba(255,255,255,0.45)'} />
                </div>
                {!isCollapsed && (
                  <span style={{ fontSize: '0.8125rem', fontWeight: isActive ? 700 : 500, transition: 'all 0.2s ease', letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>
                    {item.label}
                  </span>
                )}
              </div>
              {!isCollapsed && isActive && <ChevronRight size={14} color="rgba(255,255,255,0.4)" />}
            </Link>
          )
        })}
      </div>

      {/* ── User Footer ── */}
      <div style={{
        padding: isCollapsed ? '0.75rem 0.5rem' : '1rem',
        borderTop: '1px solid rgba(255,255,255,0.06)',
      }}>
        {isCollapsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
            <div
              title={`${userName} (${role.replace('_', ' ')})`}
              style={{
                width: '36px', height: '36px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #3B6FFF, #8B5CF6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.8125rem', fontWeight: 800, color: '#fff',
                cursor: 'default'
              }}
            >
              {userName.charAt(0).toUpperCase()}
            </div>
            <button
              onClick={handleSignOut}
              title="End Session (Sign Out)"
              style={{
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(239,68,68,0.08)',
                border: '1px solid rgba(239,68,68,0.15)',
                borderRadius: '8px',
                color: 'rgba(255,255,255,0.4)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(239,68,68,0.2)'
                e.currentTarget.style.color = '#FCA5A5'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(239,68,68,0.08)'
                e.currentTarget.style.color = 'rgba(255,255,255,0.4)'
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <div style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '1rem',
            padding: '0.875rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{
                width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
                background: 'linear-gradient(135deg, #3B6FFF, #8B5CF6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.8125rem', fontWeight: 800, color: '#fff',
              }}>
                {userName.charAt(0).toUpperCase()}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {userName}
                </div>
                <div style={{ fontSize: '0.5625rem', fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.15em', marginTop: '2px' }}>
                  {role.replace('_', ' ')}
                </div>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              style={{
                width: '100%',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                padding: '0.5rem',
                background: 'rgba(239,68,68,0.05)',
                border: '1px solid rgba(239,68,68,0.1)',
                borderRadius: '0.5rem',
                color: 'rgba(255,255,255,0.3)',
                fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(239,68,68,0.12)'
                e.currentTarget.style.borderColor = 'rgba(239,68,68,0.25)'
                e.currentTarget.style.color = '#FCA5A5'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(239,68,68,0.05)'
                e.currentTarget.style.borderColor = 'rgba(239,68,68,0.1)'
                e.currentTarget.style.color = 'rgba(255,255,255,0.3)'
              }}
            >
              <LogOut size={13} />
              End Session
            </button>
          </div>
        )}
      </div>

      <style>{`
        .sidebar-nav-item:hover:not(.active) {
          background: rgba(255,255,255,0.05) !important;
          color: rgba(255,255,255,0.75) !important;
        }
      `}</style>
    </aside>
  )
}

