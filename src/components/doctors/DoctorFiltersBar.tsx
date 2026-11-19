'use client'
// src/components/doctors/DoctorFiltersBar.tsx
/**
 * D-06: Horizontal Filter Chips & Clean Filters Drawer
 * High-contrast chips: [All] [Overdue] [Focus] [Committed]
 * Executive/Manager Filter Drawer: Division & Representative (for Managers/CEOs)
 * 
 * Supports D-05 Sort By menu with default "Needs attention"
 */

import React, { useState } from 'react'
import { UserRole } from '@/types/database'
import { Search, SlidersHorizontal, X, ArrowUpDown, Check } from 'lucide-react'
import { CustomSelect } from '../ui/CustomSelect'
import { getTenantDivisions } from '@/lib/config/tenant'
import type { RepOption } from '@/types/database'
import { employeeLabel } from '@/lib/utils'

export type DoctorStatusFilter = 'ALL' | 'planned_today' | 'overdue' | 'due_today' | 'active' | 'committed' | 'neglected' | 'focus'
export type DoctorSortOption = 'needs_attention' | 'highest_sales' | 'alphabetical' | 'overdue'

interface DoctorFiltersBarProps {
  query: string
  setQuery: (q: string) => void
  statusFilter: DoctorStatusFilter
  setStatusFilter: (s: DoctorStatusFilter) => void
  showFilters: boolean
  setShowFilters: (show: boolean) => void
  selectedDivision: string
  onDivisionChange: (div: string) => void
  selectedRepId: string
  onRepChange: (repId: string) => void
  isManager: boolean
  role: UserRole
  repList: RepOption[]
  totalDoctorsCount: number
  onClearAll: () => void
  onExportClick?: () => void
  onAddDoctorClick?: () => void
  sortBy?: DoctorSortOption
  onSortChange?: (sort: DoctorSortOption) => void
  overdueCount?: number
}

export function DoctorFiltersBar({
  query,
  setQuery,
  statusFilter,
  setStatusFilter,
  showFilters,
  setShowFilters,
  selectedDivision,
  onDivisionChange,
  selectedRepId,
  onRepChange,
  isManager,
  role,
  repList,
  totalDoctorsCount,
  onClearAll,
  sortBy = 'needs_attention',
  onSortChange,
  overdueCount
}: DoctorFiltersBarProps) {
  const [isSortOpen, setIsSortOpen] = useState(false)

  const hasDrawerFilters = ['ceo', 'admin'].includes(role) || (isManager && repList.length > 0)

  const activeDrawerFilterCount =
    (isManager && selectedRepId !== 'ALL' ? 1 : 0) +
    (selectedDivision !== 'ALL' ? 1 : 0)

  const CHIPS: { id: DoctorStatusFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'planned_today', label: 'Planned today' },
    { id: 'overdue', label: overdueCount !== undefined && overdueCount > 0 ? `Overdue (${overdueCount})` : 'Overdue' },
    { id: 'focus', label: 'Focus' },
    { id: 'committed', label: 'Committed' }
  ]

  const SORT_OPTIONS: { id: DoctorSortOption; label: string }[] = [
    { id: 'needs_attention', label: 'Needs attention (Default)' },
    { id: 'overdue', label: 'Most Overdue' },
    { id: 'highest_sales', label: 'Highest Sales' },
    { id: 'alphabetical', label: 'Doctor Name (A–Z)' }
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
      {/* ── Search & Sort Bar ── */}
      <div style={{
        background: '#fff',
        border: '1px solid #E2E8F0',
        borderRadius: '0.875rem',
        padding: '0.5rem 0.65rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem'
      }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search doctors"
            aria-label="Search doctors"
            style={{
              width: '100%',
              height: '40px',
              paddingLeft: '2.35rem',
              paddingRight: query ? '2.25rem' : '0.75rem',
              borderRadius: '0.5rem',
              border: '1px solid #E2E8F0',
              background: '#F8FAFC',
              fontSize: '0.8125rem',
              fontWeight: 500,
              outline: 'none',
              color: '#0F172A',
              boxSizing: 'border-box'
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              style={{
                position: 'absolute',
                right: '0.65rem',
                top: '50%',
                transform: 'translateY(-50%)',
                background: '#E2E8F0',
                border: 'none',
                borderRadius: '50%',
                width: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#475569',
                padding: 0
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Sort Trigger Button */}
        {onSortChange && (
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setIsSortOpen(!isSortOpen)}
              aria-label="Sort doctors"
              title="Sort doctors"
              style={{
                height: '40px',
                padding: '0 0.75rem',
                borderRadius: '0.5rem',
                background: sortBy !== 'needs_attention' ? '#EEF4FF' : '#FFFFFF',
                border: sortBy !== 'needs_attention' ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
                color: sortBy !== 'needs_attention' ? '#3B6FFF' : '#475569',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 700
              }}
            >
              <ArrowUpDown size={15} />
              <span className="hidden-mobile">Sort</span>
            </button>

            {isSortOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 4px)',
                  background: '#FFFFFF',
                  borderRadius: '0.75rem',
                  border: '1px solid #E2E8F0',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                  minWidth: '210px',
                  zIndex: 60,
                  padding: '0.35rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.2rem'
                }}
              >
                <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#94A3B8', padding: '0.35rem 0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Sort Order
                </div>
                {SORT_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => {
                      onSortChange(opt.id)
                      setIsSortOpen(false)
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.5rem 0.65rem',
                      borderRadius: '0.45rem',
                      background: sortBy === opt.id ? '#EEF4FF' : 'transparent',
                      color: sortBy === opt.id ? '#3B6FFF' : '#1E293B',
                      border: 'none',
                      fontSize: '0.75rem',
                      fontWeight: sortBy === opt.id ? 800 : 600,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>{opt.label}</span>
                    {sortBy === opt.id && <Check size={14} color="#3B6FFF" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Horizontal Filter Chips Strip ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        overflowX: 'auto',
        WebkitOverflowScrolling: 'touch',
        paddingBottom: '0.15rem',
        msOverflowStyle: 'none',
        scrollbarWidth: 'none'
      }}>
        {CHIPS.map(chip => {
          const isActive = statusFilter === chip.id
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                if (chip.id === 'ALL') {
                  setQuery('')
                }
                setStatusFilter(chip.id)
              }}
              aria-pressed={isActive}
              style={{
                flexShrink: 0,
                minHeight: '36px',
                padding: '0 0.85rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: isActive ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
                background: isActive ? '#3B6FFF' : '#FFFFFF',
                color: isActive ? '#FFFFFF' : '#475569',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              {chip.label}
            </button>
          )
        })}

        {/* Filters Drawer Trigger (Only when there are manager/division filters) */}
        {hasDrawerFilters && (
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            style={{
              flexShrink: 0,
              minHeight: '36px',
              padding: '0 0.85rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              border: showFilters || activeDrawerFilterCount > 0 ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
              background: showFilters || activeDrawerFilterCount > 0 ? '#EEF4FF' : '#FFFFFF',
              color: showFilters || activeDrawerFilterCount > 0 ? '#3B6FFF' : '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
          >
            <SlidersHorizontal size={13} />
            <span>Filters</span>
            {activeDrawerFilterCount > 0 && (
              <span style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                background: '#3B6FFF',
                color: '#fff',
                fontSize: '0.625rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {activeDrawerFilterCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* ── Filters Drawer (Division / Rep for Managers/CEOs) ── */}
      {showFilters && hasDrawerFilters && (
        <div style={{
          background: '#FFFFFF',
          borderRadius: '0.875rem',
          border: '1px solid #E2E8F0',
          padding: '0.875rem',
          boxShadow: '0 6px 20px rgba(0,0,0,0.06)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '0.75rem'
        }}>
          {/* Division Filter for CEO/Admin */}
          {['ceo', 'admin'].includes(role) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Division
              </span>
              <CustomSelect
                value={selectedDivision}
                onChange={val => onDivisionChange(val)}
                options={[
                  { value: 'ALL', label: 'All Divisions' },
                  ...getTenantDivisions().map(d => ({ value: d, label: `${d} Division` }))
                ]}
                searchPlaceholder="Search divisions..."
              />
            </div>
          )}

          {/* Rep Filter for managers */}
          {isManager && repList.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Representative
              </span>
              <CustomSelect
                value={selectedRepId}
                onChange={val => onRepChange(val)}
                options={[
                  { value: 'ALL', label: `All Reps (${totalDoctorsCount} doctors)` },
                  ...repList.map(rep => ({
                    value: rep.id,
                    label: employeeLabel(rep)
                  }))
                ]}
                searchPlaceholder="Search reps..."
              />
            </div>
          )}

          {/* Clear Filters Action */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', paddingTop: '0.25rem', gridColumn: '1 / -1' }}>
            <button
              type="button"
              onClick={onClearAll}
              style={{
                height: '36px',
                padding: '0 0.875rem',
                borderRadius: '0.5rem',
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#EF4444',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <X size={14} />
              <span>Clear All</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              style={{
                height: '36px',
                padding: '0 1rem',
                borderRadius: '0.5rem',
                background: '#0F172A',
                border: 'none',
                color: '#FFFFFF',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                marginLeft: 'auto'
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
