// src/components/secondary-sales/DoctorPharmacySalesTracker.tsx
'use client'

import React, { useState, useMemo } from 'react'
import { Building2, Search, Calendar, TrendingUp } from 'lucide-react'
import { Doctor, Product } from '@/types/database'
import { formatIndianCurrency, formatMonthLabel } from './utils'
import { Pagination } from '@/components/ui/Pagination'
import { formatDoctorName } from '@/lib/doctorName'

export interface SalesLogRow {
  id: string
  doctor_id: string
  rep_id?: string
  pharmacy_name: string
  product_id?: string
  quantity: number
  unit_price: number
  total_value: number
  log_date: string
}

interface Props {
  salesLogs: SalesLogRow[]
  doctors: Doctor[]
  products: Product[]
  teamReps?: { id: string; name: string }[]
  userRole: string
}

export function DoctorPharmacySalesTracker({
  salesLogs,
  doctors,
  products,
  teamReps = [],
  userRole
}: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedMonthFilter, setSelectedMonthFilter] = useState('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Quick lookup maps
  const docMap = useMemo(() => new Map(doctors.map(d => [d.id, d])), [doctors])
  const prodMap = useMemo(() => new Map(products.map(p => [p.id, p])), [products])

  // Extract available months from logs
  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    salesLogs.forEach(l => {
      if (l.log_date) {
        months.add(l.log_date.slice(0, 7))
      }
    })
    return Array.from(months).sort().reverse()
  }, [salesLogs])

  // Filtered sales logs
  const filteredLogs = useMemo(() => {
    return salesLogs.filter(log => {
      if (selectedMonthFilter !== 'ALL' && log.log_date && !log.log_date.startsWith(selectedMonthFilter)) {
        return false
      }
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      const doc = docMap.get(log.doctor_id)
      const docName = (doc?.name || '').toLowerCase()
      const phName = (log.pharmacy_name || '').toLowerCase()
      const prod = prodMap.get(log.product_id || '')
      const prodName = (prod?.name || '').toLowerCase()
      return docName.includes(q) || phName.includes(q) || prodName.includes(q)
    })
  }, [salesLogs, selectedMonthFilter, searchQuery, docMap, prodMap])

  // Aggregated stats for filtered view
  const totalSalesVal = useMemo(() => {
    return filteredLogs.reduce((sum, l) => sum + (Number(l.total_value) || 0), 0)
  }, [filteredLogs])

  const uniqueDocsCount = useMemo(() => {
    return new Set(filteredLogs.map(l => l.doctor_id)).size
  }, [filteredLogs])

  const uniquePharmaciesCount = useMemo(() => {
    return new Set(filteredLogs.map(l => (l.pharmacy_name || '').trim().toUpperCase()).filter(Boolean)).size
  }, [filteredLogs])

  // Top Doctor Trends (Ranked by Sales Value)
  const topDoctorsTrend = useMemo(() => {
    const map = new Map<string, { docId: string; totalVal: number; totalQty: number; pharmacies: Set<string> }>()
    filteredLogs.forEach(l => {
      if (!map.has(l.doctor_id)) {
        map.set(l.doctor_id, { docId: l.doctor_id, totalVal: 0, totalQty: 0, pharmacies: new Set() })
      }
      const item = map.get(l.doctor_id)!
      item.totalVal += Number(l.total_value) || 0
      item.totalQty += Number(l.quantity) || 0
      if (l.pharmacy_name) item.pharmacies.add(l.pharmacy_name.trim())
    })

    return Array.from(map.values())
      .sort((a, b) => b.totalVal - a.totalVal)
      .slice(0, 5)
      .map(item => {
        const doc = docMap.get(item.docId)
        return {
          docId: item.docId,
          name: doc?.name || 'Unknown Doctor',
          isCommitted: !!doc?.converted_date,
          totalVal: item.totalVal,
          totalQty: item.totalQty,
          pharmacyCount: item.pharmacies.size,
          primaryPharmacy: Array.from(item.pharmacies)[0] || 'Direct'
        }
      })
  }, [filteredLogs, docMap])

  // Bounded Pagination (Strict 10 Records Max Invariant)
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredLogs.slice(start, start + pageSize)
  }, [filteredLogs, currentPage, pageSize])

  return (
    <div style={{
      background: '#fff',
      borderRadius: '1rem',
      border: '1.5px solid #E2E8F0',
      padding: '1.25rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
      boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
    }}>
      {/* 1. Header & Summary KPIs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '0.5rem',
            background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff'
          }}>
            <TrendingUp size={16} />
          </div>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
              Doctor & Pharmacy Sales Tracker
            </h3>
            <p style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600, margin: 0 }}>
              Audit prescriptions, chemist dispensing, and doctor revenue trends
            </p>
          </div>
        </div>

        {/* 3 Metric Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{
            background: '#F0FDF4',
            border: '1px solid #BBF7D0',
            borderRadius: '0.5rem',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem'
          }}>
            <span style={{ fontSize: '0.6875rem', color: '#166534', fontWeight: 700 }}>Total Sales:</span>
            <span style={{ fontSize: '0.8125rem', color: '#15803D', fontWeight: 900 }}>
              {formatIndianCurrency(totalSalesVal)}
            </span>
          </div>

          <div style={{
            background: '#EFF6FF',
            border: '1px solid #BFDBFE',
            borderRadius: '0.5rem',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem'
          }}>
            <span style={{ fontSize: '0.6875rem', color: '#1E40AF', fontWeight: 700 }}>Doctors:</span>
            <span style={{ fontSize: '0.8125rem', color: '#1D4ED8', fontWeight: 900 }}>
              {uniqueDocsCount}
            </span>
          </div>

          <div style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '0.5rem',
            padding: '0.35rem 0.65rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem'
          }}>
            <span style={{ fontSize: '0.6875rem', color: '#475569', fontWeight: 700 }}>Pharmacies:</span>
            <span style={{ fontSize: '0.8125rem', color: '#0F172A', fontWeight: 900 }}>
              {uniquePharmaciesCount}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Top Doctor Trends Strip (Quick visual identification of top revenue prescribers) */}
      {topDoctorsTrend.length > 0 && (
        <div style={{
          background: '#F8FAFC',
          borderRadius: '0.75rem',
          padding: '0.75rem',
          border: '1px solid #E2E8F0'
        }}>
          <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#475569', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <TrendingUp size={12} color="#3B82F6" />
            <span>Top Prescribing Doctors by Logged Revenue:</span>
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '0.5rem'
          }}>
            {topDoctorsTrend.map((d, idx) => (
              <div
                key={d.docId}
                style={{
                  background: '#fff',
                  padding: '0.5rem 0.65rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px'
                }}
              >
                <div style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: d.isCommitted ? '#EA580C' : '#0F172A',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  #{idx + 1} {formatDoctorName(d.name)}
                </div>
                <div style={{ fontSize: '0.65rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Building2 size={10} color="#10B981" />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {d.primaryPharmacy}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', fontWeight: 900, color: '#166534', marginTop: '2px' }}>
                  {formatIndianCurrency(d.totalVal)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Search & Month Filter Controls */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.5rem'
      }}>
        {/* Search Input */}
        <div style={{
          position: 'relative',
          flex: '1 1 240px',
          maxWidth: '360px'
        }}>
          <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setCurrentPage(1)
            }}
            placeholder="Search doctor, pharmacy, or product..."
            style={{
              width: '100%',
              padding: '0.4rem 0.6rem 0.4rem 2rem',
              borderRadius: '0.5rem',
              border: '1px solid #CBD5E1',
              fontSize: '0.75rem',
              outline: 'none',
              background: '#fff'
            }}
          />
        </div>

        {/* Month Selector */}
        {availableMonths.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: '#F1F5F9',
            padding: '0.25rem 0.5rem',
            borderRadius: '0.5rem',
            border: '1px solid #CBD5E1'
          }}>
            <Calendar size={13} color="#64748B" />
            <select
              value={selectedMonthFilter}
              onChange={(e) => {
                setSelectedMonthFilter(e.target.value)
                setCurrentPage(1)
              }}
              style={{
                background: 'transparent',
                border: 'none',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#0F172A',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Recorded Months</option>
              {availableMonths.map(m => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 4. Detailed Sales Ledger Table */}
      {filteredLogs.length === 0 ? (
        <div style={{
          padding: '2.5rem 1rem',
          textAlign: 'center',
          color: '#64748B',
          fontSize: '0.8125rem',
          background: '#F8FAFC',
          borderRadius: '0.5rem'
        }}>
          No doctor-pharmacy sales records found matching your filters.
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '0.5rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E8F0', color: '#475569', textAlign: 'left' }}>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800 }}>Doctor</th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800 }}>Pharmacy / Chemist</th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800 }}>Product</th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800, textAlign: 'right' }}>Units</th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800, textAlign: 'right' }}>Sales Value</th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 800, textAlign: 'right' }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {paginatedLogs.map((l) => {
                const doc = docMap.get(l.doctor_id)
                const prod = prodMap.get(l.product_id || '')
                const isCommitted = !!doc?.converted_date

                return (
                  <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    {/* Doctor Name (Orange if committed per SOP invariant) */}
                    <td style={{ padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>
                      <span style={{
                        fontWeight: 700,
                        color: isCommitted ? '#EA580C' : '#0F172A'
                      }}>
                        {doc?.name ? formatDoctorName(doc.name) : 'Doctor'}
                      </span>
                    </td>

                    {/* Pharmacy Name */}
                    <td style={{ padding: '0.55rem 0.75rem', color: '#334155', fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <Building2 size={12} color="#10B981" />
                        <span>{l.pharmacy_name}</span>
                      </div>
                    </td>

                    {/* Product Name */}
                    <td style={{ padding: '0.55rem 0.75rem', color: '#475569', fontWeight: 600 }}>
                      {prod?.name || 'Product'}
                    </td>

                    {/* Units */}
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#334155' }}>
                      {l.quantity}
                    </td>

                    {/* Sales Value */}
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 900, color: '#166534' }}>
                      {formatIndianCurrency(l.total_value)}
                    </td>

                    {/* Date */}
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: '#64748B', fontWeight: 600 }}>
                      {l.log_date}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. Pagination Controls (Strict 10 Records Max Invariant) */}
      {filteredLogs.length > pageSize && (
        <Pagination
          page={currentPage}
          pageSize={pageSize}
          total={filteredLogs.length}
          onPageChange={setCurrentPage}
          label="Records"
        />
      )}
    </div>
  )
}

