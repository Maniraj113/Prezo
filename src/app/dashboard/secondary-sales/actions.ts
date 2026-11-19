// src/app/dashboard/secondary-sales/actions.ts
'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/server'
import { requireActor, assertHeadquartersAccess } from '@/lib/withAuth'
import { submitReportPayloadSchema, addNewStockistSchema } from '@/lib/validations/secondary-sales'
import { formatZodError } from '@/lib/validations'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { getErrorMessage } from '@/lib/utils'
import { isAllProductsDivision } from '@/services/productService'

import type { SecondarySale } from '@/types/database'


export interface StockistReportEntry {
  product_name: string
  category: string
  nrv: number
  sec_qty: number
  fo_qty: number
}

export interface SubmitReportPayload {
  division: string
  headquarters: string
  stockist_name: string
  month_year: string
  entries: StockistReportEntry[]
  notes?: string
  doctor_id?: string
  pharmacy_name?: string
  rep_id?: string
}

/**
 * Server action to submit or update secondary sales entries for a stockist.
 * Bypasses stale caches and revalidates all dependent routes as per Developer SOP.
 */
export async function submitStockistSecondaryReport(payload: SubmitReportPayload) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error }
    }
    const { actor } = auth

    const parseResult = submitReportPayloadSchema.safeParse(payload)
    if (!parseResult.success) {
      return { success: false, error: formatZodError(parseResult.error) }
    }

    const supabase = createAdminClient()

    const { division, headquarters, stockist_name, month_year, entries, notes, doctor_id, pharmacy_name } = payload

    if (!division || !headquarters || !stockist_name || !month_year) {
      return { success: false, error: 'Missing required parameters.' }
    }

    // Role & headquarters boundary enforcement (SEC-05 / F-05)
    const hasHqAccess = await assertHeadquartersAccess(actor, division, headquarters)
    if (!hasHqAccess) {
      return {
        success: false,
        error: `Forbidden: You are not authorized to submit secondary sales for division "${division}" and headquarters "${headquarters}".`
      }
    }

    if (!entries || entries.length === 0) {
      return { success: false, error: 'No product entries provided.' }
    }

    // Doctor-linked pharmacy sales are only recorded against an active doctor of this tenant
    if (doctor_id) {
      const { data: activeDoc } = await supabase
        .from('doctors')
        .select('id')
        .eq('id', doctor_id)
        .eq('tenant_id', actor.tenantId)
        .eq('status', 'active')
        .maybeSingle()
      if (!activeDoc) {
        return { success: false, error: 'Doctor not found or inactive.' }
      }
    }

    // 1. Ensure stockist exists or fetch its ID
    const { data: existingStockist } = await supabase
      .from('stockists')
      .select('id')
      .eq('name', stockist_name)
      .eq('headquarters', headquarters)
      .eq('division', division)
      .maybeSingle()

    let stockistId = existingStockist?.id

    if (!stockistId) {
      const { data: newStk } = await supabase
        .from('stockists')
        .insert({
          tenant_id: actor.tenantId,
          name: stockist_name,
          headquarters,
          division,
          is_placeholder: stockist_name.startsWith('STK-') || stockist_name.toUpperCase() === 'DIRECT',
          status: 'active'
        })
        .select('id')
        .single()

      stockistId = newStk?.id
    }

    // 2. Fetch products to get UUIDs
    const { data: prods } = await supabase
      .from('products')
      .select('id, name, division')
    
    const prodMap = new Map<string, string>()
    if (prods) {
      prods.forEach(p => {
        const norm = p.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
        prodMap.set(`${p.division.toLowerCase()}_${norm}`, p.id)
      })
    }

    // 3. Upsert product entries to secondary_sales
    for (const e of entries) {
      const secQ = Math.max(0, parseInt(String(e.sec_qty || 0), 10))
      const foQ = Math.max(0, parseInt(String(e.fo_qty || 0), 10))
      const nrvVal = Number(e.nrv) || 0
      const secVal = Math.round(secQ * nrvVal * 100) / 100
      const foVal = Math.round(foQ * nrvVal * 100) / 100
      const totVal = Math.round((secVal + foVal) * 100) / 100

      const normP = e.product_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
      const productId = prodMap.get(`${division.toLowerCase()}_${normP}`) || null

      const { error: upsertErr } = await supabase
        .from('secondary_sales')
        .upsert(
          {
            tenant_id: actor.tenantId,
            division,
            headquarters,
            stockist_id: stockistId,
            stockist_name,
            product_id: productId,
            product_name: e.product_name,
            category: e.category,
            nrv: nrvVal,
            sec_qty: secQ,
            fo_qty: foQ,
            sec_value: secVal,
            fo_value: foVal,
            total_value: totVal,
            month_year,
            entered_by: actor.employeeId,
            notes: pharmacy_name ? `Pharmacy: ${pharmacy_name}${notes ? ` | ${notes}` : ''}` : (notes || null),
            updated_at: new Date().toISOString()
          },
          {
            onConflict: 'division,headquarters,stockist_name,product_name,month_year'
          }
        )

      if (upsertErr) {
        console.error('Error upserting secondary sale record:', upsertErr)
      }

      // If doctor and pharmacy provided, also record to sales_logs for doctor intelligence
      if (doctor_id && pharmacy_name && secQ > 0 && productId) {
        await supabase
          .from('sales_logs')
          .insert({
            tenant_id: actor.tenantId,
            doctor_id,
            rep_id: payload.rep_id || actor.employeeId,
            pharmacy_name,
            product_id: productId,
            quantity: secQ,
            unit_price: nrvVal,
            total_value: secVal,
            log_date: `${month_year}-01`
          })
      }
    }

    // Revalidate paths per Developer SOP
    revalidatePath('/dashboard/secondary-sales')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/doctors')
    revalidatePath('/dashboard/sales-logs')
    revalidatePath('/dashboard/reports')

    return { success: true }
  } catch (err) {
    console.error('submitStockistSecondaryReport error:', err)
    return { success: false, error: getErrorMessage(err) || 'Failed to submit report' }
  }
}

/**
 * Server action to quickly add a new stockist.
 */
export async function addNewStockist(payload: {
  name: string
  headquarters: string
  division: string
  contact_person?: string
  phone?: string
  address?: string
}) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error }
    }
    const { actor } = auth

    const parseResult = addNewStockistSchema.safeParse(payload)
    if (!parseResult.success) {
      return { success: false, error: formatZodError(parseResult.error) }
    }

    const supabase = createAdminClient()
    const { name, headquarters, division, contact_person, phone, address } = parseResult.data

    // Role & headquarters boundary enforcement (SEC-05 / F-05)
    const hasHqAccess = await assertHeadquartersAccess(actor, division, headquarters)
    if (!hasHqAccess) {
      return {
        success: false,
        error: `Forbidden: You are not authorized to add stockists for division "${division}" and headquarters "${headquarters}".`
      }
    }

    const { data, error } = await supabase
      .from('stockists')
      .upsert({
        name: name.trim().toUpperCase(),
        headquarters: headquarters.trim().toUpperCase(),
        division,
        contact_person: contact_person || null,
        phone: phone || null,
        address: address || null,
        is_placeholder: false,
        status: 'active'
      }, {
        onConflict: 'name,headquarters,division'
      })
      .select()
      .single()

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath('/dashboard/secondary-sales')
    return { success: true, stockist: data }
  } catch (err) {
    return { success: false, error: getErrorMessage(err) || 'Failed to add stockist' }
  }
}

/**
 * Server action to fetch known pharmacy / chemist names from sales_logs and stockists.
 */
export async function getDistinctPharmaciesAction(): Promise<string[]> {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return []
    }
    const { actor } = auth

    const supabase = createAdminClient()
    let stockistsQuery = supabase.from('stockists').select('name').eq('status', 'active')
    if (actor.role !== 'admin' && actor.role !== 'ceo' && actor.division) {
      stockistsQuery = stockistsQuery.eq('division', actor.division)
    }

    const [salesRes, stockistsRes] = await Promise.all([
      supabase.from('sales_logs').select('pharmacy_name').limit(1000),
      stockistsQuery
    ])

    const set = new Set<string>()
    if (salesRes.data) {
      salesRes.data.forEach(d => {
        if (d.pharmacy_name && d.pharmacy_name.trim()) {
          set.add(d.pharmacy_name.trim().toUpperCase())
        }
      })
    }
    if (stockistsRes.data) {
      stockistsRes.data.forEach(s => {
        if (s.name && s.name.trim() && !s.name.startsWith('STK-') && s.name.toUpperCase() !== 'DIRECT') {
          set.add(s.name.trim().toUpperCase())
        }
      })
    }
    return Array.from(set).sort()
  } catch (err) {
    console.error('getDistinctPharmaciesAction error:', err)
    return []
  }
}

/**
 * Fetches existing entries for a stockist report to pre-fill the form
 */
export async function getStockistReportEntries(
  division: string,
  headquarters: string,
  stockistName: string,
  monthYear: string
) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error, entries: [] }
    }
    const { actor } = auth

    // Role & headquarters boundary enforcement (SEC-05 / F-05)
    const hasHqAccess = await assertHeadquartersAccess(actor, division, headquarters)
    if (!hasHqAccess) {
      return { success: false, error: 'Forbidden: You do not have permission to view sales entries for this headquarters.', entries: [] }
    }

    const supabase = createAdminClient()
    const isAllStockists = stockistName === '__ALL__' || stockistName === 'All Stockists (Consolidated)'

    // Helper to resolve headquarters alias names across monthly variations
    const getHqAliases = (hq: string): string[] => {
      const u = (hq || '').trim().toUpperCase()
      const aliases = new Set<string>([hq.trim(), u])
      if (u.includes('TIRUNEL') || u.includes('TNLY')) {
        aliases.add('TIRUNELVELI')
        aliases.add('TNLY-NGKL')
        aliases.add('TNLY')
      }
      if (u.includes('COIM') || u.includes('POLLACHI')) {
        aliases.add('COIMBATORE')
        aliases.add('COIM-POLLACHI')
      }
      if (u.includes('ERODE') || u.includes('TIRUPUR')) {
        aliases.add('ERODE')
        aliases.add('ERODE-TIRUPUR')
      }
      if (u.includes('MADURAI') || u.includes('DGL')) {
        aliases.add('MADURAI')
        aliases.add('MADURAI-DGL')
      }
      if (u.includes('THANJ') || u.includes('TANJ') || u.includes('KUMBAKONAM')) {
        aliases.add('THANJAVUR')
        aliases.add('TANJORE-KKM')
        aliases.add('THANJAVUR&KUMBAKONAM')
      }
      if (u.includes('DINDIGUL') || u.includes('THENI')) {
        aliases.add('DINDIGUL')
        aliases.add('DINDIGUL-THENI')
      }
      return Array.from(aliases)
    }

    const hqAliases = getHqAliases(headquarters)

    let query = supabase
      .from('secondary_sales')
      .select('id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year, notes')
      .eq('division', division)
      .eq('month_year', monthYear)
      .in('headquarters', hqAliases)

    if (!isAllStockists) {
      query = query.eq('stockist_name', stockistName)
    }

    // Paginated: a whole HQ for a month can exceed the 1,000-row API cap
    type HqSaleRow = Pick<SecondarySale, 'id' | 'division' | 'headquarters' | 'stockist_name' | 'product_name' | 'category' | 'nrv' | 'sec_qty' | 'fo_qty' | 'sec_value' | 'fo_value' | 'total_value' | 'month_year' | 'notes'>
    let hqData: HqSaleRow[] | null = null
    let hqErr: unknown = null
    try {
      hqData = await fetchAllWithPagination<HqSaleRow>(query)
    } catch (e) {
      hqErr = e
    }

    if (!hqErr && hqData && hqData.length > 0) {
      if (isAllStockists) {
        // Aggregate totals across all stockists in this HQ
        const aggMap: Record<string, HqSaleRow> = {}
        hqData.forEach(e => {
          if (!aggMap[e.product_name]) {
            aggMap[e.product_name] = { ...e, sec_qty: 0, fo_qty: 0, sec_value: 0, fo_value: 0, total_value: 0 }
          }
          aggMap[e.product_name].sec_qty += Number(e.sec_qty) || 0
          aggMap[e.product_name].fo_qty += Number(e.fo_qty) || 0
          aggMap[e.product_name].sec_value += Number(e.sec_value) || 0
          aggMap[e.product_name].fo_value += Number(e.fo_value) || 0
          aggMap[e.product_name].total_value += Number(e.total_value) || 0
        })
        return { success: true, entries: Object.values(aggMap) }
      }
      return { success: true, entries: hqData }
    }

    // Fallback: If no HQ match, and single stockist, try stockist name directly
    if (!isAllStockists) {
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('secondary_sales')
        .select('id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year, notes')
        .eq('division', division)
        .eq('stockist_name', stockistName)
        .eq('month_year', monthYear)

      if (!fallbackError && fallbackData && fallbackData.length > 0) {
        return { success: true, entries: fallbackData }
      }
    }

    return { success: true, entries: [] }
  } catch (err) {
    return { success: false, error: getErrorMessage(err), entries: [] }
  }
}

/**
 * Server action to upload, parse, and import an Excel workbook for any month and division.
 * Upserts stockists and secondary sales records into Supabase and busts Next.js caches.
 */
export async function importSecondarySalesWorkbookAction(formData: FormData) {
  try {
    const auth = await requireActor({ roles: ['division_manager', 'admin', 'ceo'] })
    if ('error' in auth) {
      return { success: false as const, error: auth.error }
    }
    const file = formData.get('file') as File | null
    let targetMonthYear = (formData.get('monthYear') as string) || undefined
    const divisionOverride = (formData.get('division') as string) || undefined

    if (!file) {
      return { success: false as const, error: 'No file provided.' }
    }

    // Auto-detect target month from file name if not provided
    if (!targetMonthYear && file.name) {
      const u = file.name.toUpperCase()
      if (u.includes('APRIL') || u.includes('APR')) targetMonthYear = '2026-04'
      else if (u.includes('MAY')) targetMonthYear = '2026-05'
      else if (u.includes('JUNE') || u.includes('JUN')) targetMonthYear = '2026-06'
      else if (u.includes('JULY') || u.includes('JUL')) targetMonthYear = '2026-07'
      else if (u.includes('AUG')) targetMonthYear = '2026-08'
      else if (u.includes('SEP')) targetMonthYear = '2026-09'
      else if (u.includes('OCT')) targetMonthYear = '2026-10'
      else if (u.includes('NOV')) targetMonthYear = '2026-11'
      else if (u.includes('DEC')) targetMonthYear = '2026-12'
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Parse workbook
    const { parseSecondarySalesWorkbook } = await import('@/utils/secondarySalesExcelParser')
    const result = parseSecondarySalesWorkbook(
      buffer,
      targetMonthYear,
      divisionOverride && divisionOverride !== 'auto' ? divisionOverride : undefined
    )

    const supabase = createAdminClient()

    // 1. Fetch products for UUID mapping
    const { data: prods } = await supabase
      .from('products')
      .select('id, name, division')

    const prodMap = new Map<string, string>()
    if (prods) {
      prods.forEach(p => {
        const norm = p.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
        prodMap.set(`${p.division.toLowerCase()}_${norm}`, p.id)
      })
    }

    // 2. Batch upsert stockists with tenant_id
    for (const s of result.stockists) {
      await supabase
        .from('stockists')
        .upsert(
          {
            tenant_id: auth.actor.tenantId,
            name: s.name,
            headquarters: s.headquarters,
            division: s.division,
            is_placeholder: s.isPlaceholder,
            status: 'active'
          },
          { onConflict: 'name,headquarters,division' }
        )
    }

    // 3. Query all stockists to get mapped IDs
    const { data: dbStockists } = await supabase
      .from('stockists')
      .select('id, name, headquarters, division')

    const stockistMap = new Map<string, string>()
    if (dbStockists) {
      dbStockists.forEach(s => {
        const key = `${s.division.toUpperCase()}_${s.headquarters.toUpperCase()}_${s.name.toUpperCase()}`
        stockistMap.set(key, s.id)
      })
    }

    // 4. Upsert sales entries in chunks of 100 with tenant_id
    const BATCH_SIZE = 100
    for (let i = 0; i < result.salesEntries.length; i += BATCH_SIZE) {
      const chunk = result.salesEntries.slice(i, i + BATCH_SIZE)
      const payload = chunk.map(e => {
        const stkKey = `${e.division.toUpperCase()}_${e.headquarters.toUpperCase()}_${e.stockist_name.toUpperCase()}`
        const normP = e.product_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
        const productId = prodMap.get(`${e.division.toLowerCase()}_${normP}`) || null

        return {
          tenant_id: auth.actor.tenantId,
          division: e.division,
          headquarters: e.headquarters,
          stockist_id: stockistMap.get(stkKey) || null,
          stockist_name: e.stockist_name,
          product_id: productId,
          product_name: e.product_name,
          category: e.category,
          nrv: e.nrv,
          sec_qty: e.sec_qty,
          fo_qty: e.fo_qty,
          sec_value: e.sec_value,
          fo_value: e.fo_value,
          total_value: e.total_value,
          month_year: e.month_year,
          notes: `Imported from Excel workbook for ${e.month_year}`,
          updated_at: new Date().toISOString()
        }
      })

      const { error: batchErr } = await supabase
        .from('secondary_sales')
        .upsert(payload, {
          onConflict: 'division,headquarters,stockist_name,product_name,month_year'
        })

      if (batchErr) {
        console.error('Batch upsert error for secondary sales:', batchErr)
      }
    }

    // Revalidate paths per Developer SOP
    revalidatePath('/dashboard/secondary-sales')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/reports')

    return {
      success: true as const,
      division: result.division,
      monthYear: result.monthYear,
      productsCount: result.productsCount,
      stockistsCount: result.stockistsCount,
      entriesCount: result.entriesCount,
      totalSecValue: result.totalSecValue,
      totalFoValue: result.totalFoValue,
      totalGrossValue: result.totalGrossValue
    }
  } catch (err) {
    console.error('importSecondarySalesWorkbookAction error:', err)
    return { success: false as const, error: getErrorMessage(err) || 'Failed to import workbook' }
  }
}

/**
 * Server action to fetch complete data for Excel export of a specific division and month.
 */
export async function getSecondarySalesExportDataAction(division: string, monthYear: string) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error, salesEntries: [], stockists: [], products: [] }
    }
    const supabase = createAdminClient()

    // 1. Fetch sales entries for this division & month with pagination
    // Stable ORDER BY id and a thrown error on any failed page: the Excel file is never partial
    const allSales = await fetchAllWithPagination<SecondarySale>(() =>
      supabase
        .from('secondary_sales')
        .select('id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year')
        .ilike('division', division)
        .eq('month_year', monthYear)
    )

    // 2. Fetch stockists and products in parallel (all products for unified divisions like Kerala/Karnataka)
    const [stockistsRes, productsRes] = await Promise.all([
      supabase.from('stockists').select('*').ilike('division', division).eq('status', 'active'),
      isAllProductsDivision(division)
        ? supabase.from('products').select('*')
        : supabase.from('products').select('*').ilike('division', division)
    ])

    return {
      success: true,
      salesEntries: allSales,
      stockists: stockistsRes.data || [],
      products: productsRes.data || []
    }
  } catch (err) {
    return { success: false, error: getErrorMessage(err), salesEntries: [], stockists: [], products: [] }
  }
}

/**
 * Server action to fetch lean sales entries for any month for month comparison.
 */
export async function fetchMonthSalesAction(monthYear: string, division?: string) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error, salesEntries: [] }
    }
    const supabase = createAdminClient()

    let query = supabase
      .from('secondary_sales')
      .select('id, division, headquarters, stockist_name, product_name, category, nrv, sec_qty, fo_qty, sec_value, fo_value, total_value, month_year')
      .eq('month_year', monthYear)

    if (division && division !== 'ALL') {
      query = query.ilike('division', division)
    }

    // Stable ORDER BY id and a thrown error on any failed page (no partial months)
    const allSales = await fetchAllWithPagination<SecondarySale>(query)

    return { success: true, salesEntries: allSales }
  } catch (err) {
    return { success: false, error: getErrorMessage(err), salesEntries: [] }
  }
}


