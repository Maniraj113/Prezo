// src/lib/__tests/format-and-pagination.test.ts
import { describe, it, expect } from 'vitest'
import { formatINR, formatINRCompact, formatINRLakhs, formatIndianNumber } from '../format'
import { getPageRange } from '@/components/ui/Pagination'

describe('Indian currency formatters', () => {
  it('formats exact rupees with Indian grouping', () => {
    expect(formatINR(125000)).toBe('₹1,25,000')
    expect(formatINR(NaN)).toBe('₹0')
  })

  it('formats compact rupees', () => {
    expect(formatINRCompact(25000000)).toBe('₹2.50 Cr')
    expect(formatINRCompact(125000)).toBe('₹1.25L')
    expect(formatINRCompact(4500)).toBe('₹4.5k')
    expect(formatINRCompact(950)).toBe('₹950')
  })

  it('formats lakhs with optional exact value', () => {
    expect(formatINRLakhs(125000)).toBe('₹1.25L')
    expect(formatINRLakhs(125000, true)).toBe('₹1.25L (₹1,25,000)')
    expect(formatIndianNumber(1234567)).toBe('12,34,567')
  })
})

describe('Pagination range math', () => {
  it('reports "Showing X to Y of Z" bounds', () => {
    expect(getPageRange(1, 10, 25)).toEqual({ totalPages: 3, safePage: 1, start: 1, end: 10 })
    expect(getPageRange(3, 10, 25)).toEqual({ totalPages: 3, safePage: 3, start: 21, end: 25 })
  })

  it('clamps out-of-range pages and handles empty lists', () => {
    expect(getPageRange(9, 10, 25).safePage).toBe(3)
    expect(getPageRange(0, 10, 25).safePage).toBe(1)
    expect(getPageRange(1, 10, 0)).toEqual({ totalPages: 1, safePage: 1, start: 0, end: 0 })
  })
})
