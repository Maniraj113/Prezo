// src/lib/doctorReasonChips.ts
/**
 * D-02: Reason Chips Computation Engine
 * Computes actionable contextual reason chips on the client/server using existing batch-loaded data.
 * Zero per-row queries.
 * 
 * Rules:
 * 1. "Promised, not billed" -> Committed doctor with ₹0 secondary sales in the last 30 days.
 * 2. "Overdue N d" -> Days since last visit exceeds the overdue threshold.
 * 3. "Focus" -> Doctor marked with classification 'focus'.
 */

import { classificationWeight, getOverdueDays, getVisitCadenceDays } from './config/tenant'
import { daysSince } from './utils'

export interface DoctorReasonChipInput {
  isCommitted: boolean
  billedInLast30Days: boolean
  lastVisitDate?: string | null
  daysSinceLastVisit?: number | null
  classification?: string | null
  tenantId?: string | null
}

export interface ReasonChip {
  id: string
  label: string
  type: 'overdue' | 'focus'
  bg: string
  color: string
  border: string
}

/** From tenant settings (overdueDays); the database functions receive the same value. */
export const OVERDUE_THRESHOLD_DAYS = getOverdueDays()

/** Whole IST calendar days from `fromISO` (timestamp or 'YYYY-MM-DD') to `todayIST` ('YYYY-MM-DD'). */
function istDaysBetween(fromISO: string, todayIST: string): number {
  const from = fromISO.length === 10
    ? fromISO
    : new Date(Date.parse(fromISO) + 5.5 * 3600 * 1000).toISOString().slice(0, 10)
  return Math.round((Date.parse(`${todayIST}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)
}

export type OverdueInfo = {
  /** Days since the last visit (or since the doctor was added, when never visited); null if unknown */
  daysSince: number | null
  /** True when daysSince > OVERDUE_THRESHOLD_DAYS */
  isOverdue: boolean
  /** Days beyond the threshold (what the "Overdue Nd" badge shows); 0 when not overdue */
  overdueBy: number
  neverVisited: boolean
}

/**
 * THE overdue rule, used by every count, list, filter and badge:
 * a doctor is overdue when the last visit (by anyone) was more than 15 days ago;
 * a doctor never visited is overdue once they were added more than 15 days ago.
 * Follow-up / planned dates do NOT count as visits.
 */
export function getOverdueInfo(
  lastVisitISO: string | null | undefined,
  createdAtISO: string | null | undefined,
  todayIST: string
): OverdueInfo {
  const reference = lastVisitISO || createdAtISO || null
  if (!reference) return { daysSince: null, isOverdue: false, overdueBy: 0, neverVisited: !lastVisitISO }
  const daysSince = istDaysBetween(reference, todayIST)
  const isOverdue = daysSince > OVERDUE_THRESHOLD_DAYS
  return { daysSince, isOverdue, overdueBy: isOverdue ? daysSince - OVERDUE_THRESHOLD_DAYS : 0, neverVisited: !lastVisitISO }
}

export function getClassificationBadge(classification?: string | null): {
  letter: 'F' | 'C' | 'N'
  label: string
  color: string
  bg: string
  border: string
} {
  const c = (classification || '').toLowerCase().trim()
  if (c === 'focus') {
    return { letter: 'F', label: 'Focus', color: '#1D4ED8', bg: '#EFF6FF', border: '#BFDBFE' }
  }
  if (c === 'core') {
    return { letter: 'C', label: 'Core', color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' }
  }
  return { letter: 'N', label: 'Non-prescriber', color: '#64748B', bg: '#F8FAFC', border: '#E2E8F0' }
}

export function computeReasonChips(input: DoctorReasonChipInput): ReasonChip[] {
  const chips: ReasonChip[] = []

  // 1. "Overdue N d" - strictly more than 15 days
  const days = input.daysSinceLastVisit !== undefined
    ? input.daysSinceLastVisit
    : daysSince(input.lastVisitDate ?? null)

  if (days !== null && days > OVERDUE_THRESHOLD_DAYS) {
    const overdueDays = days - OVERDUE_THRESHOLD_DAYS
    chips.push({
      id: 'overdue',
      label: `Overdue ${overdueDays}d`,
      type: 'overdue',
      bg: '#FEF2F2',
      color: '#B91C1C',
      border: '#FECACA'
    })
  }

  return chips
}

/**
 * D-05: Default sort comparator "Needs attention":
 * 1. Promised-not-billed first (committed with ₹0 recent sales)
 * 2. Overdue doctors next (largest overdue days first)
 * 3. Classification next (focus -> core -> non_prescriber)
 * 4. Name alphabetical as tie-breaker
 */
export interface DoctorAttentionSortItem {
  id: string
  name: string
  classification?: string | null
  isCommitted: boolean
  billedInLast30Days: boolean
  daysSinceLastVisit?: number | null
  cadence: number
}

export function sortDoctorsByNeedsAttention(
  a: DoctorAttentionSortItem,
  b: DoctorAttentionSortItem
): number {
  // 1. Promised, not billed first
  const aPromised = a.isCommitted && !a.billedInLast30Days
  const bPromised = b.isCommitted && !b.billedInLast30Days
  if (aPromised && !bPromised) return -1
  if (!aPromised && bPromised) return 1

  // 2. Overdue (largest days overdue first)
  const aOverdue = Math.max(0, (a.daysSinceLastVisit ?? 0) - a.cadence)
  const bOverdue = Math.max(0, (b.daysSinceLastVisit ?? 0) - b.cadence)
  if (aOverdue !== bOverdue) {
    return bOverdue - aOverdue // largest overdue first
  }

  // 3. Classification (focus before core before non_prescriber)
  const aW = classificationWeight(a.classification)
  const bW = classificationWeight(b.classification)
  if (aW !== bW) return aW - bW

  // 4. Alphabetical tie-breaker
  return a.name.localeCompare(b.name)
}

/**
 * P-01: Suggests up to maxCount (default 10) doctors to plan:
 * 1. Promised-not-billed first
 * 2. Overdue visits next (largest overdue days first)
 * 3. Focus classification
 * 4. Doctors located in the same area as the primary doctor
 */
export function suggestPlanDoctors<T extends {
  id: string
  name: string
  classification?: string | null
  converted_date?: string | null
  prescribing_status?: string | null
  area?: string | null
  city?: string | null
}>(
  availableDoctors: T[],
  lastVisitMap: Map<string, { lastVisitDate?: string | null; daysSince?: number | null; billedInLast30Days?: boolean; cadenceNeed?: number }> = new Map(),
  maxCount = 10
): T[] {
  if (availableDoctors.length <= maxCount) {
    return [...availableDoctors]
  }

  // Pre-calculate ranking criteria
  const ranked = availableDoctors.map(doc => {
    const meta = lastVisitMap.get(doc.id)
    const isCommitted = Boolean(doc.converted_date || doc.prescribing_status === 'committed')
    const billedIn30 = meta?.billedInLast30Days ?? false
    const days = meta?.daysSince ?? null
    const cadence = getVisitCadenceDays(doc.classification)
    const overdueDays = days !== null && days > cadence ? days - cadence : 0
    const isFocus = (doc.classification || '').toLowerCase() === 'focus'
    // Visits still owed this month under the monthly visit rule (rep ≥2, AM ≥1, DM ≥1)
    const cadenceNeed = meta?.cadenceNeed ?? 0

    return {
      doc,
      cadenceNeed,
      isPromisedNotBilled: isCommitted && !billedIn30,
      overdueDays,
      isFocus,
      weight: classificationWeight(doc.classification),
      area: (doc.area || doc.city || '').toLowerCase().trim()
    }
  })

  // Sort by planning order
  ranked.sort((a, b) => {
    // 1. Promised-not-billed
    if (a.isPromisedNotBilled && !b.isPromisedNotBilled) return -1
    if (!a.isPromisedNotBilled && b.isPromisedNotBilled) return 1

    // 2. Behind on this month's visit rule (more visits owed first)
    if (a.cadenceNeed !== b.cadenceNeed) return b.cadenceNeed - a.cadenceNeed

    // 3. Overdue (descending)
    if (a.overdueDays !== b.overdueDays) return b.overdueDays - a.overdueDays

    // 4. Focus
    if (a.isFocus && !b.isFocus) return -1
    if (!a.isFocus && b.isFocus) return 1

    // 5. Classification (focus, core, non_prescriber)
    if (a.weight !== b.weight) return a.weight - b.weight

    return a.doc.name.localeCompare(b.doc.name)
  })

  const topPick = ranked[0]
  const clusterArea = topPick?.area

  const selected: T[] = []
  const usedIds = new Set<string>()

  // First pass: add high priority items (promised-not-billed, behind visit rule, overdue, focus)
  for (const item of ranked) {
    if (selected.length >= maxCount) break
    if (item.isPromisedNotBilled || item.cadenceNeed > 0 || item.overdueDays > 0 || item.isFocus) {
      selected.push(item.doc)
      usedIds.add(item.doc.id)
    }
  }

  // Second pass: fill remaining slots with doctors in the same area as clusterArea
  if (selected.length < maxCount && clusterArea) {
    for (const item of ranked) {
      if (selected.length >= maxCount) break
      if (!usedIds.has(item.doc.id) && item.area === clusterArea) {
        selected.push(item.doc)
        usedIds.add(item.doc.id)
      }
    }
  }

  // Third pass: fill any remaining slots with highest remaining ranked doctors
  if (selected.length < maxCount) {
    for (const item of ranked) {
      if (selected.length >= maxCount) break
      if (!usedIds.has(item.doc.id)) {
        selected.push(item.doc)
        usedIds.add(item.doc.id)
      }
    }
  }

  return selected
}

