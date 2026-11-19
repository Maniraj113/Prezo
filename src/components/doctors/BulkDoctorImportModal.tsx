// src/components/doctors/BulkDoctorImportModal.tsx
'use client'

import React, { useState } from 'react'
import { X, UploadCloud, Download, AlertCircle, CheckCircle2, Loader2, Users } from 'lucide-react'
import { bulkImportDoctorsAction, RawDoctorImportRow } from '@/app/dashboard/doctors/actions'
import { getDefaultDivision, getTenantDivisions, getTenantBranding } from '@/lib/config/tenant'
import { useModalBehavior } from '@/components/ui/Modal'
import { getErrorMessage } from '@/lib/utils'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

export function BulkDoctorImportModal({ isOpen, onClose, onSuccess }: Props) {
  const [csvText, setCsvText] = useState('')
  const [parsedRows, setParsedRows] = useState<RawDoctorImportRow[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resultMessage, setResultMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen))
  if (!isOpen) return null

  // 1. Download sample template
  const handleDownloadTemplate = () => {
    const defaultDiv = getDefaultDivision()
    const allDivs = getTenantDivisions()
    const div2 = allDivs[1] || defaultDiv
    const headers = 'Doctor Name,Specialty,Clinic Name,City,Area,Phone,Division,Headquarters,Rep Employee ID,Classification,Registration No,Clinic Address\n'
    const sampleRows = [
      `Dr. K. Senthil Nathan,Cardiology,Apollo Heart Clinic,Chennai,T. Nagar,9840123456,${defaultDiv},Chennai Central,EMP-0142,focus,TN-48192,12 Usman Road T Nagar Chennai 600017`,
      `Dr. M. Anand,Diabetology,Sugar Care Center,Madurai,KK Nagar,9840654321,${div2},Madurai South,EMP-0205,non_prescriber,TN-51730,45 KK Nagar Main Road Madurai 625020`,
      `Dr. S. Priya,Gynecology,Mother & Child Hospital,Coimbatore,RS Puram,9840998877,${defaultDiv},Coimbatore North,EMP-0188,core,KA-20456,8 Avinashi Road Coimbatore 641018`
    ].join('\n')

    const blob = new Blob(['\uFEFF' + headers + sampleRows], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    const brandPrefix = (getTenantBranding().name || 'App').replace(/\s+/g, '_')
    link.setAttribute('download', `${brandPrefix}_Doctor_Onboarding_Template.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // 2. Parse CSV text
  const handleParseCsv = (content: string) => {
    setCsvText(content)
    setResultMessage(null)

    if (!content.trim()) {
      setParsedRows([])
      return
    }

    const lines = content.trim().split(/\r?\n/)
    if (lines.length < 2) {
      setParsedRows([])
      return
    }

    // Skip header row
    const rows: RawDoctorImportRow[] = []
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue

      // Support comma and tab separated
      const parts = line.includes('\t') ? line.split('\t') : line.split(',')
      if (parts.length >= 1 && parts[0].trim()) {
        const rawClass = (parts[9] || '').trim().toLowerCase()
        let classification: 'core' | 'focus' | 'non_prescriber' = 'non_prescriber'
        if (rawClass === 'core') classification = 'core'
        else if (rawClass === 'focus') classification = 'focus'

        rows.push({
          name: parts[0]?.trim() || '',
          specialty: normalizeSpecialty(parts[1]),
          clinic_name: parts[2]?.trim() || 'Clinic',
          city: parts[3]?.trim() || 'City',
          area: parts[4]?.trim() || '',
          phone: parts[5]?.trim() || '',
          division: parts[6]?.trim() || getDefaultDivision(),
          headquarters: parts[7]?.trim() || '',
          territory: parts[7]?.trim() || '',
          rep_employee_id: parts[8]?.trim() || '',
          classification,
          registration_no: parts[10]?.trim() || '',
          clinic_address: parts[11]?.trim() || ''
        })
      }
    }

    setParsedRows(rows)
  }

  // 3. Handle file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result as string
      if (text) handleParseCsv(text)
    }
    reader.readAsText(file)
  }

  // 4. Submit import
  const handleExecuteImport = async () => {
    if (parsedRows.length === 0) return
    setIsSubmitting(true)
    setResultMessage(null)

    try {
      const res = await bulkImportDoctorsAction(parsedRows)
      if (res.success) {
        setResultMessage({
          type: 'success',
          text: res.message || `Successfully onboarded ${res.count} doctors!`
        })
        setTimeout(() => {
          if (onSuccess) onSuccess()
          onClose()
        }, 1800)
      } else {
        setResultMessage({
          type: 'error',
          text: res.error || 'Failed to complete doctor onboarding.'
        })
      }
    } catch (err) {
      setResultMessage({
        type: 'error',
        text: getErrorMessage(err) || 'An unexpected error occurred.'
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(15, 23, 42, 0.7)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '1rem'
    }}>
      <div style={{
        background: '#fff',
        borderRadius: '1.25rem',
        width: '100%',
        maxWidth: '720px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
        overflow: 'hidden'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F8FAFC'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: '#DCFCE7',
              color: '#166534',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <UploadCloud size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Bulk Doctor Onboarder
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '2px 0 0 0' }}>
                Onboard all 100 doctors per headquarter directly from Saneforce / Excel exports
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B', padding: '4px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Download Template Bar */}
          <div style={{
            background: '#F1F5F9',
            borderRadius: '0.75rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#0F172A' }}>
                Step 1: Download Standard 100-Doctors Template
              </div>
              <div style={{ fontSize: '0.6875rem', color: '#64748B', marginTop: '2px' }}>
                Pre-formatted CSV with columns for Headquarters, Rep ID, and Doctor Classification
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              style={{
                background: '#0F172A',
                color: '#fff',
                border: 'none',
                padding: '0.5rem 0.875rem',
                borderRadius: '0.5rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.375rem'
              }}
            >
              <Download size={14} />
              Download Template (.csv)
            </button>
          </div>

          {/* Upload Input & Paste Area */}
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#0F172A', marginBottom: '0.5rem' }}>
              Step 2: Upload CSV File or Paste Data Below
            </div>
            <input
              type="file"
              accept=".csv, .txt, .tsv"
              onChange={handleFileUpload}
              style={{
                width: '100%',
                padding: '0.625rem',
                border: '1.5px dashed #CBD5E1',
                borderRadius: '0.5rem',
                fontSize: '0.75rem',
                color: '#475569',
                marginBottom: '0.75rem',
                background: '#FAFAFA'
              }}
            />

            <textarea
              rows={5}
              placeholder="Or paste CSV rows directly here with header...&#10;Doctor Name,Specialty,Clinic Name,City,Area,Phone,Division,Headquarters,Rep Employee ID,Classification,Registration No,Clinic Address"
              value={csvText}
              onChange={(e) => handleParseCsv(e.target.value)}
              style={{
                width: '100%',
                padding: '0.75rem',
                border: '1px solid #CBD5E1',
                borderRadius: '0.5rem',
                fontSize: '0.75rem',
                fontFamily: 'monospace',
                resize: 'vertical',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Status Message */}
          {resultMessage && (
            <div style={{
              padding: '0.875rem 1rem',
              borderRadius: '0.5rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: resultMessage.type === 'success' ? '#DCFCE7' : '#FEE2E2',
              color: resultMessage.type === 'success' ? '#166534' : '#991B1B',
              border: `1px solid ${resultMessage.type === 'success' ? '#86EFAC' : '#FCA5A5'}`
            }}>
              {resultMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{resultMessage.text}</span>
            </div>
          )}

          {/* Parsed Preview Table (Strict Bounded Limit: 5 items shown) */}
          {parsedRows.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>
                  Parsed Preview ({parsedRows.length} Doctors Detected)
                </span>
                <span style={{ fontSize: '0.6875rem', color: '#64748B' }}>
                  Showing first {Math.min(5, parsedRows.length)} records
                </span>
              </div>

              <div style={{ border: '1px solid #E2E8F0', borderRadius: '0.5rem', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.6875rem', textAlign: 'left' }}>
                  <thead style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B' }}>
                    <tr>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Doctor Name</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Specialty</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Headquarters</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Rep ID</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Classification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '0.5rem 0.75rem', fontWeight: 700, color: '#0F172A' }}>{formatDoctorName(row.name)}</td>
                        <td style={{ padding: '0.5rem 0.75rem', color: '#475569' }}>{row.specialty}</td>
                        <td style={{ padding: '0.5rem 0.75rem', color: '#475569' }}>{row.headquarters || row.territory || 'Auto-map'}</td>
                        <td style={{ padding: '0.5rem 0.75rem', color: '#475569' }}>{row.rep_employee_id || 'Unassigned'}</td>
                        <td style={{ padding: '0.5rem 0.75rem' }}>
                          <span style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontWeight: 700,
                            background: row.classification === 'focus' ? '#FFF7ED' : row.classification === 'core' ? '#DCFCE7' : '#F1F5F9',
                            color: row.classification === 'focus' ? '#EA580C' : row.classification === 'core' ? '#166534' : '#64748B'
                          }}>
                            {row.classification?.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div style={{
          padding: '1rem 1.5rem',
          borderTop: '1px solid #E2E8F0',
          background: '#F8FAFC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '0.75rem'
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.5rem',
              border: '1px solid #CBD5E1',
              background: '#fff',
              color: '#475569',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleExecuteImport}
            disabled={isSubmitting || parsedRows.length === 0}
            style={{
              padding: '0.5rem 1.25rem',
              borderRadius: '0.5rem',
              border: 'none',
              background: parsedRows.length > 0 ? '#16A34A' : '#94A3B8',
              color: '#fff',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: parsedRows.length > 0 ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              boxShadow: parsedRows.length > 0 ? '0 2px 4px rgba(22, 163, 74, 0.25)' : 'none'
            }}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Onboarding Doctors...
              </>
            ) : (
              <>
                <Users size={14} />
                Onboard {parsedRows.length} Doctors
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
