// src/components/command-center/CommandCenterDoctorCards.tsx
// Ultra-clean, single-glance mobile roster showing strictly:
// 1. Doctor Name (vibrant orange if committed)
// 2. Doctor Pool (Focus, Core, Non-Prescriber)
// 3. Visit Dates
// 4. Cadence Status
// On tap -> opens Doctor 360 details modal
'use client'

import React from 'react'
import { MeetingDoctorRecord } from '@/services/commandCenterService'
import { formatDoctorDate } from './utils'
import { DoctorName } from '@/components/doctors/DoctorName'

interface Props {
  doctors: MeetingDoctorRecord[]
  onOpenDatesModal: (info: { doctorName: string; dates: string[] }) => void
  onSelectDoctor?: (doctorId: string) => void
  onLogVisit?: (doc: MeetingDoctorRecord) => void
}

export function CommandCenterDoctorCards({
  doctors,
  onOpenDatesModal,
  onSelectDoctor
}: Props) {
  return (
    <div className="cc-mobile-cards" style={{ display: 'none', flexDirection: 'column', gap: '0.35rem', padding: '0.5rem' }}>
      {doctors.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.75rem' }}>
          No doctors found matching the active filters.
        </div>
      ) : (
        doctors.map((doc, idx) => (
          <div
            key={doc.doctorId || idx}
            onClick={() => onSelectDoctor?.(doc.doctorId)}
            style={{
              background: '#FFFFFF',
              borderRadius: '0.5rem',
              padding: '0.55rem 0.75rem',
              border: '1px solid #E2E8F0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
              transition: 'background-color 0.15s ease'
            }}
          >
            {/* Line 1: Doctor Name & Doctor Pool Badge */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div style={{ minWidth: 0, fontSize: '0.875rem' }}>
                <DoctorName name={doc.doctorName} classification={doc.classification} committed={doc.isCommitted} dot />
              </div>

              {/* Doctor Pool Badge */}
              <div style={{ flexShrink: 0 }}>
                {doc.classification === 'core' ? (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#DCFCE7', color: '#166534' }}>
                    CORE
                  </span>
                ) : doc.classification === 'non_prescriber' ? (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#F1F5F9', color: '#475569' }}>
                    NON-PRESCRIBER
                  </span>
                ) : (
                  <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#FFF7ED', color: '#C2410C', border: '1px solid #FDBA74' }}>
                    ★ FOCUS
                  </span>
                )}
              </div>
            </div>

            {/* Line 2: Visit Dates & Cadence Status */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', minWidth: 0 }}>
              {/* Visit Dates */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden', minWidth: 0, flex: 1 }}>
                <span style={{ color: '#64748B', fontWeight: 600, fontSize: '0.625rem', flexShrink: 0 }}>Visits:</span>
                {doc.allVisitDates && doc.allVisitDates.length > 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px', overflow: 'hidden', minWidth: 0 }}>
                    {doc.allVisitDates.slice(0, 2).map((d, dIdx) => (
                      <span
                        key={dIdx}
                        style={{
                          padding: '1px 5px',
                          borderRadius: '3px',
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          background: '#F0FDF4',
                          color: '#166534',
                          border: '1px solid #BBF7D0',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {formatDoctorDate(d)}
                      </span>
                    ))}
                    {doc.allVisitDates.length > 2 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenDatesModal({ doctorName: doc.doctorName, dates: doc.allVisitDates })
                        }}
                        style={{
                          background: '#3B6FFF',
                          color: '#FFFFFF',
                          padding: '1px 5px',
                          borderRadius: '3px',
                          fontSize: '0.625rem',
                          fontWeight: 800,
                          border: 'none',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        +{doc.allVisitDates.length - 2}
                      </button>
                    )}
                  </div>
                ) : (
                  <span style={{ color: '#94A3B8', fontSize: '0.625rem', fontStyle: 'italic' }}>Not Visited</span>
                )}
              </div>

              {/* Status Pill */}
              <div style={{ flexShrink: 0 }}>
                {doc.actualVisits >= 2 ? (
                  <span style={{ padding: '2px 7px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#DCFCE7', color: '#166534', whiteSpace: 'nowrap' }}>
                    ✓ Visited ({doc.actualVisits})
                  </span>
                ) : doc.actualVisits === 1 ? (
                  <span style={{ padding: '2px 7px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#FEF3C7', color: '#92400E', whiteSpace: 'nowrap' }}>
                    ⚠ 1 Visit Only
                  </span>
                ) : (
                  <span style={{ padding: '2px 7px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#FEE2E2', color: '#991B1B', whiteSpace: 'nowrap' }}>
                    ✕ Unvisited
                  </span>
                )}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
