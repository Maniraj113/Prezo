// src/lib/doctorCommitment.ts
/**
 * Unified Doctor Commitment & Retention Classification Engine
 * 
 * 3-Tier Color Rules:
 * 1. Committed (Active) -> Green (#16A34A)
 *    Doctor agreed to prescribe AND has logged sales in the current/active month.
 * 
 * 2. Partially Committed (Lapsed / Alternate / Due) -> Orange (#EA580C)
 *    Doctor agreed to prescribe, generated past sales, but has Rs 0 in the current month (or promised next month).
 * 
 * 3. Uncommitted -> Standard Dark (#0F172A / #0D1117)
 *    Either never committed, or committed on paper with Rs 0 lifetime sales.
 */

export type DoctorCommitmentTier = 'committed' | 'partially_committed' | 'uncommitted'

export interface DoctorCommitmentInfo {
  tier: DoctorCommitmentTier
  color: string
  badgeBg: string
  badgeBorder: string
  badgeTextColor: string
  badgeText: string
  isCommitted: boolean
  isPartiallyCommitted: boolean
  isUncommitted: boolean
}

export interface DoctorSalesSummary {
  currentMonthSales?: number
  pastSales?: number
  totalSales?: number
  lastSaleDate?: string | null
}

/**
 * Classify a doctor's commitment state.
 * If manual_commitment_tier is present on the doctor (e.g. overridden by Rep/Manager), it takes precedence.
 * Otherwise, it calculates automatically from converted_date and sales logs.
 */
export function getDoctorCommitmentInfo(
  doctor: {
    converted_date?: string | null
    prescribing_status?: string | null
    behavior_notes?: string | null // kept for display in behavior tab; not used for tier classification
  } | null | undefined,
  salesSummary?: DoctorSalesSummary
): DoctorCommitmentInfo {
  if (!doctor) {
    return {
      tier: 'uncommitted',
      color: '#0F172A',
      badgeBg: '#F1F5F9',
      badgeBorder: '#CBD5E1',
      badgeTextColor: '#475569',
      badgeText: 'Uncommitted',
      isCommitted: false,
      isPartiallyCommitted: false,
      isUncommitted: true
    }
  }

  const hasConvertedDate = Boolean(doctor.converted_date && doctor.converted_date.trim() !== '')

  // 1. Check explicit manual override via prescribing_status field
  const manualTier = doctor.prescribing_status as DoctorCommitmentTier | undefined

  if (manualTier === 'committed' || hasConvertedDate) {
    if (manualTier === 'partially_committed') {
      return {
        tier: 'partially_committed',
        color: '#EA580C',
        badgeBg: '#FFF7ED',
        badgeBorder: '#EA580C',
        badgeTextColor: '#C2410C',
        badgeText: 'Partial',
        isCommitted: false,
        isPartiallyCommitted: true,
        isUncommitted: false
      }
    }

    return {
      tier: 'committed',
      color: '#EA580C',
      badgeBg: '#FFF7ED',
      badgeBorder: '#EA580C',
      badgeTextColor: '#C2410C',
      badgeText: 'Committed',
      isCommitted: true,
      isPartiallyCommitted: false,
      isUncommitted: false
    }
  }

  if (manualTier === 'partially_committed') {
    return {
      tier: 'partially_committed',
      color: '#EA580C',
      badgeBg: '#FFF7ED',
      badgeBorder: '#EA580C',
      badgeTextColor: '#C2410C',
      badgeText: 'Partial',
      isCommitted: false,
      isPartiallyCommitted: true,
      isUncommitted: false
    }
  }

  if (manualTier === 'uncommitted') {
    return {
      tier: 'uncommitted',
      color: '#0F172A',
      badgeBg: '#F1F5F9',
      badgeBorder: '#CBD5E1',
      badgeTextColor: '#475569',
      badgeText: 'Uncommitted',
      isCommitted: false,
      isPartiallyCommitted: false,
      isUncommitted: true
    }
  }

  // If no converted_date and no active sales, doctor is uncommitted
  if (!salesSummary || (salesSummary.totalSales || 0) <= 0) {
    return {
      tier: 'uncommitted',
      color: '#0F172A',
      badgeBg: '#F1F5F9',
      badgeBorder: '#CBD5E1',
      badgeTextColor: '#475569',
      badgeText: 'Uncommitted',
      isCommitted: false,
      isPartiallyCommitted: false,
      isUncommitted: true
    }
  }

  const currentMonthSales = salesSummary.currentMonthSales || 0
  const totalSales = salesSummary.totalSales || 0

  // Automated evaluation based on chemist sales
  if (currentMonthSales > 0 || totalSales > 0) {
    return {
      tier: 'committed',
      color: '#EA580C',
      badgeBg: '#FFF7ED',
      badgeBorder: '#EA580C',
      badgeTextColor: '#C2410C',
      badgeText: 'Committed',
      isCommitted: true,
      isPartiallyCommitted: false,
      isUncommitted: false
    }
  }

  // Default fallback
  return {
    tier: 'uncommitted',
    color: '#0F172A',
    badgeBg: '#F1F5F9',
    badgeBorder: '#CBD5E1',
    badgeTextColor: '#475569',
    badgeText: 'Uncommitted',
    isCommitted: false,
    isPartiallyCommitted: false,
    isUncommitted: true
  }
}

/**
 * The ONE rule for "committed doctor", used for the orange name everywhere (lists, tables, calendar, planner):
 * a commitment date, or committed / partially committed status. A non-prescriber is never committed.
 */
export function isCommittedDoctor(d: {
  classification?: string | null
  converted_date?: string | null
  prescribing_status?: string | null
}): boolean {
  if ((d.classification || '').toLowerCase() === 'non_prescriber') return false
  return Boolean(
    (d.converted_date && d.converted_date.trim() !== '') ||
    d.prescribing_status === 'committed' ||
    d.prescribing_status === 'partially_committed'
  )
}
