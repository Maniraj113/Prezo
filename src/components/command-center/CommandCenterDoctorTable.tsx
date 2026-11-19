// src/components/command-center/CommandCenterDoctorTable.tsx
'use client'

import React from 'react'
import { MeetingDoctorRecord } from '@/services/commandCenterService'
import { formatDoctorDate, formatIndianNumber } from './utils'
import { DoctorName } from '@/components/doctors/DoctorName'

interface Props {
  doctors: MeetingDoctorRecord[]
  onSortBySales: () => void
  onOpenDatesModal: (info: { doctorName: string; dates: string[] }) => void
  onSelectDoctor?: (doctorId: string) => void
  onLogVisit?: (doc: MeetingDoctorRecord) => void
  showSales?: boolean
}

export function CommandCenterDoctorTable({
  doctors,
  onSortBySales,
  onOpenDatesModal,
  onSelectDoctor,
  showSales = true
}: Props) {
  const colSpanCount = showSales ? 5 : 4

  return (
    <div className="cc-desktop-table" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
        <thead>
          <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.625rem', textTransform: 'uppercase' }}>
            <th style={{ padding: '0.75rem 1rem', minWidth: '180px' }}>Doctor Name</th>
            <th style={{ padding: '0.75rem 0.75rem' }}>Doctor Pool</th>
            <th style={{ padding: '0.75rem 0.75rem', minWidth: '160px' }}>Visits & Call Dates</th>
            {showSales && (
              <th
                style={{ padding: '0.75rem 0.75rem', textAlign: 'right', cursor: 'pointer' }}
                onClick={onSortBySales}
              >
                Sales (₹) ↕
              </th>
            )}
            <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Cadence Status</th>
          </tr>
        </thead>
        <tbody>
          {doctors.length === 0 ? (
            <tr>
              <td colSpan={colSpanCount} style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                No doctors found matching the active filters.
              </td>
            </tr>
          ) : (
            doctors.map((doc, idx) => (
              <tr
                key={doc.doctorId || idx}
                onClick={() => onSelectDoctor?.(doc.doctorId)}
                className="command-center-table-row"
                style={{
                  borderBottom: '1px solid #F1F5F9',
                  background: idx % 2 === 0 ? '#fff' : '#FAFAFA',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease'
                }}
              >
                {/* Doctor Name (Vibrant orange if committed) */}
                <td style={{ padding: '0.75rem 1rem' }}>
                  <DoctorName name={doc.doctorName} classification={doc.classification} committed={doc.isCommitted} dot />
                </td>

                {/* Pool Badge */}
                <td style={{ padding: '0.75rem 0.75rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                    {doc.classification === 'core' ? (
                      <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#DCFCE7', color: '#166534' }}>
                        CORE DOCTOR
                      </span>
                    ) : doc.classification === 'non_prescriber' ? (
                      <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#F1F5F9', color: '#475569' }}>
                        NON-PRESCRIBER
                      </span>
                    ) : (
                      <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.625rem', fontWeight: 800, background: '#FFF7ED', color: '#C2410C', border: '1px solid #FDBA74' }}>
                        ★ FOCUS DOCTOR
                      </span>
                    )}
                  </div>
                </td>

                {/* Visit Dates with Clean +N Overflow Pill */}
                <td style={{ padding: '0.75rem 0.75rem' }}>
                  {doc.allVisitDates && doc.allVisitDates.length > 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                      {doc.allVisitDates.slice(0, 2).map((d, dIdx) => (
                        <span
                          key={dIdx}
                          title={`Visit ${dIdx + 1}: ${formatDoctorDate(d)}`}
                          style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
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
                            border: 'none',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '0.625rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                            boxShadow: '0 1px 2px rgba(59, 111, 255, 0.3)'
                          }}
                          title="View all visit dates"
                        >
                          +{doc.allVisitDates.length - 2}
                        </button>
                      )}
                    </div>
                  ) : (
                    <span style={{ color: '#CBD5E1', fontSize: '0.6875rem' }}>— No visits</span>
                  )}
                </td>

                {/* Sales Column: Rendered only when showSales is true */}
                {showSales && (
                  <td style={{ padding: '0.75rem 0.75rem', textAlign: 'right', fontWeight: 800, color: doc.monthSales > 0 ? '#166534' : '#94A3B8' }}>
                    {doc.monthSales > 0 ? `₹${formatIndianNumber(doc.monthSales)}` : '₹0'}
                  </td>
                )}

                {/* Cadence Status */}
                <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                  {doc.actualVisits >= 2 ? (
                    <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#DCFCE7', color: '#166534', whiteSpace: 'nowrap' }}>
                      {doc.actualVisits > 2 ? `✓ ${doc.actualVisits} Visits Done` : '✓ 2 Visits Done'}
                    </span>
                  ) : doc.actualVisits === 1 ? (
                    <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#FEF3C7', color: '#92400E', whiteSpace: 'nowrap' }}>
                      ⚠ 1 Visit Only
                    </span>
                  ) : (
                    <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.625rem', fontWeight: 800, background: '#FEE2E2', color: '#991B1B', whiteSpace: 'nowrap' }}>
                      ✕ Unvisited (0)
                    </span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
        {doctors.length > 0 && (
          <tfoot>
            <tr style={{ background: '#0F172A', color: '#fff', fontWeight: 800 }}>
              <td colSpan={2} style={{ padding: '0.65rem 1rem', fontSize: '0.75rem', letterSpacing: '0.02em', textTransform: 'uppercase' }}>
                Total ({doctors.length} Doctors)
              </td>
              <td style={{ padding: '0.65rem 0.75rem', fontSize: '0.875rem', color: '#60A5FA', textAlign: 'center' }}>
                {doctors.reduce((sum, d) => sum + d.actualVisits, 0)} Visits
              </td>
              {showSales ? (
                <td colSpan={2} style={{ padding: '0.65rem 1rem', fontSize: '0.9rem', color: '#4ADE80', textAlign: 'right' }}>
                  ₹{doctors.reduce((sum, d) => sum + d.monthSales, 0).toLocaleString('en-IN')}
                </td>
              ) : (
                <td style={{ padding: '0.65rem 1rem', fontSize: '0.75rem', color: '#94A3B8', textAlign: 'center' }}>
                  —
                </td>
              )}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
