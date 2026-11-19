// src/components/command-center/CommandCenterFilterBar.tsx
// H-03: Horizontal filter chips & bottom sheet filter menu (plain labels, zero "Pool" wording)
'use client'

import React, { useState } from 'react'
import { Filter, X, Check, Calendar, ChevronDown } from 'lucide-react'

export type DoctorStatusFilter = 'ALL' | 'committed' | 'visited' | 'pending' | 'overdue'

interface Props {
  selectedMonth: string
  availableMonths: { id: string; label: string }[]
  onMonthChange: (month: string) => void
  classificationFilter: 'ALL' | 'focus' | 'core' | 'non_prescriber'
  onClassificationChange: (val: 'ALL' | 'focus' | 'core' | 'non_prescriber') => void
  statusFilter: DoctorStatusFilter
  onStatusChange: (val: DoctorStatusFilter) => void
}

export function CommandCenterFilterBar({
  selectedMonth,
  availableMonths,
  onMonthChange,
  classificationFilter,
  onClassificationChange,
  statusFilter,
  onStatusChange
}: Props) {
  const [isBottomSheetOpen, setIsBottomSheetOpen] = useState(false)

  const isOverdue = statusFilter === 'overdue'
  const isFocus = classificationFilter === 'focus'
  const isCommitted = statusFilter === 'committed'

  const activeFiltersCount = 
    (isOverdue ? 1 : 0) + 
    (isFocus ? 1 : 0) + 
    (isCommitted ? 1 : 0) + 
    (classificationFilter === 'core' || classificationFilter === 'non_prescriber' ? 1 : 0) +
    (statusFilter === 'visited' || statusFilter === 'pending' ? 1 : 0)

  return (
    <>
      <div style={{
        background: '#fff',
        borderRadius: '0.75rem',
        padding: '0.5rem 0.65rem',
        border: '1px solid #E2E8F0',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        width: '100%',
        overflowX: 'auto',
        scrollbarWidth: 'none',
        boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
      }}>
        {/* Chip 1: Month / Period Interactive Selector */}
        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
          <Calendar size={13} color="#64748B" style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }} />
          <select
            value={selectedMonth}
            onChange={(e) => onMonthChange(e.target.value)}
            aria-label="Select Period"
            style={{
              height: '36px',
              padding: '0 1.8rem 0 2rem',
              borderRadius: '999px',
              background: '#F1F5F9',
              border: '1px solid #CBD5E1',
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#0F172A',
              cursor: 'pointer',
              appearance: 'none',
              outline: 'none',
              whiteSpace: 'nowrap'
            }}
          >
            {availableMonths.map(m => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <ChevronDown size={13} color="#64748B" style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }} />
        </div>

        {/* Chip 2: Overdue Toggle */}
        <button
          type="button"
          onClick={() => onStatusChange(isOverdue ? 'ALL' : 'overdue')}
          aria-pressed={isOverdue}
          style={{
            height: '36px',
            padding: '0 0.85rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            border: isOverdue ? '1.5px solid #EF4444' : '1px solid #E2E8F0',
            background: isOverdue ? '#FEE2E2' : '#FFFFFF',
            color: isOverdue ? '#B91C1C' : '#475569',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            flexShrink: 0
          }}
        >
          {isOverdue && <Check size={12} strokeWidth={3} />}
          <span>Overdue</span>
        </button>

        {/* Chip 3: Focus Toggle */}
        <button
          type="button"
          onClick={() => onClassificationChange(isFocus ? 'ALL' : 'focus')}
          aria-pressed={isFocus}
          style={{
            height: '36px',
            padding: '0 0.85rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            border: isFocus ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
            background: isFocus ? '#EFF6FF' : '#FFFFFF',
            color: isFocus ? '#1D4ED8' : '#475569',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            flexShrink: 0
          }}
        >
          {isFocus && <Check size={12} strokeWidth={3} />}
          <span>Focus</span>
        </button>

        {/* Chip 4: Committed Toggle */}
        <button
          type="button"
          onClick={() => onStatusChange(isCommitted ? 'ALL' : 'committed')}
          aria-pressed={isCommitted}
          style={{
            height: '36px',
            padding: '0 0.85rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            border: isCommitted ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
            background: isCommitted ? '#FFF7ED' : '#FFFFFF',
            color: isCommitted ? '#EA580C' : '#475569',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            flexShrink: 0
          }}
        >
          {isCommitted && <Check size={12} strokeWidth={3} />}
          <span>Committed</span>
        </button>

        {/* Chip 5: Filters ▾ Bottom Sheet Trigger */}
        <button
          type="button"
          onClick={() => setIsBottomSheetOpen(true)}
          aria-label="Open filter sheet"
          style={{
            height: '36px',
            padding: '0 0.75rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            border: activeFiltersCount > 0 ? '1.5px solid #0F172A' : '1px solid #CBD5E1',
            background: activeFiltersCount > 0 ? '#0F172A' : '#F8FAFC',
            color: activeFiltersCount > 0 ? '#FFFFFF' : '#475569',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            flexShrink: 0
          }}
        >
          <Filter size={13} />
          <span>Filters {activeFiltersCount > 0 ? `(${activeFiltersCount})` : '▾'}</span>
        </button>
      </div>

      {/* Slide-Up Bottom Sheet for Granular Filters */}
      {isBottomSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center'
          }}
          onClick={() => setIsBottomSheetOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              width: '100%',
              maxWidth: '540px',
              borderTopLeftRadius: '1.25rem',
              borderTopRightRadius: '1.25rem',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
              boxShadow: '0 -10px 25px -5px rgba(0, 0, 0, 0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                Filter Doctors
              </h3>
              <button
                type="button"
                onClick={() => setIsBottomSheetOpen(false)}
                aria-label="Close"
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  border: 'none',
                  background: '#F1F5F9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Period Selector */}
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                Period
              </label>
              <select
                value={selectedMonth}
                onChange={e => onMonthChange(e.target.value)}
                style={{
                  width: '100%',
                  height: '44px',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  padding: '0 0.75rem',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  outline: 'none',
                  background: '#FFFFFF'
                }}
              >
                {availableMonths.map(m => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>

            {/* Category / Tier */}
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                Category
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem' }}>
                {[
                  { id: 'ALL', label: 'All Categories' },
                  { id: 'focus', label: 'Focus Only' },
                  { id: 'core', label: 'Core Only' },
                  { id: 'non_prescriber', label: 'Non-Prescribers' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onClassificationChange(opt.id as Parameters<typeof onClassificationChange>[0])}
                    style={{
                      height: '40px',
                      borderRadius: '0.45rem',
                      border: classificationFilter === opt.id ? '2px solid #2563EB' : '1px solid #E2E8F0',
                      background: classificationFilter === opt.id ? '#EFF6FF' : '#FFFFFF',
                      color: classificationFilter === opt.id ? '#1D4ED8' : '#334155',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Visit Status */}
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                Visit Status
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem' }}>
                {[
                  { id: 'ALL', label: 'All Statuses' },
                  { id: 'committed', label: 'Committed' },
                  { id: 'visited', label: 'Visited' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'overdue', label: 'Overdue (>21d)' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onStatusChange(opt.id as DoctorStatusFilter)}
                    style={{
                      height: '40px',
                      borderRadius: '0.45rem',
                      border: statusFilter === opt.id ? '2px solid #2563EB' : '1px solid #E2E8F0',
                      background: statusFilter === opt.id ? '#EFF6FF' : '#FFFFFF',
                      color: statusFilter === opt.id ? '#1D4ED8' : '#334155',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Apply & Reset Buttons */}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
              <button
                type="button"
                onClick={() => {
                  onClassificationChange('ALL')
                  onStatusChange('ALL')
                }}
                style={{
                  height: '48px',
                  padding: '0 1rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  background: '#FFFFFF',
                  color: '#475569',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsBottomSheetOpen(false)}
                style={{
                  flex: 1,
                  height: '48px',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: '#2563EB',
                  color: '#FFFFFF',
                  fontSize: '0.875rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
