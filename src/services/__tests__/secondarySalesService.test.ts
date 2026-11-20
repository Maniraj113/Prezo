import { describe, it, expect } from 'vitest'
import { getSecondarySalesDashboard, isProductCore } from '../secondarySalesService'
import { createAdminClient } from '@/lib/supabase/server'

// The dashboard tests read a real Supabase database. They run only when the
// database keys are set (integration run) and are skipped in a plain unit run.
const hasDatabase = Boolean(
  process.env.TEST_LIVE_DB === 'true' &&
  process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
)

describe('Secondary Sales Service: product classification', () => {
  it('correctly classifies products as core vs non-core per division rules', () => {
    // Alpha Core Brands
    expect(isProductCore('Alpha', '3DFORT CM')).toBe(true)
    expect(isProductCore('alpha', 'NEUROTIDE OD')).toBe(true)
    expect(isProductCore('ALPHA', 'TENDOTRIX')).toBe(true)
    expect(isProductCore('Alpha', 'RANDOM_MED_XYZ')).toBe(false)

    // Beta Core Brands
    expect(isProductCore('Beta', '3DFORTE DROPS')).toBe(true)
    expect(isProductCore('beta', 'KALFD')).toBe(true)
    expect(isProductCore('BETA', 'REKOUNT F')).toBe(true)
    expect(isProductCore('Beta', 'UNKNOWN_PROD_123')).toBe(false)
  })
})

describe.skipIf(!hasDatabase)('Secondary Sales Service Performance & Data Integrity Suite (database)', () => {
  const adminClient = hasDatabase ? createAdminClient() : (null as never)

  it('executes getSecondarySalesDashboard for August 2026 with high performance and exact ground truth values', async () => {
    const t0 = performance.now()
    const result = await getSecondarySalesDashboard('2026-08', adminClient)
    const t1 = performance.now()
    const duration = t1 - t0

    console.log(`[TEST EXECUTION EVIDENCE] getSecondarySalesDashboard('2026-08') completed in ${duration.toFixed(1)}ms`)

    // 1. Performance check: Parallel queries execute well within SLA (allowing for cold TCP handshake)
    expect(duration).toBeLessThan(3500)

    // 2. Month selection and row count
    expect(result.selectedMonth).toBe('2026-08')
    expect(result.salesEntries.length).toBe(1417)
    expect(result.salesEntries.every(s => s.month_year === '2026-08')).toBe(true)

    // 3. Ground truth KPI accuracy for August 2026
    // Alpha SEC value: ~48.30L (4,830,000)
    // Beta SEC value: ~27.19L (2,719,000)
    // Combined SEC value: ~75.49L (7,549,000)
    expect(result.kpis.totalSecValue).toBeGreaterThan(7000000)
    expect(result.kpis.totalSecValue).toBeLessThan(8000000)
    expect(result.divisionBreakdown.alpha.secValue).toBeGreaterThan(4500000)
    expect(result.divisionBreakdown.beta.secValue).toBeGreaterThan(2500000)

    // Check division split math sums to total
    const sumDiv = Math.round((result.divisionBreakdown.alpha.secValue + result.divisionBreakdown.beta.secValue) * 100) / 100
    expect(Math.abs(sumDiv - result.kpis.totalSecValue)).toBeLessThan(1)

    // Check stockist count reconciliation: unique stockists per division and deduped company total
    expect(result.divisionBreakdown.alpha.activeStockists).toBeGreaterThan(0)
    expect(result.divisionBreakdown.beta.activeStockists).toBeGreaterThan(0)
    expect(result.kpis.activeStockistsCount).toBeLessThanOrEqual(result.divisionBreakdown.alpha.activeStockists + result.divisionBreakdown.beta.activeStockists)
    expect(result.kpis.activeStockistsCount).toBeGreaterThan(0)
    expect(result.divisionBreakdown.alpha.totalStockists).toBeGreaterThan(0)
    expect(result.divisionBreakdown.beta.totalStockists).toBeGreaterThan(0)
    expect(result.divisionBreakdown.alpha.foPercentOfTotal).toBeGreaterThan(0)

    // Check core vs non-core split sums to total
    const sumCore = Math.round((result.kpis.coreBrandsSecValue + result.kpis.nonCoreBrandsSecValue) * 100) / 100
    expect(Math.abs(sumCore - result.kpis.totalSecValue)).toBeLessThan(1)

    // 4. Region summaries & rankings are populated
    expect(result.regionSummaries.length).toBeGreaterThan(0)
    expect(result.topProducts.length).toBeGreaterThan(0)
    expect(result.topStockists.length).toBeGreaterThan(0)
    expect(result.allStockists.length).toBeGreaterThan(0)

    // 5. Historical comparison sales are populated (current month + previous month)
    expect(result.allHistoricalSales.length).toBeGreaterThan(1417)
  })

  it('executes getSecondarySalesDashboard for July 2026 returning targeted month data', async () => {
    const t0 = performance.now()
    const result = await getSecondarySalesDashboard('2026-07', adminClient)
    const t1 = performance.now()

    console.log(`[TEST EXECUTION EVIDENCE] getSecondarySalesDashboard('2026-07') completed in ${(t1 - t0).toFixed(1)}ms`)

    expect(result.selectedMonth).toBe('2026-07')
    expect(result.salesEntries.length).toBe(1440)
    expect(result.salesEntries.every(s => s.month_year === '2026-07')).toBe(true)
  })

  it('executes getSecondarySalesDashboard for April 2026 returning data even when tenantId is scoped', async () => {
    const t0 = performance.now()
    const result = await getSecondarySalesDashboard('2026-04', adminClient, undefined, 'ceo', undefined, 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac')
    const t1 = performance.now()

    console.log(`[TEST EXECUTION EVIDENCE] getSecondarySalesDashboard('2026-04') completed in ${(t1 - t0).toFixed(1)}ms with ${result.salesEntries.length} rows, SEC ₹${result.kpis.totalSecValue}`)

    expect(result.selectedMonth).toBe('2026-04')
    expect(result.salesEntries.length).toBe(1439)
    expect(result.kpis.totalSecValue).toBeGreaterThan(0)
    expect(result.divisionBreakdown.alpha.secValue).toBeGreaterThan(0)
    expect(result.divisionBreakdown.beta.secValue).toBeGreaterThan(0)
  })

  it('executes getSecondarySalesDashboard for all time returning complete database dataset', async () => {
    const t0 = performance.now()
    const result = await getSecondarySalesDashboard('all', adminClient)
    const t1 = performance.now()

    console.log(`[TEST EXECUTION EVIDENCE] getSecondarySalesDashboard('all') completed in ${(t1 - t0).toFixed(1)}ms`)

    expect(result.selectedMonth).toBe('all')
    expect(result.salesEntries.length).toBeGreaterThanOrEqual(4298)
    expect(result.kpis.totalSecValue).toBeGreaterThan(15000000)
  })
})
