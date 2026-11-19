// src/components/command-center/utils.ts
import { toISTDateStr } from '@/lib/dates'

export function formatDoctorDate(dateStr?: string | null): string {
  if (!dateStr) return '—'
  // Timestamps are shown on the IST calendar day
  const cleanStr = toISTDateStr(dateStr) as string
  const parts = cleanStr.split('-')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  if (parts.length === 3) {
    const yr = parts[0]
    const mIdx = parseInt(parts[1], 10) - 1
    const day = parts[2].padStart(2, '0')
    const mon = months[mIdx] || parts[1]
    return `${day}-${mon}-${yr}`
  }
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return dateStr
  const day = String(d.getUTCDate()).padStart(2, '0')
  const mon = months[d.getUTCMonth()]
  const yr = d.getUTCFullYear()
  return `${day}-${mon}-${yr}`
}

// Compact Cr / L / k style. Implementations live in src/lib/format.ts.
export { formatINRCompact as formatIndianCurrencyCompact, formatIndianNumber } from '@/lib/format'
