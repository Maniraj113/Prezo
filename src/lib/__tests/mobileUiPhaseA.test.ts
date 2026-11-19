import { describe, it, expect } from 'vitest'
import { formatPersonName, formatPlace, formatDate, formatDateTime } from '../utils'

describe('Phase A Format Helpers (G-03 & G-04)', () => {
  describe('formatPersonName (G-03)', () => {
    it('normalizes ALL-CAPS doctor names with Dr. prefix into Title Case', () => {
      expect(formatPersonName('DR. SENTHIL NATHAN')).toBe('Dr. Senthil Nathan')
      expect(formatPersonName('DR RAJESH KUMAR')).toBe('Dr. Rajesh Kumar')
    })

    it('preserves initials such as A. Kumar or A.K. Sharma', () => {
      expect(formatPersonName('DR. A. KUMAR')).toBe('Dr. A. Kumar')
      expect(formatPersonName('DR. K.S. MANIAN')).toBe('Dr. K.S. Manian')
    })

    it('handles single names and preserves doctor prefix', () => {
      expect(formatPersonName('DR. ANITHA')).toBe('Dr. Anitha')
      expect(formatPersonName('ANITHA')).toBe('Anitha')
    })

    it('handles hyphens in names gracefully', () => {
      expect(formatPersonName('DR. JEAN-LUC PICARD')).toBe('Dr. Jean-Luc Picard')
    })

    it('returns empty string for null/undefined/empty input', () => {
      expect(formatPersonName(null)).toBe('')
      expect(formatPersonName(undefined)).toBe('')
      expect(formatPersonName('')).toBe('')
    })
  })

  describe('formatPlace (G-03)', () => {
    it('de-duplicates area and city when they are the same', () => {
      expect(formatPlace('Chennai', 'Chennai')).toBe('Chennai')
      expect(formatPlace('TIRUNELVELI', 'tirunelveli')).toBe('Tirunelveli')
      expect(formatPlace('MADURAI', 'Madurai')).toBe('Madurai')
    })

    it('joins distinct area and city in Title Case', () => {
      expect(formatPlace('ANNA NAGAR', 'CHENNAI')).toBe('Anna Nagar, Chennai')
      expect(formatPlace('palayamkottai', 'tirunelveli')).toBe('Palayamkottai, Tirunelveli')
    })

    it('handles only area or only city gracefully', () => {
      expect(formatPlace('Anna Nagar', null)).toBe('Anna Nagar')
      expect(formatPlace(null, 'Chennai')).toBe('Chennai')
      expect(formatPlace('', 'Madurai')).toBe('Madurai')
      expect(formatPlace(null, null)).toBe('')
    })
  })

  describe('formatDate (G-04)', () => {
    it('formats ISO dates as "Day Date Mon" (e.g. Mon 2 Nov)', () => {
      // 2026-11-02 is Monday, Nov 2, 2026
      const res = formatDate('2026-11-02')
      expect(res).toContain('Nov')
      expect(res).toContain('2')
    })

    it('returns "Never" when input is null or empty', () => {
      expect(formatDate(null)).toBe('Never')
      expect(formatDate('')).toBe('Never')
    })
  })

  describe('formatDateTime (G-04)', () => {
    it('formats date and time as "Date Mon, time" (e.g. 22 Oct, 8:31 pm)', () => {
      const res = formatDateTime('2026-10-22T20:31:00+05:30')
      expect(res).toContain('Oct')
      expect(res).toContain('22')
      expect(res).toContain('pm')
    })

    it('returns "Never" for null input', () => {
      expect(formatDateTime(null)).toBe('Never')
    })
  })
})
