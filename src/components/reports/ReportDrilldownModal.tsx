// src/components/reports/ReportDrilldownModal.tsx
'use client'

import React, { useState } from 'react'
import { ItemizedDoctorInfo } from '@/services/reportsService'
import { Search, X } from 'lucide-react'
import { Pagination } from '@/components/ui/Pagination'
import { useModalBehavior } from '@/components/ui/Modal'
import { formatDoctorName } from '@/lib/doctorName'

export interface DrilldownModalData {
  title: string
  subtitle: string
  repName: string
  headquarters?: string
  territory?: string
  division: string
  areaManager: string
  doctors: ItemizedDoctorInfo[]
}

interface Props {
  drilldownData: DrilldownModalData | null
  onClose: () => void
}

export function ReportDrilldownModal({
  drilldownData,
  onClose,
}: Props) {
  const [drilldownSearch, setDrilldownSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!drilldownData))
  if (!drilldownData) return null

  const filteredDoctors = drilldownData.doctors.filter(d =>
    !drilldownSearch.trim() ||
    d.doctorName.toLowerCase().includes(drilldownSearch.toLowerCase()) ||
    d.specialty?.toLowerCase().includes(drilldownSearch.toLowerCase())
  )

  const totalPages = Math.max(1, Math.ceil(filteredDoctors.length / pageSize))
  const paginatedDoctors = filteredDoctors.slice((currentPage - 1) * pageSize, currentPage * pageSize)


  return (
    <div role="dialog" aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1rem'
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#fff',
          width: '100%',
          maxWidth: '650px',
          maxHeight: '85vh',
          borderRadius: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
          overflow: 'hidden'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F8FAFC'
        }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
              {drilldownData.title}
            </h3>
            <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '0.125rem 0 0 0', fontWeight: 600 }}>
              {drilldownData.subtitle}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#F1F5F9',
              border: 'none',
              borderRadius: '50%',
              width: '30px',
              height: '30px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748B'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Search & Count */}
        <div style={{ padding: '1rem 1.5rem 0.5rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
            <input
              value={drilldownSearch}
              onChange={e => {
                setDrilldownSearch(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Search doctor name or specialty..."
              style={{
                width: '100%',
                height: '2.5rem',
                paddingLeft: '2.25rem',
                paddingRight: '1rem',
                borderRadius: '0.75rem',
                border: '1px solid #E2E8F0',
                outline: 'none',
                fontSize: '0.8125rem',
                fontWeight: 600
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Showing {filteredDoctors.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredDoctors.length)} of {filteredDoctors.length} Doctors
            </div>
            {totalPages > 1 && (
              <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#2563EB' }}>
                Page {currentPage} of {totalPages}
              </div>
            )}
          </div>
        </div>

        {/* Modal Body: List of Doctors (Paginated at 10 items max) */}
        <div style={{ padding: '0.5rem 1.5rem 1rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.625rem', flex: 1 }}>
          {paginatedDoctors.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
              No doctors found matching &quot;{drilldownSearch}&quot;
            </div>
          ) : (
            paginatedDoctors.map((doc, dIdx) => (
            <div
              key={dIdx}
              style={{
                background: '#F8FAFC',
                border: '1px solid #F1F5F9',
                borderRadius: '0.75rem',
                padding: '0.875rem 1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem'
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{
                  fontWeight: 800,
                  fontSize: '0.875rem',
                  color: doc.isCommitted ? (doc.totalSales > 0 ? '#16A34A' : '#EA580C') : '#0F172A',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {formatDoctorName(doc.doctorName)}
                </div>
                <div style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600, marginTop: '0.125rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <span>{doc.specialty || 'General'}</span>
                  <span>•</span>
                  <span>{doc.headquarters || doc.territory || 'General'}</span>
                  {doc.lastVisitDate && (
                    <>
                      <span>•</span>
                      <span>Last visit: {doc.lastVisitDate}</span>
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.375rem', fontSize: '0.6875rem', fontWeight: 700 }}>
                  <span style={{ color: '#475569' }}>Rep Calls: <strong style={{ color: '#0F172A' }}>{doc.repCalls}</strong></span>
                  {doc.managerCalls > 0 && (
                    <span style={{ color: '#6366F1' }}>Manager Joint Calls: <strong>{doc.managerCalls}</strong></span>
                  )}
                  <span style={{ color: '#0F172A' }}>Total Calls: <strong>{doc.totalCalls}</strong></span>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                <div style={{ fontSize: '0.875rem', fontWeight: 900, color: doc.totalSales > 0 ? '#16A34A' : '#EF4444' }}>
                  ₹{doc.totalSales.toLocaleString('en-IN')}
                </div>
                {doc.statusLabel && (
                  <span style={{
                    fontSize: '0.625rem',
                    fontWeight: 800,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    background: doc.totalSales > 0 ? '#DCFCE7' : '#FEE2E2',
                    color: doc.totalSales > 0 ? '#166534' : '#991B1B'
                  }}>
                    {doc.statusLabel}
                  </span>
                )}
              </div>
            </div>
          )))}
        </div>

        {/* Modal Pagination Controls */}
        {totalPages > 1 && (
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            total={filteredDoctors.length}
            onPageChange={setCurrentPage}
            label="Doctors"
            showSummary={false}
          />
        )}

        {/* Modal Footer */}
        <div style={{
          padding: '0.875rem 1.5rem',
          borderTop: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F8FAFC'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#16A34A' }}></span>
              <span>Green = Active Committed</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#EA580C' }}></span>
              <span>Orange = Partially Committed</span>
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={onClose}
              style={{
                padding: '0.5rem 1rem',
                background: '#0F172A',
                color: '#fff',
                borderRadius: '0.5rem',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
