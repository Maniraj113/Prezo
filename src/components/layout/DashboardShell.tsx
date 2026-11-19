'use client'
// src/components/layout/DashboardShell.tsx — Premium Redesign

import { Profile } from '@/types/database'
import { Sidebar } from './Sidebar'
import { BottomNav } from './BottomNav'
import { Bell, Menu, X, LogOut, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { useState, Suspense } from 'react'
import { CriticalBanner } from '@/components/announcements/CriticalBanner'
import { OfflineBanner } from '@/components/ui/OfflineBanner'
import { AnalyticsTracker } from '@/components/analytics/AnalyticsTracker'
import { RoleSwitcher } from '@/components/dev/RoleSwitcher'
import { GlobalNavigationProgress } from './GlobalNavigationProgress'
import { getTenantBranding } from '@/lib/config/tenant'
import { OfflineSyncManager } from '@/components/pwa/OfflineSyncManager'
import type { ComponentProps } from 'react'
import { captureOpsEvent, OPS_EVENTS } from '@/lib/telemetry'
import posthog from 'posthog-js'

interface DashboardShellProps {
  children: React.ReactNode
  profile: Profile
  criticalAnnouncements?: ComponentProps<typeof CriticalBanner>['announcements']
  allowDivisionManagerReports?: boolean
  /** Ops Monitor allow-list (decided on the server) */
  canSeeOpsMonitor?: boolean
}

export function DashboardShell({ children, profile, criticalAnnouncements, allowDivisionManagerReports, canSeeOpsMonitor }: DashboardShellProps) {
  const pathname = usePathname()
  const supabase = createClient()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const branding = getTenantBranding(profile.tenant_id)

  const handleSignOut = async () => {
    try {
      console.log('Signing out...')
      // A deliberate sign-out (the Ops Monitor separates these from unexpected logouts)
      captureOpsEvent(OPS_EVENTS.signedOut, { path: pathname })
      try { posthog.reset() } catch { /* ignore */ }
      await supabase.auth.signOut()
      
      const { clearSessionCookie } = await import('@/app/login/actions')
      await clearSessionCookie()
      
      console.log('Sign out successful')
      window.location.href = '/login?signedOut=1'
    } catch (error) {
      console.error('Error during sign out:', error)
      window.location.href = '/login?signedOut=1'
    }
  }

  // Mobile Hamburger Menu: Filtered to ONLY show items missing from Home and Bottom Nav (Requirement #16)
  const menuItems = [
    // Sales is in the side menu for everyone; the bottom bar has My days instead
    { href: '/dashboard/secondary-sales', label: 'Sales', icon: 'FileSpreadsheet' },
    // Managers have Calendar and Follow-up in the bottom bar, so the Visit Log lives here
    ...((profile.role === 'area_manager' || profile.role === 'division_manager') ? [
      { href: '/dashboard/visits', label: 'Visit Log', icon: 'ClipboardList' }
    ] : []),
    // CEO and Admin have Follow-up in the bottom bar, so Daily Planner lives here
    ...((profile.role === 'ceo' || profile.role === 'admin') ? [
      { href: '/dashboard/planner', label: 'Daily Planner', icon: 'Zap' }
    ] : []),
    { href: '/dashboard/products', label: 'Products', icon: 'Package' },
    ...((profile.role === 'ceo' || (Boolean(allowDivisionManagerReports) && profile.role === 'division_manager')) ? [
      { href: '/dashboard/reports', label: 'Executive Reports', icon: 'BarChart3' }
    ] : []),
    ...((profile.role === 'ceo' || profile.role === 'admin') ? [
      { href: '/dashboard/employees', label: 'Employees Directory', icon: 'Users' },
      { href: '/dashboard/admin', label: 'Admin Configuration', icon: 'Shield' }
    ] : []),
    ...(canSeeOpsMonitor ? [
      { href: '/dashboard/admin/monitor', label: 'Ops Monitor', icon: 'Gauge' }
    ] : [])
  ]

  return (
    <div style={{ 
      display: 'flex', 
      height: '100dvh', 
      overflow: 'hidden',
      background: '#F0F2F8',
      position: 'relative'
    }}>
      <Suspense fallback={null}>
        <GlobalNavigationProgress />
      </Suspense>
      <AnalyticsTracker employeeId={profile.id} userRole={profile.role} profile={profile} />

      {/* Sidebar — Desktop only */}
      <Sidebar
        role={profile.role}
        userName={profile.name}
        onSignOut={handleSignOut}
        allowDivisionManagerReports={allowDivisionManagerReports}
        canSeeOpsMonitor={canSeeOpsMonitor}
      />

      {/* Main Content */}
      <main style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column', 
        minWidth: 0,
        height: '100%',
        position: 'relative',
        overflow: 'hidden'
      }}>

        <OfflineBanner />
        <CriticalBanner announcements={criticalAnnouncements || []} />

        {/* ── Mobile Top Bar ── */}
        <header style={{
          flexShrink: 0,
          zIndex: 40,
          background: 'rgba(240,242,248,0.85)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(0,0,0,0.06)',
          padding: '0 1rem',
          gap: '0.5rem',
          height: 'calc(60px + env(safe-area-inset-top, 0px))',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }} className="lg:hidden mobile-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: '1 1 auto' }}>
            <button 
              onClick={() => setIsMenuOpen(true)}
              style={{
                width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
                background: '#fff',
                border: '1px solid rgba(0,0,0,0.07)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
              }}
            >
              <Menu size={20} color="#0D1117" />
            </button>
            <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', textDecoration: 'none', minWidth: 0 }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '8px', flexShrink: 0,
                background: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                overflow: 'hidden'
              }}>
                <Image src="/logo.png" alt="Logo" width={32} height={32} style={{ objectFit: 'contain' }} />
              </div>
              <div style={{ minWidth: 0, fontSize: '0.75rem', fontWeight: 900, color: '#0D1117', letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{branding.name}</div>
            </Link>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            <button 
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('open-announcements-popup'));
                }
              }}
              style={{
                width: '36px', height: '36px', borderRadius: '10px',
                background: '#fff',
                border: '1px solid rgba(0,0,0,0.07)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
              }}
              title="View Announcements"
            >
              <Bell size={16} color="#6B7280" />
            </button>
            <div style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: 'linear-gradient(135deg, #3B6FFF, #8B5CF6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.8125rem', fontWeight: 800, color: '#fff',
            }}>
              {profile.name.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* ── Mobile Slide-out Menu ── */}
        {isMenuOpen && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 100,
            background: 'rgba(10,15,30,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
          }} onClick={() => setIsMenuOpen(false)}>
            <div style={{
              width: 'min(280px, 86vw)', height: '100%',
              background: 'linear-gradient(180deg, #0A0F1E 0%, #0D1530 100%)',
              padding: '2rem 1.25rem',
              display: 'flex', flexDirection: 'column',
              boxShadow: '20px 0 50px rgba(0,0,0,0.3)',
            }} onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#fff', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Image src="/logo.png" alt="Logo" width={40} height={40} style={{ objectFit: 'contain' }} />
                  </div>
                  <div style={{ color: '#fff', fontWeight: 900, fontSize: '1rem' }}>{branding.name}</div>
                </div>
                <button onClick={() => setIsMenuOpen(false)} style={{ background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '8px', padding: '0.5rem', color: '#fff', cursor: 'pointer' }}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {menuItems.map(item => (
                  <Link 
                    key={item.href} 
                    href={item.href} 
                    onClick={() => setIsMenuOpen(false)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.875rem 1rem', borderRadius: '0.75rem',
                      textDecoration: 'none', color: pathname === item.href ? '#fff' : 'rgba(255,255,255,0.5)',
                      background: pathname === item.href ? 'rgba(59,111,255,0.15)' : 'transparent',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{item.label}</span>
                    <ChevronRight size={16} opacity={0.3} />
                  </Link>
                ))}
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <button 
                  onClick={handleSignOut}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.75rem 1rem', borderRadius: '0.75rem',
                    background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.1)',
                    color: '#FCA5A5', fontWeight: 700, fontSize: '0.875rem',
                    cursor: 'pointer'
                  }}
                >
                  <LogOut size={16} />
                  End Session
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Page Content ── */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          padding: '0.75rem 0.5rem 2.5rem',
          maxWidth: '1280px',
          width: '100%',
          boxSizing: 'border-box',
          margin: '0 auto',
        }} className="scrollable-content">
          {children}
        </div>

        {/* Offline visit queue status + background replay */}
        <OfflineSyncManager />

        {/* Bottom Nav — Mobile (Docked inside flex-column at the bottom) */}
        <BottomNav role={profile.role} />

        {/* Floating QA Test Role Switcher */}
        <RoleSwitcher currentRole={profile.role} currentName={profile.name} />

      </main>



      <style dangerouslySetInnerHTML={{ __html: `
        /* Mobile defaults */
        .hidden { display: none !important; }
        .flex { display: flex !important; }
        
        @media (min-width: 1024px) {
          .lg\\:hidden { display: none !important; }
          .lg\\:flex { display: flex !important; }
          .lg\\:block { display: block !important; }
        }
        
        @media (max-width: 1023px) {
          .hidden-mobile { display: none !important; }
        }
      ` }} />
    </div>
  )
}
