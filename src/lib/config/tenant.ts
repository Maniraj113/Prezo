// src/lib/config/tenant.ts
/**
 * Enterprise Multi-Tenant Configuration Engine
 * Centralizes all tenant-specific business rules, divisions, targets, and branding.
 * Eliminates hardcoded customer names, division literals, and arbitrary constants.
 */

import { istDayStart } from '@/lib/dates'

export interface TenantBranding {
  name: string
  slug: string
  primaryColor: string
  secondaryColor?: string
  logoUrl?: string | null
  appTitle: string
}

export interface TenantLabels {
  doctorTerm: string
  doctorsTerm: string
  hqTerm: string
  hqsTerm: string
}

export interface TenantSettingsConfig {
  divisions: string[]
  defaultDivision: string
  dailyVisitTarget: number
  monthlyVisitTarget: number
  /** A doctor is overdue when the last visit (by anyone) was more than this many days ago */
  overdueDays?: number
  /** Monthly sales target per rep (Home sales ring), in currency units */
  monthlySalesTarget?: number
  /**
   * Core brands per division (secondary sales "Core vs Non-core"). Keys are division names
   * (any case); values are product names, compared without spaces or symbols.
   * Divisions not listed use the product's own category / notes.
   */
  coreProducts?: Record<string, string[]>
  /** Planner overdue threshold (days since last visit) per doctor classification */
  visitCadenceDays?: {
    focus: number
    core: number
    non_prescriber: number
  }
  /**
   * Commitments count (points, "newly committed") only from this IST date ('YYYY-MM-DD').
   * Set it to the go-live date: older converted dates (e.g. imported doctors) are ignored.
   */
  commitmentsCountFrom?: string
  /**
   * Leaderboard points (visits, daily-target days, newly committed doctors) count only
   * from this IST date ('YYYY-MM-DD'). Set to restart everyone's points.
   */
  pointsCountFrom?: string
  /** Gamification points (Home card, leaderboard) */
  gamificationPoints?: { visit: number; dailyTargetBonus: number; doctorCommitted: number }
  /** ISO weekdays that are working days (1 = Monday … 7 = Sunday); streak and pace use these */
  workingDays?: number[]
  /** Minimum visits per doctor per month by role (thumb rule) */
  visitCadenceTargets?: {
    rep: number
    area_manager: number
    division_manager: number
  }
  currencySymbol: string
  currencyCode: string
  timezone: string
  labels: TenantLabels
  features: {
    secondarySales: boolean
    aiBriefing: boolean
    commandCenter: boolean
    doctorCommitment: boolean
  }
}

export interface TenantFullConfig {
  id: string
  branding: TenantBranding
  settings: TenantSettingsConfig
}

export const DEFAULT_TENANT_ID = 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'

/**
 * Standard Default Configuration (Backward-compatible with Meu Amor)
 */
export const DEFAULT_TENANT_CONFIG: TenantFullConfig = {
  id: DEFAULT_TENANT_ID,
  branding: {
    name: 'Meu Amor',
    slug: 'meu-amor',
    primaryColor: '#3B6FFF',
    secondaryColor: '#EA580C',
    appTitle: 'Meu Amor - Field Intelligence System'
  },
  settings: {
    divisions: ['Beta', 'Alpha', 'Kerala', 'Karnataka'],
    defaultDivision: 'Beta',
    dailyVisitTarget: 10,
    monthlyVisitTarget: 250,
    overdueDays: 15,
    monthlySalesTarget: 250000,
    coreProducts: {
      Alpha: ['3DFORTCM', 'AGOGGOD', 'ALTAMOXXDUO625', 'BAMBAST', 'BONESALIC', 'EQUTRIXXPV', 'GABATRIXX', 'TONLIVTAB',
        'CISSWALK', 'GONZYMES', 'NEFROTRIXX', 'NEUROTIDELC', 'NEUROTIDEOD', 'NEUROTIDENP', 'TENDOTRIX', 'MAAYAM'],
      Beta: ['3DFORTEDROPS', '3DFORTESYRUP', 'KALFD', 'REJUMINSDROPS', 'REJUMINSSY', 'REJUMINSSYRUP', 'FSAFSOFTGEL', 'REKOUNT', 'REKOUNTF'],
    },
    visitCadenceDays: {
      focus: 14,
      core: 21,
      non_prescriber: 30
    },
    workingDays: [1, 2, 3, 4, 5],
    gamificationPoints: { visit: 5, dailyTargetBonus: 25, doctorCommitted: 50 },
    commitmentsCountFrom: '2026-11-03',
    pointsCountFrom: '2026-11-09',
    visitCadenceTargets: {
      rep: 2,
      area_manager: 1,
      division_manager: 1
    },
    currencySymbol: '₹',
    currencyCode: 'INR',
    timezone: 'Asia/Kolkata',
    labels: {
      doctorTerm: 'Doctor',
      doctorsTerm: 'Doctors',
      hqTerm: 'Headquarters',
      hqsTerm: 'Headquarters'
    },
    features: {
      secondarySales: true,
      aiBriefing: true,
      commandCenter: true,
      doctorCommitment: true
    }
  }
}

/**
 * Memory cache of tenant configurations to avoid redundant DB roundtrips.
 */
const tenantConfigCache = new Map<string, TenantFullConfig>()

/**
 * Resolves full tenant configuration by tenantId or returns default.
 */
export function getTenantConfig(tenantId?: string | null): TenantFullConfig {
  if (!tenantId) {
    return DEFAULT_TENANT_CONFIG
  }
  const cached = tenantConfigCache.get(tenantId)
  if (cached) {
    return cached
  }
  return DEFAULT_TENANT_CONFIG
}

/**
 * Get active division list for a tenant.
 */
export function getTenantDivisions(tenantId?: string | null): string[] {
  return getTenantConfig(tenantId).settings.divisions
}

/**
 * Get the default division for a tenant.
 */
export function getDefaultDivision(tenantId?: string | null): string {
  return getTenantConfig(tenantId).settings.defaultDivision
}

/**
 * Validates if a division string belongs to the tenant.
 */
export function isValidDivision(division: string, tenantId?: string | null): boolean {
  if (!division) return false
  const divisions = getTenantDivisions(tenantId)
  return divisions.some(d => d.toLowerCase() === division.trim().toLowerCase())
}

/** Default planner overdue threshold per classification */
export const DEFAULT_CLASSIFICATION_CADENCE_DAYS = { focus: 14, core: 21, non_prescriber: 30 } as const

/**
 * Planner overdue threshold (in days) for a doctor classification.
 * Default: focus 14 days, core 21 days, non_prescriber 30 days.
 */
export function getVisitCadenceDays(classification: string | null | undefined, tenantId?: string | null): number {
  const c = (classification || 'non_prescriber').toLowerCase().trim()
  const cadences = getTenantConfig(tenantId).settings.visitCadenceDays || DEFAULT_CLASSIFICATION_CADENCE_DAYS
  return (cadences as Record<string, number>)[c] ?? DEFAULT_CLASSIFICATION_CADENCE_DAYS.non_prescriber
}

/** Planner order of classifications: focus first, then core, then non_prescriber */
export function classificationWeight(classification: string | null | undefined): number {
  const c = (classification || '').toLowerCase().trim()
  return c === 'focus' ? 1 : c === 'core' ? 2 : 3
}

/**
 * Get the daily visit target for reps.
 */
export function getDailyVisitTarget(tenantId?: string | null): number {
  return getTenantConfig(tenantId).settings.dailyVisitTarget
}

/**
 * Get currency symbol for financial values.
 */
export function getCurrencySymbol(tenantId?: string | null): string {
  return getTenantConfig(tenantId).settings.currencySymbol
}

/**
 * Register or update tenant configuration in memory cache.
 */
export function registerTenantConfig(tenant: TenantFullConfig) {
  tenantConfigCache.set(tenant.id, tenant)
  if (tenant.branding.slug) {
    tenantConfigCache.set(tenant.branding.slug, tenant)
  }
}

/**
 * Get tenant branding tokens.
 */
export function getTenantBranding(tenantId?: string | null): TenantBranding {
  return getTenantConfig(tenantId).branding
}

/**
 * Safely resolves tenant ID, falling back to DEFAULT_TENANT_ID.
 */
export function getTenantId(profile?: { tenant_id?: string | null } | null): string {
  return profile?.tenant_id || DEFAULT_TENANT_ID
}

/**
 * Working weekdays for the tenant (ISO: 1 = Monday … 7 = Sunday). Default Monday–Friday.
 */
export function getWorkingDays(tenantId?: string | null): number[] {
  return getTenantConfig(tenantId).settings.workingDays ?? [1, 2, 3, 4, 5]
}

/** Points for the leaderboard: per visit, bonus per day the daily visit target is reached, per newly committed doctor. */
export function getGamificationPoints(tenantId?: string | null): { visit: number; dailyTargetBonus: number; doctorCommitted: number } {
  return getTenantConfig(tenantId).settings.gamificationPoints ?? { visit: 5, dailyTargetBonus: 25, doctorCommitted: 50 }
}

/**
 * Date range in which a doctor's converted_date counts as "newly committed" for a period:
 * the period, but never before the tenant's commitmentsCountFrom (go-live) date.
 * Returns null when the whole period is before go-live.
 */
export function newlyCommittedRange(
  periodStart: string,
  periodEnd: string,
  tenantId?: string | null
): { start: string; end: string } | null {
  const from = getTenantConfig(tenantId).settings.commitmentsCountFrom
  const start = from && from > periodStart ? from : periodStart
  return start > periodEnd ? null : { start, end: periodEnd }
}

/**
 * Window in which leaderboard points count for a period: the period, but never before
 * the tenant's pointsCountFrom date. Returns null when the whole period is before it.
 */
export function pointsRange(
  period: { startDate: string; endDate: string; startISO: string; endISO: string },
  tenantId?: string | null
): { startDate: string; endDate: string; startISO: string; endISO: string } | null {
  const from = getTenantConfig(tenantId).settings.pointsCountFrom
  if (!from || from <= period.startDate) return { ...period }
  if (from > period.endDate) return null
  return { startDate: from, endDate: period.endDate, startISO: istDayStart(from), endISO: period.endISO }
}

/** Days without a visit after which a doctor is overdue (one rule for every screen). */
export function getOverdueDays(tenantId?: string | null): number {
  return getTenantConfig(tenantId).settings.overdueDays ?? 15
}

/** Monthly sales target per rep (Home sales ring). */
export function getMonthlySalesTarget(tenantId?: string | null): number {
  return getTenantConfig(tenantId).settings.monthlySalesTarget ?? 250000
}

const normalizeProduct = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Is this product a core brand of the division? Uses settings.coreProducts for the
 * division (any case); divisions without a list fall back to the product's own flag.
 */
export function isCoreProduct(division: string | null | undefined, productName: string, fallback = false, tenantId?: string | null): boolean {
  const lists = getTenantConfig(tenantId).settings.coreProducts || {}
  const key = Object.keys(lists).find(k => k.toLowerCase() === (division || '').trim().toLowerCase())
  if (!key) return fallback
  return lists[key].some(p => normalizeProduct(p) === normalizeProduct(productName))
}
