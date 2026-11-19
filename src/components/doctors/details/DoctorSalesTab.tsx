'use client'

import React, { useState } from 'react'
import { formatDate } from '@/lib/utils'
import { Package, Plus, Pencil } from 'lucide-react'
import { EditSalesLogModal, type EditableSale } from '@/components/sales/EditSalesLogModal'
import type { DoctorSaleDetail } from '@/types/database'

interface DoctorSalesTabProps {
  salesLogs: DoctorSaleDetail[]
  salesPage: number
  setSalesPage: React.Dispatch<React.SetStateAction<number>>
  onRecordSalesClick?: () => void
  /** Called after a sale is edited, with the changed fields */
  onSaleUpdated?: (updated: Partial<EditableSale> & { id: string }) => void
}

export function DoctorSalesTab({
  salesLogs,
  salesPage,
  setSalesPage,
  onRecordSalesClick,
  onSaleUpdated
}: DoctorSalesTabProps) {
  const [editingSale, setEditingSale] = useState<EditableSale | null>(null)
  const totalSalesValue = salesLogs.reduce((acc, s) => acc + (Number(s.total_value) || 0), 0)
  const totalUnits = salesLogs.reduce((acc, s) => acc + (Number(s.quantity) || 0), 0)

  const pageSize = 5
  const totalPages = Math.ceil(salesLogs.length / pageSize) || 1
  const currentPage = Math.min(salesPage, totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const pageSales = salesLogs.slice(startIndex, startIndex + pageSize)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* High-Level Sales KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '1.25rem', border: '1px solid #E2E8F0', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Lifetime Sales Revenue</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: totalSalesValue > 0 ? '#059669' : '#0F172A', marginTop: '0.25rem' }}>
            ₹{totalSalesValue.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#94A3B8', marginTop: '0.25rem' }}>
            {salesLogs.length} total orders logged
          </div>
        </div>

        <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '1.25rem', border: '1px solid #E2E8F0', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Units Prescribed</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#3B6FFF', marginTop: '0.25rem' }}>
            {totalUnits} Units
          </div>
          <div style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#94A3B8', marginTop: '0.25rem' }}>
            Average order: {salesLogs.length > 0 ? Math.round(totalUnits / salesLogs.length) : 0} units
          </div>
        </div>
      </div>

      {/* Sales Logs Table / List */}
      {salesLogs.length === 0 ? (
        <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', background: '#fff', borderRadius: '1.25rem', border: '1px dashed #CBD5E1', color: '#94A3B8' }}>
          <Package size={40} style={{ marginBottom: '0.75rem', opacity: 0.2 }} />
          <p style={{ fontWeight: 700, color: '#475569', margin: 0 }}>No sales orders recorded yet.</p>
          <p style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Sales orders logged for this doctor will automatically appear here with product breakdowns.</p>
          {onRecordSalesClick && (
            <button
              type="button"
              onClick={onRecordSalesClick}
              style={{
                marginTop: '1rem',
                padding: '0.55rem 1.15rem',
                borderRadius: '0.625rem',
                background: '#059669',
                color: '#fff',
                border: 'none',
                fontWeight: 800,
                fontSize: '0.8125rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)'
              }}
            >
              <Plus size={15} /> Record First Sale
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <h4 style={{ fontSize: '0.8125rem', fontWeight: 900, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>Order History</h4>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>
                Showing {startIndex + 1}–{Math.min(startIndex + pageSize, salesLogs.length)} of {salesLogs.length}
              </span>
            </div>
            {onRecordSalesClick && (
              <button
                type="button"
                onClick={onRecordSalesClick}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.4rem 0.85rem',
                  borderRadius: '0.5rem',
                  background: '#059669',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
              >
                <Plus size={13} /> Record Sales
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {pageSales.map((sale) => (
              <div
                key={sale.id}
                style={{
                  background: '#fff',
                  padding: '1rem 1.25rem',
                  borderRadius: '1rem',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0F172A' }}>
                      {sale.products?.name || 'Product Order'}
                    </span>
                    {sale.products?.category && (
                      <span style={{ fontSize: '0.625rem', fontWeight: 800, background: '#F1F5F9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                        {sale.products.category}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, marginTop: '0.25rem' }}>
                    Logged on {formatDate(sale.log_date || sale.created_at)} • Rep: <span style={{ color: '#0F172A', fontWeight: 700 }}>{sale.employees?.name || 'Assigned Rep'}</span>
                  </div>
                  {sale.pharmacy_name && (
                    <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 700, marginTop: '0.2rem' }}>
                      Pharmacy: {sale.pharmacy_name}
                    </div>
                  )}
                  {sale.interaction_notes && (
                    <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.25rem', fontStyle: 'italic' }}>
                      &quot;{sale.interaction_notes}&quot;
                    </div>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#059669' }}>
                    ₹{Number(sale.total_value || (sale.quantity * sale.unit_price) || 0).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>
                    {sale.quantity} units @ ₹{Number(sale.unit_price || 0).toLocaleString('en-IN')}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingSale(sale)}
                    aria-label="Edit sale"
                    style={{ marginTop: '0.35rem', marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.6rem', borderRadius: '0.4rem', background: '#FFFFFF', color: '#2563EB', border: '1px solid #BFDBFE', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <Pencil size={12} /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', paddingTop: '0.5rem' }}>
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setSalesPage(prev => Math.max(prev - 1, 1))}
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
                onClick={() => setSalesPage(prev => Math.min(prev + 1, totalPages))}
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
      )}
      {editingSale && (
        <EditSalesLogModal
          sale={editingSale}
          onClose={() => setEditingSale(null)}
          onSaved={(u) => onSaleUpdated?.(u)}
        />
      )}
    </div>
  )
}
