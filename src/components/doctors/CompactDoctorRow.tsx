'use client'
// src/components/doctors/CompactDoctorRow.tsx
// Doctor row card used by My Doctors and other lists.
// Line 1: Doctor name (orange if committed) + birthday icon
// Line 2: Specialty · Area, City
// Line 3: Class pill (Focus / Core / Non-prescriber) · Visited [date] · Overdue pill (> 15 days)
// Line 4 (optional): this month's visits, by role (rep: "0 of 2 visits"; managers: Rep/AM/DM)
// Card: app card style (white, 1.5px border, 0.875rem radius), slim inset colour bar
// (orange committed, red overdue), class as a word pill, centred Log button

import React from 'react'
import { ClipboardList, Sparkles } from 'lucide-react'
import { Doctor } from '@/types/database'
import { formatPlace, getTodayIST } from '@/lib/utils'
import { getClassificationBadge, getOverdueInfo, type OverdueInfo } from '@/lib/doctorReasonChips'
import { DoctorName } from './DoctorName'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'

interface CompactDoctorRowProps {
  doctor: Doctor
  isCommitted?: boolean
  daysSinceLastVisit?: number | null
  /** Overdue info from the list (same rule as the count); computed here when not given */
  overdue?: OverdueInfo
  lastVisitDate?: string | null
  onCardClick?: () => void
  onLogVisitClick?: () => void
  /** Opens the doctor's Prep (AI) tab. */
  onPrepClick?: () => void
  rightAction?: React.ReactNode
  tenantId?: string | null
  billedInLast30Days?: boolean
  monthSales?: number
  /** This month's visit cadence, e.g. "Rep 1/2 · AM ✓ · DM 0/1" */
  visitProgress?: string
  visitProgressMet?: boolean
}

export function CompactDoctorRow({
  doctor,
  isCommitted,
  overdue,
  lastVisitDate,
  onCardClick,
  onLogVisitClick,
  onPrepClick,
  rightAction,
  visitProgress,
  visitProgressMet
}: CompactDoctorRowProps) {
  const isNonPrescriber = (doctor.classification || '').toLowerCase() === 'non_prescriber'
  const hasConvertedDate = Boolean(doctor.converted_date && doctor.converted_date.trim() !== '')
  const committed = !isNonPrescriber && (isCommitted !== undefined
    ? isCommitted
    : Boolean(hasConvertedDate || doctor.prescribing_status === 'committed'))

  const isPartial = !isNonPrescriber && doctor.prescribing_status === 'partially_committed'
  const isCommittedOrPartial = !isNonPrescriber && (committed || isPartial)

  // Birthday today check
  const todayStr = getTodayIST()
  const isBirthdayToday = (() => {
    if (!doctor.dob) return false
    const parts = doctor.dob.split('-')
    const todayParts = todayStr.split('-')
    return parts[1] === todayParts[1] && parts[2] === todayParts[2]
  })()

  // Classification icon (F / C / N)
  const classBadge = getClassificationBadge(doctor.classification)

  // Overdue: ONE rule (getOverdueInfo) — last visit by anyone > 15 days ago, or never
  // visited and added > 15 days ago. Planned / follow-up dates are not visits.
  // Non-prescribers are excluded from overdue cadences and alert bars.
  const overdueInfo = overdue ?? getOverdueInfo(lastVisitDate, doctor.created_at, todayStr)
  const isOverdue = !isNonPrescriber && overdueInfo.isOverdue
  const overdueDays = overdueInfo.overdueBy

  const placeStr = formatPlace(doctor.area, doctor.city)

  // Format last visit string
  const lastVisitFormatted = lastVisitDate
    ? new Date(lastVisitDate).toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
        ...(String(lastVisitDate).slice(0, 4) === todayStr.slice(0, 4) ? {} : { year: 'numeric' as const }),
      })
    : 'Not visited'

  // Slim inset colour bar on the left only: orange = committed, red = overdue (core & focus doctors only, never non-prescribers)
  const accent = isCommittedOrPartial ? '#EA580C' : isOverdue ? '#EF4444' : null
  const pill = (bg: string, color: string): React.CSSProperties => ({
    fontSize: '0.6875rem', fontWeight: 700, background: bg, color, borderRadius: 999,
    padding: '0.125rem 0.5rem', whiteSpace: 'nowrap', flexShrink: 0, lineHeight: 1.5,
  })

  return (
    <div
      onClick={onCardClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onCardClick?.()
        }
      }}
      aria-label={`Doctor ${formatDoctorName(doctor.name)}, ${doctor.specialty || 'General'}`}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        width: '100%',
        minWidth: 0,
        background: '#FFFFFF',
        border: '1.5px solid #E2E8F0',
        borderRadius: '0.875rem',
        padding: '0.75rem 0.75rem 0.75rem 1rem',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
        cursor: 'pointer',
      }}
    >
      {accent && (
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: '0.75rem', bottom: '0.75rem', width: 3, borderRadius: '0 3px 3px 0', background: accent }} />
      )}

      {/* Details */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0 }}>
          <DoctorName name={doctor.name} classification={doctor.classification} committed={isCommittedOrPartial} style={{ fontSize: '0.9375rem', fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.25 }} />
          {isBirthdayToday && <span title="Birthday today" style={{ fontSize: '0.875rem', flexShrink: 0 }}>🎂</span>}
        </div>

        <div style={{ fontSize: '0.75rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }}>
          {normalizeSpecialty(doctor.specialty)}{placeStr ? ` · ${placeStr}` : ''}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, overflow: 'hidden' }}>
          <span title={classBadge.label} style={pill(classBadge.bg, classBadge.color)}>{classBadge.label}</span>
          <span style={pill('#F1F5F9', '#475569')}>{lastVisitDate ? `Visited ${lastVisitFormatted}` : 'Not visited'}</span>
          {isOverdue && (
            <span style={pill('#FEF2F2', '#B91C1C')}>Overdue {overdueDays}d</span>
          )}
        </div>

        {/* This month's visits (what the viewer's role may see) */}
        {visitProgress && (
          <div
            title="Visits this month"
            style={{
              fontSize: '0.6875rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              color: visitProgressMet ? '#15803D' : '#64748B',
            }}
          >
            {visitProgressMet ? '✓ This month: ' : 'This month: '}{visitProgress}
          </div>
        )}
      </div>

      {/* Action */}
      <div onClick={(e) => e.stopPropagation()} style={{ flexShrink: 0, alignSelf: 'center' }}>
        {rightAction ? (
          rightAction
        ) : (
          <div style={{ display: 'flex', gap: 6 }}>
          {onPrepClick && (
            <button
              type="button"
              onClick={() => onPrepClick()}
              aria-label={`Prepare for ${formatDoctorName(doctor.name)}`}
              title="Prep: talk card before the visit"
              style={{
                width: 48, height: 48, borderRadius: '0.75rem', background: '#FEF3C7', color: '#B45309',
                border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 2, cursor: 'pointer',
              }}
            >
              <Sparkles size={18} />
              <span style={{ fontSize: '0.625rem', fontWeight: 800, lineHeight: 1 }}>Prep</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onLogVisitClick?.()}
            aria-label={`Log visit with ${formatDoctorName(doctor.name)}`}
            title="Log visit"
            style={{
              width: 48, height: 48, borderRadius: '0.75rem', background: '#EFF6FF', color: '#2563EB',
              border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 2, cursor: 'pointer',
            }}
          >
            <ClipboardList size={18} />
            <span style={{ fontSize: '0.625rem', fontWeight: 800, lineHeight: 1 }}>Log</span>
          </button>
          </div>
        )}
      </div>
    </div>
  )
}
