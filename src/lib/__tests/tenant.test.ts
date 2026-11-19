// src/lib/__tests/tenant.test.ts
import { describe, it, expect } from 'vitest'
import { DEFAULT_TENANT_CONFIG, getTenantDivisions, getDefaultDivision, isValidDivision, getDailyVisitTarget, getCurrencySymbol, registerTenantConfig } from '../config/tenant'

describe('Universal Tenant Configuration Suite (TEN-02)', () => {
  it('resolves default tenant configuration correctly', () => {
    expect(DEFAULT_TENANT_CONFIG).toBeDefined()
    expect(DEFAULT_TENANT_CONFIG.branding.slug).toBe('meu-amor')
    expect(DEFAULT_TENANT_CONFIG.branding.name).toBe('Meu Amor')
    expect(DEFAULT_TENANT_CONFIG.settings.defaultDivision).toBe('Beta')
  })

  it('provides dynamic divisions without hardcoding', () => {
    const divisions = getTenantDivisions()
    expect(Array.isArray(divisions)).toBe(true)
    expect(divisions).toContain('Beta')
    expect(divisions).toContain('Alpha')
    expect(divisions.length).toBeGreaterThanOrEqual(2)
  })

  it('correctly validates tenant division names case-insensitively', () => {
    expect(isValidDivision('Beta')).toBe(true)
    expect(isValidDivision('beta')).toBe(true)
    expect(isValidDivision('BETA')).toBe(true)
    expect(isValidDivision('Alpha')).toBe(true)
    expect(isValidDivision('ALPHA')).toBe(true)
    expect(isValidDivision('NonExistentDivision123')).toBe(false)
  })

  it('provides daily visit target with fallback', () => {
    const target = getDailyVisitTarget()
    expect(typeof target).toBe('number')
    expect(target).toBe(10)
  })

  it('resolves currency symbol and default division', () => {
    expect(getCurrencySymbol()).toBe('₹')
    expect(getDefaultDivision()).toBe('Beta')
  })

  it('supports registering new tenant configuration at runtime', () => {
    registerTenantConfig({
      id: 'tenant-test-pharm',
      branding: {
        name: 'PharmaCore India',
        slug: 'pharmacore',
        primaryColor: '#10B981',
        appTitle: 'PharmaCore Intelligence'
      },
      settings: {
        divisions: ['Cardio', 'Derma'],
        defaultDivision: 'Cardio',
        dailyVisitTarget: 12,
        monthlyVisitTarget: 300,
        visitCadenceDays: { focus: 10, core: 15, non_prescriber: 20 },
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
          aiBriefing: false,
          commandCenter: true,
          doctorCommitment: true
        }
      }
    })

    const customDivisions = getTenantDivisions('tenant-test-pharm')
    expect(customDivisions).toEqual(['Cardio', 'Derma'])
    expect(getDailyVisitTarget('tenant-test-pharm')).toBe(12)
    expect(isValidDivision('Cardio', 'tenant-test-pharm')).toBe(true)
  })
})

describe('newly committed range (go-live date)', () => {
  it('starts at the go-live date inside its month and is empty before it', async () => {
    const { newlyCommittedRange } = await import('../config/tenant')
    expect(newlyCommittedRange('2026-10-01', '2026-10-31')).toBeNull()
    expect(newlyCommittedRange('2026-11-01', '2026-11-30')).toEqual({ start: '2026-11-03', end: '2026-11-30' })
    expect(newlyCommittedRange('2026-12-01', '2026-12-31')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
  })
})
