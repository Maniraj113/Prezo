// src/components/command-center/CommandCenterHeader.tsx
'use client'

import React from 'react'
import { FileText, Download, UploadCloud } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { CommandCenterData } from '@/services/commandCenterService'

interface Props {
  data: CommandCenterData
  userRole: string
  userName?: string
  selectedRep: string
  /** One rep opened from the CEO Command Center: title is the rep, no team filters */
  singleRepView?: boolean
  onOpenBulkImport: () => void
  onCopyBrief: () => void
  onExportExcel: () => void
}

export function CommandCenterHeader({
  data,
  userRole,
  userName,
  selectedRep,
  singleRepView,
  onOpenBulkImport,
  onCopyBrief,
  onExportExcel
}: Props) {
  const repObj = data.availableReps.find(r => r.id === selectedRep)
  const repName = repObj
    ? repObj.name
    : (userName || (data.availableReps.length === 1 ? data.availableReps[0]?.name : ''))

  // Format today's date cleanly (e.g. "2 Nov 2026")
  const todayFormatted = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date())

  // Subtitle: "[Rep Name] · [Today's Date]" with zero "Field Team" wording
  const headerSubtitle = repName
    ? `${repName} · ${todayFormatted}`
    : `Overview · ${todayFormatted}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Shared PageHeader: "Home", then Rep Name & Today's Date */}
      <PageHeader
        title={singleRepView ? 'Doctors & visits' : 'Home'}
        subtitle={singleRepView ? `${repName}${repObj?.headquarter && repObj.headquarter !== 'Unassigned' ? ` · ${repObj.headquarter}` : ''} · ${todayFormatted}` : headerSubtitle}
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            {/* Clearly Visible Report Buttons (Zero Hidden Dropdown) */}
            <button
              type="button"
              onClick={onCopyBrief}
              style={{
                height: '36px',
                padding: '0 0.7rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
              }}
              title="Copy Daily WhatsApp Brief"
            >
              <FileText size={14} color="#16A34A" />
              <span>Daily Report</span>
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              style={{
                height: '36px',
                padding: '0 0.7rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
              }}
              title="Download Monthly Report"
            >
              <Download size={14} color="#2563EB" />
              <span>Export</span>
            </button>

            {userRole === 'ceo' && !singleRepView && (
              <button
                type="button"
                onClick={onOpenBulkImport}
                style={{
                  height: '36px',
                  background: '#F1F5F9',
                  color: '#0F172A',
                  border: '1px solid #CBD5E1',
                  padding: '0 0.65rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
              >
                <UploadCloud size={14} color="#0F172A" />
                <span>Onboard</span>
              </button>
            )}
          </div>
        }
      />

    </div>
  )
}
