'use client'
// src/components/dashboard/CeoFilters.tsx
// Month and division for the CEO Command Center: the page updates as soon as one changes.

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoadingOverlay } from '@/components/ui/LoadingOverlay'

export function CeoFilters({ month, division, months, divisions }: {
  month: string
  division: string | null
  months: { id: string; label: string }[]
  divisions: string[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const go = (next: { month?: string; division?: string }) => {
    const p = new URLSearchParams()
    p.set('month', next.month ?? month)
    const d = next.division !== undefined ? next.division : (division ?? '')
    if (d) p.set('division', d)
    start(() => router.push(`/dashboard?${p.toString()}`))
  }
  const selectStyle: React.CSSProperties = {
    height: 38, borderRadius: '0.5rem', border: '1px solid #E2E8F0', background: '#FFFFFF',
    fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', padding: '0 0.6rem', opacity: pending ? 0.6 : 1,
  }
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }} aria-busy={pending}>
      <select value={month} onChange={e => go({ month: e.target.value })} aria-label="Month" style={selectStyle}>
        {months.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
      <select value={division ?? ''} onChange={e => go({ division: e.target.value })} aria-label="Division" style={selectStyle}>
        <option value="">All divisions</option>
        {divisions.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
      <LoadingOverlay show={pending} />
    </div>
  )
}
