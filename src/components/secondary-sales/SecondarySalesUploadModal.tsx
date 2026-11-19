// src/components/secondary-sales/SecondarySalesUploadModal.tsx
'use client'

import React, { useState, useRef } from 'react'
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { importSecondarySalesWorkbookAction } from '@/app/dashboard/secondary-sales/actions'
import type { WorkbookParseResult } from '@/utils/secondarySalesExcelParser'
import { formatIndianCurrency, formatIndianLakhs, formatMonthLabel } from './utils'
import { getTenantDivisions } from '@/lib/config/tenant'
import { useModalBehavior } from '@/components/ui/Modal'
import { getErrorMessage } from '@/lib/utils'

// Successful result of the workbook import action
type ImportSuccess = Extract<Awaited<ReturnType<typeof importSecondarySalesWorkbookAction>>, { success: true }>

interface Props {
  isOpen: boolean
  onClose: () => void
  onImportSuccess: (result: ImportSuccess) => void
  currentMonth: string
}

export function SecondarySalesUploadModal({
  isOpen,
  onClose,
  onImportSuccess,
  currentMonth
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [targetMonth, setTargetMonth] = useState<string>(currentMonth || '2026-09')
  const [divisionOverride, setDivisionOverride] = useState<string>('auto')
  const [isParsing, setIsParsing] = useState(false)
  const [parsePreview, setParsePreview] = useState<WorkbookParseResult | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successResult, setSuccessResult] = useState<ImportSuccess | null>(null)

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen))
  if (!isOpen) return null

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setSelectedFile(file)
    setErrorMessage(null)
    setSuccessResult(null)
    setIsParsing(true)

    try {
      const buffer = await file.arrayBuffer()
      // Loaded on demand: keeps SheetJS out of the secondary-sales bundle
      const { parseSecondarySalesWorkbook } = await import('@/utils/secondarySalesExcelParser')
      const preview = parseSecondarySalesWorkbook(
        buffer,
        targetMonth,
        divisionOverride !== 'auto' ? divisionOverride : undefined
      )
      setParsePreview(preview)
      if (preview.monthYear) {
        setTargetMonth(preview.monthYear)
      }
    } catch (err) {
      console.error('Preview error:', err)
      setErrorMessage(getErrorMessage(err) || 'Failed to read Excel workbook.')
      setParsePreview(null)
    } finally {
      setIsParsing(false)
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) return

    setIsUploading(true)
    setErrorMessage(null)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      formData.append('monthYear', targetMonth)
      formData.append('division', divisionOverride)

      const res = await importSecondarySalesWorkbookAction(formData)

      if (res.success) {
        setSuccessResult(res)
        onImportSuccess(res)
      } else {
        setErrorMessage(res.error || 'Failed to import workbook.')
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err) || 'An unexpected error occurred during import.')
    } finally {
      setIsUploading(false)
    }
  }

  const handleReset = () => {
    setSelectedFile(null)
    setParsePreview(null)
    setErrorMessage(null)
    setSuccessResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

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
        maxWidth: '560px',
        width: '100%',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: '90vh',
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
              background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Upload size={18} color="#fff" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 800, margin: 0 }}>
                Upload Monthly Secondary Sales Excel
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#94A3B8', margin: 0, fontWeight: 500 }}>
                Extract and store stockist secondary sales across all headquarters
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
              padding: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '0.375rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Success Banner */}
          {successResult ? (
            <div style={{
              padding: '1.25rem',
              borderRadius: '0.75rem',
              background: '#F0FDF4',
              border: '1px solid #BBF7D0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16A34A', fontWeight: 800 }}>
                <CheckCircle2 size={20} />
                <span>Workbook Successfully Imported & Activated!</span>
              </div>
              <div style={{ fontSize: '0.8125rem', color: '#166534', lineHeight: 1.5 }}>
                Division: <strong>{successResult.division}</strong> • Month: <strong>{formatMonthLabel(successResult.monthYear)}</strong>
                <br />
                Imported <strong>{successResult.stockistsCount} stockists</strong> and <strong>{successResult.entriesCount} sales rows</strong>.
                <br />
                Total SEC: <strong>{formatIndianCurrency(successResult.totalSecValue)}</strong> ({formatIndianLakhs(successResult.totalSecValue)})
                <br />
                Total FO: <strong>{formatIndianCurrency(successResult.totalFoValue)}</strong> ({formatIndianLakhs(successResult.totalFoValue)})
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '0.5rem',
                    background: '#16A34A',
                    color: '#fff',
                    border: 'none',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  View in Dashboard
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '0.5rem',
                    background: '#fff',
                    color: '#166534',
                    border: '1px solid #BBF7D0',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Upload Another File
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* File Dropzone */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.375rem' }}>
                  Select Excel Workbook (.xlsx, .xls)
                </label>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".xlsx, .xls"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />

                {!selectedFile ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: '2px dashed #CBD5E1',
                      borderRadius: '0.75rem',
                      padding: '2rem 1.5rem',
                      textAlign: 'center',
                      cursor: 'pointer',
                      background: '#F8FAFC',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = '#3B82F6'
                      e.currentTarget.style.background = '#EFF6FF'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '#CBD5E1'
                      e.currentTarget.style.background = '#F8FAFC'
                    }}
                  >
                    <FileSpreadsheet size={36} color="#64748B" style={{ margin: '0 auto 0.75rem' }} />
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: '#0F172A' }}>
                      Click to choose <code style={{ color: '#2563EB' }}>ALPHA-SEC.xlsx</code> or <code style={{ color: '#2563EB' }}>BETA-SEC.xlsx</code>
                    </p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>
                      Supports all 12-month workbooks with headquarters regional sheets
                    </p>
                  </div>
                ) : (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 1rem',
                    borderRadius: '0.5rem',
                    background: '#F1F5F9',
                    border: '1px solid #E2E8F0'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <FileSpreadsheet size={24} color="#2563EB" />
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A' }}>
                          {selectedFile.name}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>
                          {(selectedFile.size / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReset}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#EF4444',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Change
                    </button>
                  </div>
                )}
              </div>

              {/* Month & Division Controls */}
              <div className="rgrid rgrid-pair" style={{ gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.375rem' }}>
                    Target Month & Year
                  </label>
                  <input
                    type="month"
                    value={targetMonth}
                    onChange={(e) => setTargetMonth(e.target.value)}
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
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.375rem' }}>
                    Division
                  </label>
                  <select
                    value={divisionOverride}
                    onChange={(e) => setDivisionOverride(e.target.value)}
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
                    <option value="auto">Auto-detect from sheet names</option>
                    {getTenantDivisions().map(d => (
                      <option key={d} value={d}>{d} Division</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Parsing State */}
              {isParsing && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#2563EB', fontSize: '0.8125rem', fontWeight: 600 }}>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Scanning workbook sheets and verifying formulas...</span>
                </div>
              )}

              {/* Preview Cards */}
              {parsePreview && !isParsing && (
                <div style={{
                  padding: '1rem',
                  borderRadius: '0.75rem',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                    Preview Analysis for {parsePreview.division} ({formatMonthLabel(targetMonth)})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
                    <div style={{ background: '#fff', padding: '0.5rem 0.75rem', borderRadius: '0.375rem', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>Stockists</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                        {parsePreview.stockistsCount}
                      </div>
                    </div>
                    <div style={{ background: '#fff', padding: '0.5rem 0.75rem', borderRadius: '0.375rem', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>Sales Entries</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                        {parsePreview.entriesCount}
                      </div>
                    </div>
                    <div style={{ background: '#fff', padding: '0.5rem 0.75rem', borderRadius: '0.375rem', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>SEC Value</div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#16A34A' }}>
                        {formatIndianLakhs(parsePreview.totalSecValue)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {errorMessage && (
                <div style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '0.5rem',
                  background: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  color: '#B91C1C',
                  fontSize: '0.8125rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}>
                  <AlertCircle size={16} />
                  <span>{errorMessage}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {!successResult && (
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
              disabled={isUploading}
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
              onClick={handleUpload}
              disabled={!selectedFile || isUploading || isParsing}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.5rem 1.25rem',
                borderRadius: '0.5rem',
                background: !selectedFile || isUploading || isParsing ? '#94A3B8' : '#2563EB',
                border: 'none',
                color: '#fff',
                fontSize: '0.8125rem',
                fontWeight: 800,
                cursor: !selectedFile || isUploading || isParsing ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 8px rgba(37,99,235,0.3)'
              }}
            >
              {isUploading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Importing into Database...</span>
                </>
              ) : (
                <>
                  <Upload size={16} />
                  <span>Extract & Import to Database</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
