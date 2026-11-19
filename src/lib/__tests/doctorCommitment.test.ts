import { describe, it, expect } from 'vitest'
import { getDoctorCommitmentInfo } from '../doctorCommitment'

describe('Doctor Commitment & Retention Classification Engine', () => {
  it('identifies active committed doctor with current month sales', () => {
    const doc = {
      converted_date: '2026-07-01',
      prescribing_status: null,
      behavior_notes: null
    }
    const sales = {
      currentMonthSales: 15000,
      pastSales: 30000,
      totalSales: 45000,
      lastSaleDate: '2026-09-15'
    }
    const info = getDoctorCommitmentInfo(doc, sales)
    expect(info.tier).toBe('committed')
    expect(info.isCommitted).toBe(true)
    expect(info.color).toBe('#EA580C') // Orange per Universal Committed Highlighting Invariant
    expect(info.badgeText).toBe('Committed')
  })

  it('identifies partially committed / lapsed doctor with past sales but 0 current month sales', () => {
    const doc = {
      converted_date: '2026-05-10',
      prescribing_status: null,
      behavior_notes: null
    }
    const sales = {
      currentMonthSales: 0,
      pastSales: 25000,
      totalSales: 25000,
      lastSaleDate: '2026-08-10'
    }
    const info = getDoctorCommitmentInfo(doc, sales)
    expect(info.tier).toBe('committed')
    expect(info.isCommitted).toBe(true)
    expect(info.color).toBe('#EA580C') // Orange per Universal Committed Highlighting Invariant
    expect(info.badgeText).toBe('Committed')
  })

  it('identifies uncommitted doctor when no conversion date and 0 sales', () => {
    const doc = {
      converted_date: null,
      prescribing_status: null,
      behavior_notes: null
    }
    const info = getDoctorCommitmentInfo(doc)
    expect(info.tier).toBe('uncommitted')
    expect(info.isUncommitted).toBe(true)
    expect(info.color).toBe('#0F172A') // Standard dark
  })

  // ── v1.33 prescribing_status field is now the source of truth ───────────────
  // behavior_notes [status_override:] tags are DEPRECATED and no longer read/written

  it('honors manual uncommitted override via prescribing_status field when converted_date is null', () => {
    const doc = {
      converted_date: null,
      prescribing_status: 'uncommitted',
      behavior_notes: 'Doctor reads journals. Plays cricket.' // real behavioral note, no audit tags
    }
    const info = getDoctorCommitmentInfo(doc)
    expect(info.tier).toBe('uncommitted')
    expect(info.isUncommitted).toBe(true)
  })

  it('honors explicit partial override via prescribing_status field (v1.33+)', () => {
    const doc = {
      converted_date: '2026-05-10',
      prescribing_status: 'partially_committed',
      behavior_notes: null
    }
    const info = getDoctorCommitmentInfo(doc)
    expect(info.tier).toBe('partially_committed')
    expect(info.color).toBe('#EA580C')
  })

  it('ignores legacy behavior_notes [status_override:] tags (deprecated in v1.33)', () => {
    // Old notes with audit tags should NOT affect tier classification anymore
    // prescribing_status=null + converted_date set → system classifies as committed
    const doc = {
      converted_date: '2026-05-10',
      prescribing_status: null,
      behavior_notes: 'Doctor regular prescriber.\n[status_override:uncommitted][2026-09-18] Marked as Uncommitted'
    }
    const sales = { currentMonthSales: 10000, pastSales: 0, totalSales: 10000, lastSaleDate: '2026-09-15' }
    const info = getDoctorCommitmentInfo(doc, sales)
    // Since prescribing_status is null and converted_date is set with active sales → 'committed'
    expect(info.tier).toBe('committed')
  })
})
