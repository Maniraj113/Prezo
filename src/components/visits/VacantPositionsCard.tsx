'use client'
// src/components/visits/VacantPositionsCard.tsx
// Home card for managers and the CEO: reps who left but still hold active doctors.
// Each row shows the headquarters and how many doctors need cover; tap it to list the doctors
// (loaded on click, 10 per page). The manager covers these doctors by visiting them.

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { ClassPill, DoctorName } from '@/components/doctors/DoctorName'
import { loadVacantDoctorsAction, type VacantDoctor } from '@/app/dashboard/homeActions'
import type { VacantPosition } from '@/services/visitCadenceService'

const CARD: React.CSSProperties = {
  background: '#FFFFFF', borderRadius: '0.875rem', padding: '0.875rem 1.125rem', border: '1.5px solid #FECACA',
  boxShadow: '0 2px 6px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%', minWidth: 0,
}

function VacantDoctors({ rows }: { rows: VacantDoctor[] }) {
  const pager = usePagination(rows, 10)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
      {pager.pageItems.map(d => (
        <Link
          key={d.id}
          href={`/dashboard/doctors/${d.id}`}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.5rem', borderRadius: 8, background: '#F8FAFC', textDecoration: 'none', minWidth: 0 }}
        >
          <span style={{ flex: 1, minWidth: 0, display: 'flex', fontSize: '0.8125rem' }}>
            <DoctorName name={d.name} classification={d.classification} committed={d.committed} />
          </span>
          <ClassPill classification={d.classification} short />
          <span style={{ flexShrink: 0, fontSize: '0.6875rem', fontWeight: 800, color: d.visitedThisMonth ? '#15803D' : '#DC2626' }}>{d.visitedThisMonth ? 'Visited' : 'Not visited'}</span>
        </Link>
      ))}
      {pager.total > pager.pageSize && (
        <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="Doctors" />
      )}
      <div style={{ fontSize: '0.625rem', color: '#94A3B8' }}><span style={{ color: '#EA580C', fontWeight: 700 }}>Orange names</span> are committed doctors</div>
    </div>
  )
}

export function VacantPositionsCard({ positions, month }: { positions: VacantPosition[]; month: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const [state, setState] = useState<Record<string, { rows?: VacantDoctor[]; error?: string }>>({})
  const [pending, start] = useTransition()
  if (positions.length === 0) return null
  const totalDoctors = positions.reduce((s, p) => s + p.doctors, 0)

  const toggle = (id: string) => {
    if (open === id) { setOpen(null); return }
    setOpen(id)
    if (state[id]?.rows) return
    start(async () => {
      const res = await loadVacantDoctorsAction(id, month)
      setState(s => ({ ...s, [id]: res.success ? { rows: res.doctors } : { error: res.error } }))
    })
  }

  return (
    <section aria-label="Vacant headquarters" style={CARD}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: '#B91C1C', letterSpacing: '0.04em' }}>
          Vacant headquarters · {positions.length}
        </span>
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>{totalDoctors.toLocaleString('en-IN')} doctors need cover</span>
      </div>
      {positions.map(p => (
        <div key={p.employeeId} style={{ borderTop: '1px solid #F1F5F9', paddingTop: '0.5rem' }}>
          <button
            type="button"
            onClick={() => toggle(p.employeeId)}
            aria-expanded={open === p.employeeId}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', minWidth: 0 }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 900, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {p.headquarters || 'No headquarters'} <span style={{ color: '#B91C1C', fontSize: '0.6875rem', fontWeight: 800 }}>VACANT</span>
              </span>
              <span style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 600, color: '#64748B' }}>
                {p.division} · Focus {p.focus} · Core {p.core} · Non-presc {p.nonPrescriber} · visited {p.visited} of {p.doctors}
              </span>
            </span>
            <span style={{ fontSize: '1.125rem', fontWeight: 900, color: '#B91C1C', flexShrink: 0 }}>{p.doctors}</span>
            <ChevronDown size={16} color="#64748B" style={{ flexShrink: 0, transform: open === p.employeeId ? 'rotate(180deg)' : 'none' }} />
          </button>
          {open === p.employeeId && (
            state[p.employeeId]?.rows ? <VacantDoctors rows={state[p.employeeId].rows!} />
              : state[p.employeeId]?.error ? <div style={{ fontSize: '0.75rem', color: '#DC2626', marginTop: 6 }}>{state[p.employeeId].error}</div>
                : <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 6 }}>{pending ? 'Loading…' : ''}</div>
          )}
        </div>
      ))}
    </section>
  )
}
