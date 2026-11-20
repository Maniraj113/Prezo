import { describe, it, expect } from 'vitest'
import { isAllProductsDivision, getActiveProducts } from '../productService'
import { createAdminClient } from '@/lib/supabase/server'

const hasDatabase = Boolean(
  process.env.TEST_LIVE_DB === 'true' &&
  process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
)

describe('productService: isAllProductsDivision', () => {
  it('identifies Kerala and Karnataka as all-product divisions', () => {
    expect(isAllProductsDivision('Kerala')).toBe(true)
    expect(isAllProductsDivision('kerala')).toBe(true)
    expect(isAllProductsDivision('KERALA')).toBe(true)
    expect(isAllProductsDivision('Karnataka')).toBe(true)
    expect(isAllProductsDivision('karnataka')).toBe(true)
    expect(isAllProductsDivision('KARNATAKA')).toBe(true)
  })

  it('identifies ALL and empty values as all-product divisions', () => {
    expect(isAllProductsDivision('ALL')).toBe(true)
    expect(isAllProductsDivision('all')).toBe(true)
    expect(isAllProductsDivision(undefined)).toBe(true)
    expect(isAllProductsDivision(null)).toBe(true)
    expect(isAllProductsDivision('')).toBe(true)
    expect(isAllProductsDivision('   ')).toBe(true)
  })

  it('identifies dedicated brand lines as single-division lines', () => {
    expect(isAllProductsDivision('Beta')).toBe(false)
    expect(isAllProductsDivision('beta')).toBe(false)
    expect(isAllProductsDivision('BETA')).toBe(false)
    expect(isAllProductsDivision('Alpha')).toBe(false)
    expect(isAllProductsDivision('alpha')).toBe(false)
    expect(isAllProductsDivision('ALPHA')).toBe(false)
  })
})

describe.skipIf(!hasDatabase)('productService: getActiveProducts (database)', () => {
  const adminClient = hasDatabase ? createAdminClient() : (null as never)

  it('returns all products for Kerala division (both Beta and Alpha)', async () => {
    const products = await getActiveProducts('Kerala', undefined, adminClient)
    expect(products.length).toBe(55)
    const divisions = new Set(products.map(p => p.division))
    expect(divisions.has('Beta')).toBe(true)
    expect(divisions.has('Alpha')).toBe(true)
  })

  it('returns all products for Karnataka division (both Beta and Alpha)', async () => {
    const products = await getActiveProducts('Karnataka', undefined, adminClient)
    expect(products.length).toBe(55)
    const divisions = new Set(products.map(p => p.division))
    expect(divisions.has('Beta')).toBe(true)
    expect(divisions.has('Alpha')).toBe(true)
  })

  it('returns only Beta products for Beta division', async () => {
    const products = await getActiveProducts('Beta', undefined, adminClient)
    expect(products.length).toBe(21)
    expect(products.every(p => p.division.toLowerCase() === 'beta')).toBe(true)
  })

  it('returns only Alpha products for Alpha division', async () => {
    const products = await getActiveProducts('Alpha', undefined, adminClient)
    expect(products.length).toBe(34)
    expect(products.every(p => p.division.toLowerCase() === 'alpha')).toBe(true)
  })

  it('returns all products when division is undefined or all', async () => {
    const allProducts = await getActiveProducts(undefined, undefined, adminClient)
    expect(allProducts.length).toBe(55)

    const allNamed = await getActiveProducts('all', undefined, adminClient)
    expect(allNamed.length).toBe(55)
  })
})
