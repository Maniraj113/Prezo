// src/services/secondarySalesService.ts
import { isCoreProduct } from '@/lib/config/tenant'
import { createClient } from '@/lib/supabase/server'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { currentMonthKeyIST } from '@/lib/dates'
import { SecondarySale, Stockist } from '@/types/database'

export interface RegionSummary {
  region: string
  secValue: number
  foValue: number
  totalValue: number
  secQty: number
  foQty: number
  stockistCount: number
  topProduct: string
  topProductValue: number
}

export interface ProductRankItem {
  productName: string
  category: string
  division: string
  nrv: number
  secQty: number
  foQty: number
  secValue: number
  foValue: number
  totalValue: number
  stockistsSellingCount: number
}

export interface StockistRankItem {
  stockistName: string
  headquarters: string
  division: string
  secValue: number
  foValue: number
  totalValue: number
  secQty: number
  foQty: number
  foRatioPercent: number
  isPlaceholder: boolean
}

export interface SecondarySalesDashboardData {
  selectedMonth: string
  availableMonths: string[]
  kpis: {
    totalSecValue: number
    totalFoValue: number
    totalGrossValue: number
    totalSecQty: number
    totalFoQty: number
    foRatioPercent: number
    activeStockistsCount: number
    totalStockistsCount: number
    coreBrandsSecValue: number
    coreBrandsFoValue: number
    nonCoreBrandsSecValue: number
    nonCoreBrandsFoValue: number
    coreContributionPercent: number
  }
  divisionBreakdown: {
    alpha: {
      secValue: number
      foValue: number
      totalValue: number
      secQty: number
      foQty: number
      activeStockists: number
      totalStockists: number
      percentOfTotal: number
      foPercentOfTotal: number
      foRatioPercent: number
    }
    beta: {
      secValue: number
      foValue: number
      totalValue: number
      secQty: number
      foQty: number
      activeStockists: number
      totalStockists: number
      percentOfTotal: number
      foPercentOfTotal: number
      foRatioPercent: number
    }
  }
  regionSummaries: RegionSummary[]
  topProducts: ProductRankItem[]
  topStockists: StockistRankItem[]
  allStockists: Stockist[]
  salesEntries: SecondarySale[]
  allHistoricalSales: SecondarySale[]
}

export const AVAILABLE_MONTHS = [
  'all',
  '2026-12', '2026-11', '2026-10', '2026-09',
  '2026-08', '2026-07', '2026-06', '2026-05',
  '2026-04', '2026-03', '2026-02', '2026-01'
]

const LEAN_SALES_COLUMNS = 'id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year'

function getPrecedingMonth(m: string): string {
  const parts = m.split('-')
  if (parts.length === 2) {
    const y = parseInt(parts[0], 10)
    const mon = parseInt(parts[1], 10)
    if (mon > 1) {
      return `${y}-${String(mon - 1).padStart(2, '0')}`
    } else {
      return `${y - 1}-12`
    }
  }
  return '2026-07'
}

/** Core brand of the division (lists live in tenant settings.coreProducts) */
export const isProductCore = (division: string, prodName: string, cat?: string): boolean =>
  isCoreProduct(division, prodName, cat === 'Core Brands')

export function mapTerritoryToHeadquarters(territory?: string | null): string {
  if (!territory) return 'CHENNAI'
  const t = territory.toUpperCase().trim()
  if (t.includes('CHENNAI') || t.includes('VADAPALANI') || t.includes('PURASAWALKAM') || t.includes('PURASAIWALKAM') || t.includes('ANNA NAGAR') || t.includes('MYLAPORE') || t.includes('TAMBARAM') || t.includes('VELACHERY') || t.includes('VALECHERY')) {
    return 'CHENNAI'
  }
  if (t.includes('MADURAI')) return 'MADURAI'
  if (t.includes('COIMBATORE') || t.includes('COIM')) return 'COIMBATORE'
  if (t.includes('ERODE')) return 'ERODE'
  if (t.includes('NAGERCOIL')) return 'NAGERCOIL'
  if (t.includes('TIRUNELVELI') || t.includes('TNLY')) return 'TIRUNELVELI'
  if (t.includes('TRICHY')) return 'TRICHY'
  if (t.includes('PONDY') || t.includes('PONDICHERRY')) return 'PONDY'
  if (t.includes('CUDALORE') || t.includes('CUDDALORE')) return 'CUDALORE'
  if (t.includes('THANJAVUR') || t.includes('TANJORE') || t.includes('KUMBAKONAM')) return 'THANJAVUR'
  if (t.includes('DINDIGUL') || t.includes('THENI')) return 'DINDIGUL'
  if (t.includes('KARUR')) return 'KARUR'
  if (t.includes('VILLUPURAM')) return 'VILLUPURAM'
  return t
}

export const mapHeadquarters = mapTerritoryToHeadquarters

/**
 * Retrieves consolidated secondary sales intelligence for executive review.
 * Strictly adheres to Developer SOP: Zero Sequential Awaits via Promise.all.
 * Executes targeted parallel chunked queries with sub-300ms SLA.
 */
/** The filter methods applyFilters needs from a Supabase query builder */
interface ScopeFilterable<Q> {
  or(filters: string): Q
  ilike(column: string, pattern: string): Q
  in(column: string, values: readonly string[]): Q
}

export async function getSecondarySalesDashboard(
  month?: string,
  customClient?: Awaited<ReturnType<typeof createClient>>,
  targetDivision?: string,
  userRole?: string,
  targetHeadquarters?: string[],
  tenantId?: string
): Promise<SecondarySalesDashboardData> {
  const supabase = customClient || (await createClient())

  const availableMonths = AVAILABLE_MONTHS
  const currentISTMonth = currentMonthKeyIST()
  const defaultFallbackMonth = availableMonths.includes(currentISTMonth) ? currentISTMonth : (availableMonths[1] || '2026-10')
  const activeMonth = month && availableMonths.includes(month) ? month : defaultFallbackMonth

  const hasDivScope = Boolean(targetDivision && targetDivision !== 'ALL' && targetDivision.toLowerCase() !== 'meuamor')

  // Same scope filters on secondary_sales and stockists queries
  const applyFilters = <Q extends ScopeFilterable<Q>>(q: Q): Q => {
    let query = q
    if (tenantId) {
      query = query.or(`tenant_id.eq.${tenantId},tenant_id.is.null`)
    }
    if (hasDivScope && targetDivision) {
      query = query.ilike('division', targetDivision)
    }
    if (targetHeadquarters && targetHeadquarters.length > 0) {
      query = query.in('headquarters', targetHeadquarters)
    }
    return query
  }

  let currentMonthSales: SecondarySale[] = []
  let allHistoricalSales: SecondarySale[] = []
  let allStockists: Stockist[] = []

  // Every read is fully paginated (stable ORDER BY sec_value, id) and throws on
  // failure, replacing the hard-coded 3,000 / 10,000-row chunk ceilings.
  const salesFactory = (monthKey?: string) => () => {
    let q = supabase
      .from('secondary_sales')
      .select(LEAN_SALES_COLUMNS)
    if (monthKey) q = q.eq('month_year', monthKey)
    return applyFilters(q.order('sec_value', { ascending: false }))
  }
  const stockistsFactory = () =>
    applyFilters(
      supabase
        .from('stockists')
        .select('id, name, division, headquarters')
        .eq('status', 'active')
        .order('name', { ascending: true })
    )

  if (activeMonth !== 'all') {
    const prevMonth = getPrecedingMonth(activeMonth)
    // Zero-Waterfall Law: active month, comparison month and stockists fetched concurrently
    const [curSales, prevMonthSales, stockists] = await Promise.all([
      fetchAllWithPagination<SecondarySale>(salesFactory(activeMonth)),
      fetchAllWithPagination<SecondarySale>(salesFactory(prevMonth)),
      fetchAllWithPagination<Stockist>(stockistsFactory),
    ])

    currentMonthSales = curSales
    allHistoricalSales = [...currentMonthSales, ...prevMonthSales]
    allStockists = stockists
  } else {
    const [allSales, stockists] = await Promise.all([
      fetchAllWithPagination<SecondarySale>(salesFactory()),
      fetchAllWithPagination<Stockist>(stockistsFactory),
    ])

    allHistoricalSales = allSales

    currentMonthSales = allHistoricalSales
    allStockists = stockists
  }

  // Compute KPIs
  let totalSecVal = 0
  let totalFoVal = 0
  let totalSecUnits = 0
  let totalFoUnits = 0
  let coreSecVal = 0
  let coreFoVal = 0
  let nonCoreSecVal = 0
  let nonCoreFoVal = 0

  const activeStockistsSet = new Set<string>()
  const regionMap: Record<string, {
    secValue: number
    foValue: number
    totalValue: number
    secQty: number
    foQty: number
    stockists: Set<string>
    productValues: Record<string, number>
  }> = {}

  const divMap = {
    alpha: { secValue: 0, foValue: 0, totalValue: 0, secQty: 0, foQty: 0, stockists: new Set<string>() },
    beta: { secValue: 0, foValue: 0, totalValue: 0, secQty: 0, foQty: 0, stockists: new Set<string>() }
  }

  const productAggMap: Record<string, {
    productName: string
    category: string
    division: string
    nrv: number
    secQty: number
    foQty: number
    secValue: number
    foValue: number
    totalValue: number
    stockists: Set<string>
  }> = {}

  const stockistAggMap: Record<string, {
    stockistName: string
    headquartersSet: Set<string>
    divisionSet: Set<string>
    secValue: number
    foValue: number
    totalValue: number
    secQty: number
    foQty: number
  }> = {}

  for (const item of currentMonthSales) {
    const secV = Number(item.sec_value) || 0
    const foV = Number(item.fo_value) || 0
    const totV = Number(item.total_value) || (secV + foV)
    const secQ = Number(item.sec_qty) || 0
    const foQ = Number(item.fo_qty) || 0
    const divKey = item.division.toLowerCase() === 'alpha' ? 'alpha' : 'beta'
    const hq = item.headquarters.trim().toUpperCase()
    const isCore = isProductCore(item.division, item.product_name, item.category)
    item.category = isCore ? 'Core Brands' : 'Non Core Brands'

    totalSecVal += secV
    totalFoVal += foV
    totalSecUnits += secQ
    totalFoUnits += foQ

    if (isCore) {
      coreSecVal += secV
      coreFoVal += foV
    } else {
      nonCoreSecVal += secV
      nonCoreFoVal += foV
    }

    if (secQ > 0 || foQ > 0) {
      activeStockistsSet.add(item.stockist_name.trim().toUpperCase())
    }

    // Division agg
    divMap[divKey].secValue += secV
    divMap[divKey].foValue += foV
    divMap[divKey].totalValue += totV
    divMap[divKey].secQty += secQ
    divMap[divKey].foQty += foQ
    if (secQ > 0 || foQ > 0) {
      divMap[divKey].stockists.add(item.stockist_name.trim().toUpperCase())
    }

    // Region agg
    if (!regionMap[hq]) {
      regionMap[hq] = {
        secValue: 0,
        foValue: 0,
        totalValue: 0,
        secQty: 0,
        foQty: 0,
        stockists: new Set(),
        productValues: {}
      }
    }
    regionMap[hq].secValue += secV
    regionMap[hq].foValue += foV
    regionMap[hq].totalValue += totV
    regionMap[hq].secQty += secQ
    regionMap[hq].foQty += foQ
    if (secQ > 0 || foQ > 0) {
      regionMap[hq].stockists.add(item.stockist_name.trim())
    }
    regionMap[hq].productValues[item.product_name] = (regionMap[hq].productValues[item.product_name] || 0) + secV

    // Product agg
    const pKey = `${item.division}_${item.product_name}`
    if (!productAggMap[pKey]) {
      productAggMap[pKey] = {
        productName: item.product_name,
        category: item.category,
        division: item.division,
        nrv: Number(item.nrv) || 0,
        secQty: 0,
        foQty: 0,
        secValue: 0,
        foValue: 0,
        totalValue: 0,
        stockists: new Set()
      }
    }
    productAggMap[pKey].secQty += secQ
    productAggMap[pKey].foQty += foQ
    productAggMap[pKey].secValue += secV
    productAggMap[pKey].foValue += foV
    productAggMap[pKey].totalValue += totV
    if (secQ > 0 || foQ > 0) {
      productAggMap[pKey].stockists.add(item.stockist_name.trim())
    }

    // Stockist agg - strictly unique stockist name across both divisions
    const normStockist = item.stockist_name.trim()
    const stkKey = normStockist.toUpperCase()
    if (!stockistAggMap[stkKey]) {
      stockistAggMap[stkKey] = {
        stockistName: normStockist,
        headquartersSet: new Set<string>(),
        divisionSet: new Set<string>(),
        secValue: 0,
        foValue: 0,
        totalValue: 0,
        secQty: 0,
        foQty: 0
      }
    }
    if (item.headquarters) stockistAggMap[stkKey].headquartersSet.add(item.headquarters.trim())
    if (item.division) stockistAggMap[stkKey].divisionSet.add(item.division.trim())
    stockistAggMap[stkKey].secValue += secV
    stockistAggMap[stkKey].foValue += foV
    stockistAggMap[stkKey].totalValue += totV
    stockistAggMap[stkKey].secQty += secQ
    stockistAggMap[stkKey].foQty += foQ
  }

  // Format region summaries sorted by SEC value descending
  const regionSummaries: RegionSummary[] = Object.entries(regionMap).map(([region, rData]) => {
    let topProd = 'None'
    let topVal = 0
    for (const [pName, val] of Object.entries(rData.productValues)) {
      if (val > topVal) {
        topVal = val
        topProd = pName
      }
    }
    return {
      region,
      secValue: round2(rData.secValue),
      foValue: round2(rData.foValue),
      totalValue: round2(rData.totalValue),
      secQty: rData.secQty,
      foQty: rData.foQty,
      stockistCount: rData.stockists.size,
      topProduct: topProd,
      topProductValue: round2(topVal)
    }
  }).sort((a, b) => b.secValue - a.secValue)

  // Format top products
  const topProducts: ProductRankItem[] = Object.values(productAggMap).map(p => ({
    productName: p.productName,
    category: p.category,
    division: p.division,
    nrv: p.nrv,
    secQty: p.secQty,
    foQty: p.foQty,
    secValue: round2(p.secValue),
    foValue: round2(p.foValue),
    totalValue: round2(p.totalValue),
    stockistsSellingCount: p.stockists.size
  })).sort((a, b) => b.secValue - a.secValue)

  // Format top stockists: strictly unique stockist names across both divisions
  const topStockists: StockistRankItem[] = Object.values(stockistAggMap).map(s => {
    const isPh = s.stockistName.startsWith('STK-') || s.stockistName.toUpperCase() === 'DIRECT'
    const foRatio = s.secValue > 0 ? (s.foValue / s.secValue) * 100 : 0
    const hqs = Array.from(s.headquartersSet).sort()
    const divs = Array.from(s.divisionSet).sort()
    return {
      stockistName: s.stockistName,
      headquarters: hqs.join(', ') || 'CHENNAI',
      division: divs.join(', ') || 'Combined',
      secValue: round2(s.secValue),
      foValue: round2(s.foValue),
      totalValue: round2(s.totalValue),
      secQty: s.secQty,
      foQty: s.foQty,
      foRatioPercent: round2(foRatio),
      isPlaceholder: isPh
    }
  }).sort((a, b) => b.secValue - a.secValue)

  const totalGross = totalSecVal + totalFoVal
  const foRatio = totalSecVal > 0 ? (totalFoVal / totalSecVal) * 100 : 0
  const coreContribution = totalSecVal > 0 ? (coreSecVal / totalSecVal) * 100 : 0

  const uniqueMasterStockistsCount = new Set(allStockists.map(s => s.name.trim().toUpperCase())).size
  const alphaMasterCount = new Set(allStockists.filter(s => (s.division || '').toLowerCase().includes('alpha')).map(s => s.name.trim().toUpperCase())).size
  const betaMasterCount = new Set(allStockists.filter(s => (s.division || '').toLowerCase().includes('beta')).map(s => s.name.trim().toUpperCase())).size

  return {
    selectedMonth: activeMonth,
    availableMonths,
    kpis: {
      totalSecValue: round2(totalSecVal),
      totalFoValue: round2(totalFoVal),
      totalGrossValue: round2(totalGross),
      totalSecQty: totalSecUnits,
      totalFoQty: totalFoUnits,
      foRatioPercent: round2(foRatio),
      activeStockistsCount: activeStockistsSet.size,
      totalStockistsCount: uniqueMasterStockistsCount,
      coreBrandsSecValue: round2(coreSecVal),
      coreBrandsFoValue: round2(coreFoVal),
      nonCoreBrandsSecValue: round2(nonCoreSecVal),
      nonCoreBrandsFoValue: round2(nonCoreFoVal),
      coreContributionPercent: round2(coreContribution)
    },
    divisionBreakdown: {
      alpha: {
        secValue: round2(divMap.alpha.secValue),
        foValue: round2(divMap.alpha.foValue),
        totalValue: round2(divMap.alpha.totalValue),
        secQty: divMap.alpha.secQty,
        foQty: divMap.alpha.foQty,
        activeStockists: divMap.alpha.stockists.size,
        totalStockists: alphaMasterCount,
        percentOfTotal: totalSecVal > 0 ? round2((divMap.alpha.secValue / totalSecVal) * 100) : 0,
        foPercentOfTotal: totalFoVal > 0 ? round2((divMap.alpha.foValue / totalFoVal) * 100) : 0,
        foRatioPercent: divMap.alpha.secValue > 0 ? round2((divMap.alpha.foValue / divMap.alpha.secValue) * 100) : 0
      },
      beta: {
        secValue: round2(divMap.beta.secValue),
        foValue: round2(divMap.beta.foValue),
        totalValue: round2(divMap.beta.totalValue),
        secQty: divMap.beta.secQty,
        foQty: divMap.beta.foQty,
        activeStockists: divMap.beta.stockists.size,
        totalStockists: betaMasterCount,
        percentOfTotal: totalSecVal > 0 ? round2((divMap.beta.secValue / totalSecVal) * 100) : 0,
        foPercentOfTotal: totalFoVal > 0 ? round2((divMap.beta.foValue / totalFoVal) * 100) : 0,
        foRatioPercent: divMap.beta.secValue > 0 ? round2((divMap.beta.foValue / divMap.beta.secValue) * 100) : 0
      }
    },
    regionSummaries,
    topProducts,
    topStockists,
    allStockists,
    salesEntries: currentMonthSales,
    allHistoricalSales
  }
}

/**
 * Gets stockists for a representative's headquarters and division
 */
export async function getStockistsForRep(division?: string, headquarters?: string, tenantId?: string): Promise<Stockist[]> {
  const supabase = await createClient()
  let query = supabase.from('stockists').select('id, name, division, headquarters').eq('status', 'active').order('name', { ascending: true })

  if (tenantId) {
    query = query.eq('tenant_id', tenantId)
  }
  if (division && division.toLowerCase() !== 'all') {
    query = query.ilike('division', `%${division}%`)
  }
  if (headquarters && headquarters.toLowerCase() !== 'all') {
    query = query.ilike('headquarters', `%${headquarters}%`)
  }

  const { data, error } = await query
  if (error) {
    console.error('Error fetching stockists for rep:', error)
    return []
  }
  return (data as Stockist[]) || []
}

/**
 * Gets sales report for a specific stockist, headquarters, and month
 */
export async function getStockistMonthlyReport(
  division: string,
  headquarters: string,
  stockistName: string,
  monthYear: string,
  tenantId?: string
): Promise<SecondarySale[]> {
  const supabase = await createClient()
  let query = supabase
    .from('secondary_sales')
    .select('id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year')
    .eq('division', division)
    .eq('headquarters', headquarters)
    .eq('stockist_name', stockistName)
    .eq('month_year', monthYear)

  if (tenantId) {
    query = query.eq('tenant_id', tenantId)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching stockist monthly report:', error)
    return []
  }
  return (data as SecondarySale[]) || []
}

function round2(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100
}
