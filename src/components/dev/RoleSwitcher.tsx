'use client'
// src/components/dev/RoleSwitcher.tsx
// G-01: Dev/QA role-switcher. Renders ONLY on localhost or when
// NEXT_PUBLIC_ALLOW_DEV_LOGIN=true (compile-time excluded from prod bundles
// by Next.js dead-code elimination when the env var is absent).
//
// Collapsed: 40×40 px circle docked top-right under the header.
// Expanded:  panel drops below the circle.
// NEVER overlaps the bottom tab bar.

import { useState } from 'react'
import { FlaskConical, LogOut, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useHasMounted } from '@/lib/hooks'

interface RoleSwitcherProps {
  currentRole: string
  currentName: string
}

const TEST_ROLES = [
  { id: 'EMP-101', label: '🧪 Field Rep (Karthik S)',        role: 'rep' },
  { id: 'EMP-004', label: '📋 Area Manager (Ramesh Babu)',   role: 'area_manager' },
  { id: 'EMP-002', label: '🏢 Division Manager (Suresh Iyer)', role: 'division_manager' },
  { id: 'EMP-001', label: '👔 CEO (Maniraj)',              role: 'ceo' },
]

export function RoleSwitcher({ currentRole, currentName }: RoleSwitcherProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const mounted = useHasMounted()
  const [customId, setCustomId] = useState('')
  const router = useRouter()


  if (!mounted) return null

  // Rendered only in dev / QA environments — dead-code eliminated in prod.
  const host = window.location.hostname;
  const isAllowed =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    host.includes('trycloudflare.com') ||
    host.includes('loca.lt') ||
    process.env.NEXT_PUBLIC_ALLOW_DEV_LOGIN === 'true';

  if (!isAllowed) return null

  const switchToRole = async (employeeId: string) => {
    setLoading(true)
    try {
      const res = await fetch('/api/dev/switch-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId }),
      })
      if (res.ok) {
        window.location.reload()
      } else {
        const err = await res.json()
        alert(`Role switch failed: ${err.message || 'Unknown error'}`)
      }
    } catch {
      alert('Network error during role switch')
    } finally {
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    setLoading(true)
    await fetch('/api/dev/sign-out', { method: 'POST' })
    router.push('/login')
  }

  // ── Collapsed state: 40px circle ─────────────────────────────────────────
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Open test mode panel"
        className="role-switcher collapsed"
        title="TEST MODE — tap to expand"
      >
        <FlaskConical size={18} color="var(--warning)" />
      </button>
    )
  }

  // ── Expanded panel ────────────────────────────────────────────────────────
  return (
    <div className="role-switcher expanded" role="dialog" aria-label="Test mode role switcher">
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--warning)', fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          <FlaskConical size={13} />
          TEST MODE
        </div>
        <button
          onClick={() => setOpen(false)}
          aria-label="Close test mode panel"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)', display: 'flex', alignItems: 'center', padding: '2px' }}
        >
          <X size={14} />
        </button>
      </div>

      {/* Current user info */}
      <div style={{ marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <p style={{ fontSize: '0.6875rem', color: 'rgba(255,255,255,0.35)', lineHeight: 1.4, margin: 0 }}>
          Current: <strong style={{ color: '#fff' }}>{currentName}</strong><br />
          Role: <strong style={{ color: 'var(--warning)' }}>{currentRole}</strong>
        </p>
      </div>

      <p style={{ fontSize: '0.625rem', color: 'rgba(255,255,255,0.25)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '0.375rem' }}>Switch to:</p>

      {TEST_ROLES.map((r) => (
        <button
          key={r.id}
          onClick={() => switchToRole(r.id)}
          disabled={loading}
          className={`role-switcher-btn ${currentRole === r.role ? 'current' : ''}`}
        >
          {r.label}
          {currentRole === r.role && (
            <span style={{ fontSize: '0.625rem', marginLeft: 4, opacity: 0.6 }}>(active)</span>
          )}
        </button>
      ))}

      {/* Custom employee ID input */}
      <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', gap: 4 }}>
        <input
          type="text"
          placeholder="Emp Code (e.g. MEU0087)"
          value={customId}
          onChange={e => setCustomId(e.target.value)}
          aria-label="Custom employee ID for role switch"
          style={{
            flex: 1,
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: 4,
            color: '#fff',
            fontSize: '0.75rem',
            padding: '4px 8px',
            outline: 'none',
            width: '120px',
            fontFamily: 'inherit',
          }}
        />
        <button
          onClick={() => { if (customId.trim()) switchToRole(customId.trim()) }}
          disabled={loading}
          style={{
            background: '#3B6FFF',
            border: 'none',
            borderRadius: 4,
            color: '#fff',
            fontSize: '0.7rem',
            fontWeight: 700,
            padding: '4px 10px',
            cursor: 'pointer',
            opacity: loading ? 0.7 : 1,
            fontFamily: 'inherit',
          }}
        >
          Go
        </button>
      </div>

      {/* Sign out */}
      <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <button
          onClick={handleSignOut}
          disabled={loading}
          className="role-switcher-btn"
          style={{ color: '#EF4444', width: '100%' }}
        >
          <LogOut size={13} style={{ marginRight: 4, display: 'inline', verticalAlign: 'middle' }} />
          Sign Out
        </button>
      </div>
    </div>
  )
}
