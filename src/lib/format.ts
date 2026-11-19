// src/lib/format.ts
// Shared Indian number / currency formatters (single source of truth).
// Two different "currency" styles exist in the UI and must not be confused:
//   formatINR(125000)        → '₹1,25,000'   (exact rupees)
//   formatINRCompact(125000) → '₹1.25L'      (compact Cr / L / k)

function isBlank(n: number | null | undefined): boolean {
  return n === undefined || n === null || Number.isNaN(n)
}

/** Exact rupees with Indian digit grouping, no decimals: ₹1,25,000 */
export function formatINR(amount: number): string {
  if (isBlank(amount)) return '₹0'
  return '₹' + amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })
}

/** Compact rupees: ₹1.25 Cr / ₹1.25L / ₹4.5k / ₹950 */
export function formatINRCompact(amount: number): string {
  if (isBlank(amount)) return '₹0'
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`
  return `₹${amount.toLocaleString('en-IN')}`
}

/** Always in lakhs: ₹1.25L, optionally followed by the exact rupees. */
export function formatINRLakhs(amount: number, withExactRupees: boolean = false): string {
  if (isBlank(amount)) return '₹0.00L'
  const lakhsStr = `₹${(amount / 100000).toFixed(2)}L`
  if (withExactRupees && amount > 0) {
    return `${lakhsStr} (₹${Math.round(amount).toLocaleString('en-IN')})`
  }
  return lakhsStr
}

/** Plain number with Indian digit grouping: 1,25,000 */
export function formatIndianNumber(num: number): string {
  if (isBlank(num)) return '0'
  return num.toLocaleString('en-IN')
}
