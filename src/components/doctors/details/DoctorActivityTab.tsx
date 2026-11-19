'use client'

import React from 'react'
import { Product } from '@/types/database'
import { formatDate } from '@/lib/utils'
import { Clock, Calendar as CalendarIcon, Package } from 'lucide-react'
import type { DoctorVisitDetail } from '@/types/database'

interface DoctorActivityTabProps {
  visits: DoctorVisitDetail[]
  products: Product[]
  activityPage: number
  setActivityPage: React.Dispatch<React.SetStateAction<number>>
  userRole?: string
}

export function DoctorActivityTab({
  visits,
  products,
  activityPage,
  setActivityPage,
  userRole
}: DoctorActivityTabProps) {
  if (visits.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem', background: '#fff', borderRadius: '1rem', border: '1px dashed #CBD5E1' }}>
        <p style={{ color: '#64748B', fontWeight: 600 }}>No visits recorded yet.</p>
      </div>
    )
  }

  const pageSize = 5
  const totalPages = Math.ceil(visits.length / pageSize)
  const currentPage = Math.min(activityPage, totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const pageVisits = visits.slice(startIndex, startIndex + pageSize)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Counter Bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.625rem 1rem',
        background: '#F1F5F9',
        borderRadius: '0.75rem',
        fontSize: '0.75rem',
        fontWeight: 700,
        color: '#475569'
      }}>
        <span>Showing <strong>{startIndex + 1}–{Math.min(startIndex + pageSize, visits.length)}</strong> of <strong>{visits.length}</strong> visits</span>
        <span style={{ color: '#3B6FFF', fontWeight: 800 }}>Page {currentPage} of {totalPages}</span>
      </div>

      {/* Paginated Visit Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
        {pageVisits.map((visit, i) => (
          <div key={visit.id || i} className="timeline-entry-row" style={{ display: 'flex', width: '100%' }}>
            {/* Content Card */}
            <div style={{ flex: 1 }}>
              <div className="timeline-content-card" style={{
                background: '#fff',
                padding: '1.25rem',
                borderRadius: '1.25rem',
                border: '1px solid #E2E8F0',
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>{formatDate(visit.visit_date)}</span>
                    {visit.visit_date && visit.visit_date.includes('T') && !visit.visit_date.endsWith('00:00:00+00:00') && (
                      <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Clock size={12} color="#64748B" />
                        {new Date(visit.visit_date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toLowerCase()}
                      </span>
                    )}
                  </div>
                  <div style={{ 
                    fontSize: '0.6875rem', fontWeight: 700, 
                    color: '#475569', 
                    textTransform: 'uppercase', 
                    background: '#F1F5F9', 
                    border: '1px solid #E2E8F0',
                    padding: '0.3rem 0.65rem', borderRadius: '0.5rem' 
                  }}>
                    Neutral
                  </div>
                </div>

{/* Only show 'Logged by' for managers/executives who view visits from multiple reps */}
                {userRole && userRole !== 'rep' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.8125rem', color: '#475569', fontWeight: 700 }}>
                      Logged by: <span style={{ color: '#0F172A', fontWeight: 800 }}>{visit.employees?.name || 'Field Representative'}</span>
                    </span>
                  </div>
                )}

                {/* Products Discussed */}
                {(() => {
                  let productsPushedArray: string[] = []
                  if (visit.products_pushed) {
                    if (typeof visit.products_pushed === 'string') {
                      try {
                        productsPushedArray = JSON.parse(visit.products_pushed)
                      } catch {
                        productsPushedArray = []
                      }
                    } else if (Array.isArray(visit.products_pushed)) {
                      productsPushedArray = visit.products_pushed
                    }
                  }
                  if (productsPushedArray.length === 0) return null
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.25rem', marginBottom: '0.85rem' }}>
                      <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', alignSelf: 'center', marginRight: '0.25rem' }}>Detailed:</span>
                      {productsPushedArray.map((pid: string) => {
                        const prod = (products || []).find(p => p.id === pid)
                        if (!prod) return null
                        return (
                          <span
                            key={pid}
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#1E293B',
                              background: '#F1F5F9',
                              border: '1px solid #CBD5E1',
                              padding: '0.3rem 0.6rem',
                              borderRadius: '8px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                            }}
                          >
                            <Package size={12} strokeWidth={2.5} color="#3B6FFF" />
                            {prod.name}
                            {!!prod.is_high_selling && (
                              <span style={{ fontSize: '0.55rem', fontWeight: 800, color: '#D97706', background: '#FEF3C7', padding: '0.05rem 0.25rem', borderRadius: '4px', border: '1px solid rgba(217,119,6,0.2)' }}>
                                CORE
                              </span>
                            )}
                          </span>
                        )
                      })}
                    </div>
                  )
                })()}

                {(visit.personal_notes || visit.next_action || visit.promises || visit.follow_up_date) && (
                  <div className="timeline-details-panel" style={{
                    padding: '1.1rem',
                    background: '#F8FAFC',
                    borderRadius: '0.875rem',
                    borderLeft: '4px solid #3B6FFF',
                    borderTop: '1px solid #E2E8F0',
                    borderRight: '1px solid #E2E8F0',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex', flexDirection: 'column', gap: '0.75rem',
                    marginTop: '0.5rem'
                  }}>
                    {(visit.personal_notes || visit.next_action) && (
                      <div style={{ fontSize: '0.875rem', lineHeight: 1.5, color: '#1E293B' }}>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#3B6FFF', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>Discussion Notes:</div>
                        <div style={{ fontWeight: 600 }}>{visit.personal_notes || visit.next_action}</div>
                      </div>
                    )}
                    {visit.promises && (
                      <div style={{ fontSize: '0.875rem', lineHeight: 1.5, color: '#1E293B' }}>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>Doctor Promise:</div>
                        <div style={{ fontWeight: 600, color: '#991B1B' }}>{visit.promises}</div>
                      </div>
                    )}
                    {visit.follow_up_date && (
                      <div style={{
                        display: 'flex',
                        gap: '0.4rem',
                        alignItems: 'center',
                        fontSize: '0.8125rem',
                        fontWeight: 700,
                        color: '#475569',
                        marginTop: '0.25rem',
                        borderTop: '1px dashed #E2E8F0',
                        paddingTop: '0.5rem'
                      }}>
                        <CalendarIcon size={14} color="#3B6FFF" style={{ flexShrink: 0 }} />
                        <span>Next Planned Visit: <span style={{ color: '#0F172A', fontWeight: 900 }}>{formatDate(visit.follow_up_date)}</span></span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', paddingTop: '0.5rem' }}>
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setActivityPage(prev => Math.max(prev - 1, 1))}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.625rem',
              background: currentPage <= 1 ? '#F1F5F9' : '#fff',
              color: currentPage <= 1 ? '#94A3B8' : '#0F172A',
              border: '1px solid #CBD5E1',
              fontWeight: 800,
              fontSize: '0.75rem',
              cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
            }}
          >
            ← Previous
          </button>
          <span style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#475569' }}>
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setActivityPage(prev => Math.min(prev + 1, totalPages))}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.625rem',
              background: currentPage >= totalPages ? '#F1F5F9' : '#fff',
              color: currentPage >= totalPages ? '#94A3B8' : '#0F172A',
              border: '1px solid #CBD5E1',
              fontWeight: 800,
              fontSize: '0.75rem',
              cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
            }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  )
}
