// src/components/secondary-sales/SecondarySalesDownloadModal.tsx
'use client'

import React, { useState } from 'react'
import { X, Download, CheckCircle2, Sparkles } from 'lucide-react'
import { Stockist, SecondarySale, Product } from '@/types/database'
import { formatMonthLabel } from './utils'
import { getTenantDivisions, getDefaultDivision } from '@/lib/config/tenant'
import { useModalBehavior } from '@/components/ui/Modal'

interface Props {
  isOpen: boolean
  onClose: () => void
  selectedMonth: string
  availableMonths: string[]
  stockists: Stockist[]
  salesEntries: SecondarySale[]
  products: Product[]
}

export function SecondarySalesDownloadModal({
  isOpen,
  onClose,
  selectedMonth,
  availableMonths,
  stockists,
  salesEntries,
  products
}: Props) {
  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, isOpen)
  const [downloadDivision, setDownloadDivision] = useState<string>(() => getDefaultDivision())
  const [month, setMonth] = useState<string>(() => {
    return (selectedMonth && selectedMonth !== 'all') ? selectedMonth : '2026-08'
  })
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloaded, setDownloaded] = useState(false)

  if (!isOpen) return null

  const handleDownload = async () => {
    setIsDownloading(true)
    try {
      // Fetch authoritative complete dataset directly from server for exact month & division
      const { getSecondarySalesExportDataAction } = await import('@/app/dashboard/secondary-sales/actions')
      const res = await getSecondarySalesExportDataAction(downloadDivision, month)

      const targetSales = (res.success && res.salesEntries && res.salesEntries.length > 0) ? res.salesEntries : salesEntries
      const targetStockists = (res.success && res.stockists && res.stockists.length > 0) ? res.stockists : stockists
      const targetProducts = (res.success && res.products && res.products.length > 0) ? res.products : products

      // Loaded on demand: keeps SheetJS out of the secondary-sales bundle
      const { downloadSecondarySalesExcel } = await import('@/utils/secondarySalesExcelExporter')
      downloadSecondarySalesExcel(
        downloadDivision,
        month,
        targetStockists,
        targetSales,
        targetProducts
      )
      setDownloaded(true)
      setTimeout(() => {
        setDownloaded(false)
      }, 3000)
    } catch (err) {
      console.error('Error downloading Excel:', err)
    } finally {
      setIsDownloading(false)
    }
  }

  const isAlpha = downloadDivision === 'Alpha'
  const hqCount = isAlpha ? 12 : 10
  const summarySheetName = isAlpha ? 'TN-ALPHA' : 'TAMILNADU'
  const prodCount = isAlpha ? 34 : 21

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '1rem'
    }}>
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '1rem',
        maxWidth: '480px',
        width: '100%',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
          color: '#fff'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '0.5rem',
              background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Download size={18} color="#fff" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 800, margin: 0 }}>
                Download Exact-Format Excel
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#94A3B8', margin: 0, fontWeight: 500 }}>
                Multi-sheet workbook matching client&apos;s original SEC format
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: '0.25rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Division Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.5rem' }}>
              Choose Division Workbook
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${getTenantDivisions().length}, 1fr)`, gap: '0.75rem' }}>
              {getTenantDivisions().map(div => {
                const isSelected = downloadDivision.toLowerCase() === div.toLowerCase()
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => setDownloadDivision(div)}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '0.5rem',
                      border: isSelected ? '2px solid #2563EB' : '1px solid #CBD5E1',
                      background: isSelected ? '#EFF6FF' : '#fff',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.875rem', color: '#0F172A' }}>{div} Division</div>
                    <div style={{ fontSize: '0.6875rem', color: '#64748B', marginTop: '2px' }}>
                      Workbook & HQ sheets
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Month Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.375rem' }}>
              Select Month
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 700,
                outline: 'none',
                background: '#fff'
              }}
            >
              {availableMonths.filter(m => m !== 'all').map(m => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>

          {/* Format Highlights Box */}
          <div style={{
            padding: '0.875rem 1rem',
            borderRadius: '0.5rem',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            fontSize: '0.75rem',
            color: '#475569',
            lineHeight: 1.5
          }}>
            <div style={{ fontWeight: 800, color: '#0F172A', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
              <Sparkles size={14} color="#2563EB" />
              Exact Client Workbook Architecture:
            </div>
            • <strong>{hqCount} Regional Headquarters sheets</strong> with stockist columns, SEC/FO pairs &amp; sum formulas
            <br />
            • <strong>{summarySheetName} Summary sheet</strong> with dynamic formula links and Core/Non-Core subtotal formulas in lakhs
            <br />
            • Pre-loaded with all <strong>{prodCount} products</strong> &amp; rep-entered stockist sales
          </div>

          {/* Downloaded Confirmation */}
          {downloaded && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#16A34A',
              fontSize: '0.8125rem',
              fontWeight: 700
            }}>
              <CheckCircle2 size={16} />
              <span>Workbook file generated and downloaded!</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '1rem 1.5rem',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '0.75rem',
          background: '#F8FAFC'
        }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.5rem',
              background: '#fff',
              border: '1px solid #CBD5E1',
              color: '#475569',
              fontSize: '0.8125rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 1.25rem',
              borderRadius: '0.5rem',
              background: '#10B981',
              border: 'none',
              color: '#fff',
              fontSize: '0.8125rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(16,185,129,0.3)'
            }}
          >
            <Download size={16} />
            <span>Download {downloadDivision.toUpperCase()}-SEC-{month}.xlsx</span>
          </button>
        </div>
      </div>
    </div>
  )
}
