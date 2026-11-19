// src/components/command-center/CommandCenterRepCards.tsx
// Team visit counts per rep for the selected month (mobile). Same numbers as the desktop table.
'use client'

import React from 'react'
import { ChevronRight } from 'lucide-react'
import { RepPerformanceSummary } from '@/services/commandCenterService'

interface Props {
  reps: RepPerformanceSummary[]
  selectedMonth: string
  onSelectRep: (repId: string) => void
  /** Area manager whose headquarters wise visits are open, and what to show under that card */
  expandedId?: string | null
  renderExpanded?: (repId: string) => React.ReactNode
}

function Row({ label, total, twice, once, never, color }: { label: string; total: number; twice: number; once: number; never: number; color: string }) {
  const cell = (n: number, c: string, l: string) => (
    <div style={{ textAlign: 'center', minWidth: 0 }}>
      <div style={{ fontSize: '0.9375rem', fontWeight: 900, color: n === 0 ? '#CBD5E1' : c, lineHeight: 1.1 }}>{n}</div>
      <div style={{ fontSize: '0.625rem', fontWeight: 700, color: '#64748B' }}>{l}</div>
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '5.5rem repeat(3, minmax(0,1fr))', alignItems: 'center', gap: '0.25rem' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color, textTransform: 'uppercase' }}>{label}</div>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>{total} doctors</div>
      </div>
      {cell(twice, '#15803D', 'Twice')}
      {cell(once, '#B45309', 'Once')}
      {cell(never, '#DC2626', 'Not met')}
    </div>
  )
}

export function CommandCenterRepCards({ reps, onSelectRep, expandedId, renderExpanded }: Props) {
  return (
    <div className="cc-mobile-cards" style={{ display: 'none', flexDirection: 'column', gap: '0.625rem', padding: '0.75rem' }}>
      {reps.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.75rem' }}>
          No representatives found matching the active filters.
        </div>
      ) : (
        reps.map((rep, idx) => (
          <React.Fragment key={rep.repId || idx}>
          <button
            type="button"
            onClick={() => onSelectRep(rep.repId)}
            style={{
              background: '#fff', border: '1.5px solid #E2E8F0', borderRadius: '0.875rem', padding: '0.75rem 0.875rem',
              display: 'flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left', cursor: 'pointer', width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', width: '100%' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0 }}>
                <span style={{ fontWeight: 800, fontSize: '0.875rem', color: rep.repName === 'VACANT' ? '#B91C1C' : '#2563EB', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {rep.repName}{rep.headquarter && rep.headquarter !== 'Unassigned' ? <span style={{ color: '#64748B', fontWeight: 700, fontSize: '0.75rem' }}> · {rep.headquarter}</span> : null}
                </span>
                {rep.role === 'area_manager' && (
                  <span style={{ padding: '1px 5px', borderRadius: 3, fontSize: '0.5625rem', fontWeight: 800, background: '#EEF2FF', color: '#4F46E5', flexShrink: 0 }}>AM</span>
                )}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', flexShrink: 0 }}>
                {rep.role === 'area_manager' ? 'Headquarters' : 'Visit dates'} <ChevronRight size={14} style={{ transform: rep.role === 'area_manager' && expandedId === rep.repId ? 'rotate(90deg)' : 'none' }} />
              </span>
            </div>
            <Row label="All" total={rep.totalDoctors} twice={rep.doctorsTwice} once={rep.doctorsOnce} never={rep.doctorsNever} color="#0F172A" />
            <Row label="Focus" total={rep.focusOnlyCount} twice={rep.focusTwice} once={rep.focusOnce} never={rep.focusNever} color="#1D4ED8" />
            <Row label="Core" total={rep.coreOnlyCount} twice={rep.coreTwice} once={rep.coreOnce} never={rep.coreNever} color="#7C3AED" />
            <Row label="Non-presc" total={rep.nonPrescriberCount} twice={rep.npTwice} once={rep.npOnce} never={rep.npNever} color="#64748B" />
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#9A3412', background: '#FFF7ED', borderRadius: '0.5rem', padding: '0.35rem 0.6rem', width: '100%' }}>
              Newly committed: <strong style={{ color: '#EA580C' }}>{rep.newlyCommitted}</strong> · Focus <strong style={{ color: '#EA580C' }}>{rep.focusNewlyCommitted}</strong>
            </div>
          </button>
          {rep.role === 'area_manager' && expandedId === rep.repId && renderExpanded && (
            <div style={{ border: '1.5px solid #E2E8F0', borderRadius: '0.875rem', overflow: 'hidden', background: '#fff' }}>{renderExpanded(rep.repId)}</div>
          )}
          </React.Fragment>
        ))
      )}
    </div>
  )
}
