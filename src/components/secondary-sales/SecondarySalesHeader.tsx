// src/components/secondary-sales/SecondarySalesHeader.tsx
// S-01: Slim header (48 px) with the month selector inline
'use client'

import React from 'react'
import {
  Calendar,
  BarChart3,
  GitCompare,
  Upload
} from 'lucide-react'
import { formatMonthLabel } from './utils'
import { PageHeader } from '@/components/ui/PageHeader'

interface Props {
  selectedMonth: string
  availableMonths: string[]
  onMonthChange: (month: string) => void
  activeView: 'executive' | 'entry' | 'compare'
  onViewChange: (view: 'executive' | 'entry' | 'compare') => void
  userRole: string
  onOpenUploadModal?: () => void
  onOpenDownloadModal?: () => void
}

export function SecondarySalesHeader({
  selectedMonth,
  availableMonths,
  onMonthChange,
  activeView,
  onViewChange,
  userRole,
  onOpenUploadModal,
  onOpenDownloadModal
}: Props) {
  const isExec = ['ceo', 'admin', 'division_manager'].includes(userRole)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {/* S-01: Slim header with inline month selector */}
      <PageHeader
        title="Sales"
        subtitle="Secondary sales records"
        tight
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            {/* Inline Month Selector (the entry form has its own Month field) */}
            {activeView !== 'entry' && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: '#FFFFFF',
              border: '1.5px solid #CBD5E1',
              borderRadius: '0.5rem',
              padding: '0 0.65rem',
              height: '40px',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
            }}>
              <Calendar size={14} color="#3B6FFF" />
              <select
                value={selectedMonth}
                onChange={(e) => onMonthChange(e.target.value)}
                aria-label="Select sales month"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#0F172A',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {availableMonths.map(m => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            )}

            {/* Upload Excel Button for Managers */}
            {isExec && onOpenUploadModal && (
              <button
                type="button"
                onClick={onOpenUploadModal}
                style={{
                  height: '40px',
                  padding: '0 0.75rem',
                  borderRadius: '0.5rem',
                  background: '#2563EB',
                  color: '#fff',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
              >
                <Upload size={13} />
                <span>Upload</span>
              </button>
            )}
          </div>
        }
      />

      {/* View Switcher for Executive/Compare only */}
      {isExec && (
        <div style={{
          display: 'flex',
          background: '#F1F5F9',
          borderRadius: '0.5rem',
          padding: '0.2rem',
          border: '1px solid #E2E8F0',
          alignSelf: 'flex-start'
        }}>
          <button
            type="button"
            onClick={() => onViewChange('executive')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.35rem 0.75rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeView === 'executive' ? '#FFFFFF' : 'transparent',
              color: activeView === 'executive' ? '#0F172A' : '#64748B',
              boxShadow: activeView === 'executive' ? '0 1px 3px rgba(0,0,0,0.06)' : 'none'
            }}
          >
            <BarChart3 size={13} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            onClick={() => onViewChange('compare')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.35rem 0.75rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeView === 'compare' ? '#FFFFFF' : 'transparent',
              color: activeView === 'compare' ? '#0F172A' : '#64748B',
              boxShadow: activeView === 'compare' ? '0 1px 3px rgba(0,0,0,0.06)' : 'none'
            }}
          >
            <GitCompare size={13} />
            <span>Compare</span>
          </button>
        </div>
      )}
    </div>
  )
}
