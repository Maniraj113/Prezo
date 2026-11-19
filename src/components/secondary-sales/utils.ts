// src/components/secondary-sales/utils.ts

// Implementations live in src/lib/format.ts (exact-rupee style here).
export {
  formatINR as formatIndianCurrency,
  formatINRLakhs as formatIndianLakhs,
  formatIndianNumber,
} from '@/lib/format'

export function formatMonthLabel(monthKey: string): string {
  if (!monthKey) return ''
  if (monthKey.toLowerCase() === 'all') return 'All Time (Consolidated)'
  const [year, month] = monthKey.split('-')
  if (!year || !month) return monthKey
  const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1)
  return isNaN(date.getTime()) ? monthKey : date.toLocaleString('en-US', { month: 'short', year: 'numeric' })
}
