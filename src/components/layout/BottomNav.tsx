'use client'
// src/components/layout/BottomNav.tsx — Mobile Navigation with 5 Tabs and Center "Doctors" Tab

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { getRoleNavItems } from '@/lib/config/nav'

export function BottomNav({ role }: { role?: string } = {}) {
  const pathname = usePathname()
  const items = getRoleNavItems(role)

  return (
    <nav suppressHydrationWarning style={{
      flexShrink: 0,
      width: '100%',
      background: 'rgba(255, 255, 255, 0.98)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderTop: '1px solid rgba(0, 0, 0, 0.08)',
      boxShadow: '0 -2px 10px rgba(0, 0, 0, 0.03)',
      paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      zIndex: 40,
    }} className="lg:hidden mobile-bottom-nav">
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        height: 'max(3.4rem, 52px)',
        padding: '0 0.25rem',
      }}>
        {items.map((item) => {
          const Icon = item.icon
          const href = item.href || '/dashboard'
          const isActive = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))

          if (item.isCenterAction) {
            return (
              <Link
                key={item.key}
                href={href}
                aria-label={item.label}
                className="active-press"
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.1rem',
                  minWidth: 0,
                  height: '100%',
                  textDecoration: 'none',
                  padding: 0
                }}
              >
                <div style={{
                  width: '42px',
                  height: '30px',
                  borderRadius: '1rem',
                  background: isActive ? 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)' : 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: isActive ? '0 2px 8px rgba(37, 99, 235, 0.35)' : 'none',
                  color: isActive ? '#FFFFFF' : '#64748B',
                  transition: 'all 0.15s ease'
                }}>
                  <Icon size={19} strokeWidth={isActive ? 2.5 : 2} color={isActive ? '#FFFFFF' : '#64748B'} />
                </div>
                <span style={{
                  fontSize: '0.625rem',
                  fontWeight: isActive ? 800 : 600,
                  letterSpacing: '0.01em',
                  textTransform: 'uppercase',
                  color: isActive ? '#2563EB' : '#64748B',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                  display: 'block'
                }}>
                  {item.label}
                </span>
              </Link>
            )
          }

          return (
            <Link
              key={item.key}
              href={href}
              className="active-press"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.1rem',
                minWidth: 0,
                height: '100%',
                textDecoration: 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{
                width: '36px', height: '30px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: '12px',
                background: isActive ? 'rgba(59, 111, 255, 0.08)' : 'transparent',
                transition: 'all 0.2s ease',
              }}>
                <Icon size={18} color={isActive ? '#3B6FFF' : '#6B7280'} />
              </div>
              <span style={{
                fontSize: '0.625rem',
                fontWeight: 800,
                letterSpacing: '0.01em',
                textTransform: 'uppercase',
                color: isActive ? '#3B6FFF' : '#6B7280',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
                display: 'block'
              }}>
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
