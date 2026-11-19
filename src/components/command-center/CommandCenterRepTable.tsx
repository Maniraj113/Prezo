// src/components/command-center/CommandCenterRepTable.tsx
// Team visit counts per rep for the selected month (desktop).
// Each rep: doctors, visited twice (2+), once, not met — for all doctors and for Focus doctors —
// and doctors newly committed in the period (from the go-live date).
// Click a rep to open their doctors with visit dates.
'use client'

import React from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { RepPerformanceSummary } from '@/services/commandCenterService'

interface Props {
  reps: RepPerformanceSummary[]
  selectedMonth: string
  onSelectRep: (repId: string) => void
  onSortBySales?: () => void
  /** Area manager whose headquarters wise visits are open, and what to show under that row */
  expandedId?: string | null
  renderExpanded?: (repId: string) => React.ReactNode
}

const TH: React.CSSProperties = { padding: '0.625rem 0.5rem', textAlign: 'center', fontWeight: 800 }
const num = (n: number, tone: 'good' | 'mid' | 'bad' | 'plain'): React.CSSProperties => ({
  padding: '0.625rem 0.5rem', textAlign: 'center', fontWeight: 800, fontSize: '0.8125rem',
  color: n === 0 ? '#CBD5E1' : tone === 'good' ? '#15803D' : tone === 'mid' ? '#B45309' : tone === 'bad' ? '#DC2626' : '#0F172A',
})

export function CommandCenterRepTable({ reps, onSelectRep, expandedId, renderExpanded }: Props) {
  return (
    <div className="cc-desktop-table" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
        <thead>
          <tr style={{ background: '#F8FAFC', color: '#64748B', fontSize: '0.625rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            <th rowSpan={2} style={{ ...TH, textAlign: 'left', padding: '0.625rem 1rem', verticalAlign: 'bottom' }}>Representative</th>
            <th colSpan={4} style={{ ...TH, borderLeft: '1px solid #E2E8F0', color: '#0F172A' }}>All doctors</th>
            <th colSpan={4} style={{ ...TH, borderLeft: '1px solid #E2E8F0', color: '#1D4ED8' }}>Focus doctors</th>
            <th colSpan={4} style={{ ...TH, borderLeft: '1px solid #E2E8F0', color: '#7C3AED' }}>Core doctors</th>
            <th colSpan={4} style={{ ...TH, borderLeft: '1px solid #E2E8F0', color: '#64748B' }}>Non-prescribers</th>
            <th colSpan={2} style={{ ...TH, borderLeft: '1px solid #E2E8F0', color: '#EA580C' }}>Newly committed</th>
            <th rowSpan={2} style={{ width: 32 }} />
          </tr>
          <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.625rem', textTransform: 'uppercase' }}>
            <th style={{ ...TH, borderLeft: '1px solid #E2E8F0' }}>Total</th>
            <th style={TH}>Twice</th>
            <th style={TH}>Once</th>
            <th style={TH}>Not met</th>
            <th style={{ ...TH, borderLeft: '1px solid #E2E8F0' }}>Total</th>
            <th style={TH}>Twice</th>
            <th style={TH}>Once</th>
            <th style={TH}>Not met</th>
            <th style={{ ...TH, borderLeft: '1px solid #E2E8F0' }}>Total</th>
            <th style={TH}>Twice</th>
            <th style={TH}>Once</th>
            <th style={TH}>Not met</th>
            <th style={{ ...TH, borderLeft: '1px solid #E2E8F0' }}>Total</th>
            <th style={TH}>Twice</th>
            <th style={TH}>Once</th>
            <th style={TH}>Not met</th>
            <th style={{ ...TH, borderLeft: '1px solid #E2E8F0' }}>All</th>
            <th style={TH}>Focus</th>
          </tr>
        </thead>
        <tbody>
          {reps.length === 0 ? (
            <tr>
              <td colSpan={20} style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                No representatives found matching the active filters.
              </td>
            </tr>
          ) : (
            reps.map((rep, idx) => (
              <React.Fragment key={rep.repId || idx}>
              <tr
                onClick={() => onSelectRep(rep.repId)}
                className="command-center-table-row"
                style={{ cursor: 'pointer', borderBottom: '1px solid #F1F5F9', background: '#fff' }}
                title={rep.role === 'area_manager' ? `${rep.repName}: visits headquarters wise` : `Open ${rep.repName}'s doctors and visit dates`}
              >
                <td style={{ padding: '0.625rem 1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <span style={{ fontWeight: 800, color: rep.repName === 'VACANT' ? '#B91C1C' : '#2563EB', fontSize: '0.8125rem' }}>{rep.repName}</span>
                    {rep.role === 'area_manager' && (
                      <span style={{ padding: '1px 5px', borderRadius: 3, fontSize: '0.5625rem', fontWeight: 800, background: '#EEF2FF', color: '#4F46E5' }}>AM</span>
                    )}
                  </div>
                  {rep.headquarter && rep.headquarter !== 'Unassigned' && (
                    <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B' }}>{rep.headquarter}</div>
                  )}
                </td>
                <td style={{ ...num(rep.totalDoctors, 'plain'), borderLeft: '1px solid #F1F5F9' }}>{rep.totalDoctors}</td>
                <td style={num(rep.doctorsTwice, 'good')}>{rep.doctorsTwice}</td>
                <td style={num(rep.doctorsOnce, 'mid')}>{rep.doctorsOnce}</td>
                <td style={num(rep.doctorsNever, 'bad')}>{rep.doctorsNever}</td>
                <td style={{ ...num(rep.focusOnlyCount, 'plain'), borderLeft: '1px solid #F1F5F9' }}>{rep.focusOnlyCount}</td>
                <td style={num(rep.focusTwice, 'good')}>{rep.focusTwice}</td>
                <td style={num(rep.focusOnce, 'mid')}>{rep.focusOnce}</td>
                <td style={num(rep.focusNever, 'bad')}>{rep.focusNever}</td>
                <td style={{ ...num(rep.coreOnlyCount, 'plain'), borderLeft: '1px solid #F1F5F9' }}>{rep.coreOnlyCount}</td>
                <td style={num(rep.coreTwice, 'good')}>{rep.coreTwice}</td>
                <td style={num(rep.coreOnce, 'mid')}>{rep.coreOnce}</td>
                <td style={num(rep.coreNever, 'bad')}>{rep.coreNever}</td>
                <td style={{ ...num(rep.nonPrescriberCount, 'plain'), borderLeft: '1px solid #F1F5F9' }}>{rep.nonPrescriberCount}</td>
                <td style={num(rep.npTwice, 'good')}>{rep.npTwice}</td>
                <td style={num(rep.npOnce, 'mid')}>{rep.npOnce}</td>
                <td style={num(rep.npNever, 'bad')}>{rep.npNever}</td>
                <td style={{ ...num(rep.newlyCommitted, 'plain'), borderLeft: '1px solid #F1F5F9', color: rep.newlyCommitted ? '#EA580C' : '#CBD5E1' }}>{rep.newlyCommitted}</td>
                <td style={{ ...num(rep.focusNewlyCommitted, 'plain'), color: rep.focusNewlyCommitted ? '#EA580C' : '#CBD5E1' }}>{rep.focusNewlyCommitted}</td>
                <td style={{ paddingRight: '0.75rem', color: '#94A3B8' }}>{rep.role === 'area_manager' ? <ChevronDown size={16} style={{ transform: expandedId === rep.repId ? 'rotate(180deg)' : 'none' }} /> : <ChevronRight size={16} />}</td>
              </tr>
              {rep.role === 'area_manager' && expandedId === rep.repId && renderExpanded && (
                <tr><td colSpan={20} style={{ padding: 0, borderBottom: '1px solid #E2E8F0' }}>{renderExpanded(rep.repId)}</td></tr>
              )}
              </React.Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
