// src/components/dashboard/trendConfig.ts
// Shared types and constants for CEO visit trends

export type DailyRepCount = {
  rep_id: string
  visit_day: string
  visit_count: number
  committed_count: number
}

/** Number of past Monday–Sunday weeks (besides the current one) the trend chart can show. */
export const TREND_WEEKS_BACK = 7

export function getDivisionColor(division: string): { bg: string; text: string; gradient: string } {
  const d = (division || '').toLowerCase()
  if (d.includes('beta')) {
    return { bg: '#3B6FFF', text: '#2563EB', gradient: 'linear-gradient(to top, #3B6FFF, #6366F1)' }
  }
  if (d.includes('alpha')) {
    return { bg: '#10B981', text: '#059669', gradient: 'linear-gradient(to top, #10B981, #34D399)' }
  }
  if (d.includes('kerala')) {
    return { bg: '#8B5CF6', text: '#7C3AED', gradient: 'linear-gradient(to top, #8B5CF6, #A78BFA)' }
  }
  if (d.includes('karnataka')) {
    return { bg: '#0D9488', text: '#0F766E', gradient: 'linear-gradient(to top, #0D9488, #2DD4BF)' }
  }
  return { bg: '#F59E0B', text: '#D97706', gradient: 'linear-gradient(to top, #F59E0B, #FBBF24)' }
}

