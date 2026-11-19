import * as XLSX from 'xlsx'
import { getDefaultDivision } from '@/lib/config/tenant'

export interface ParsedStockist {
  name: string
  headquarters: string
  division: string
  isPlaceholder: boolean
}

export interface ParsedSalesEntry {
  division: string
  headquarters: string
  stockist_name: string
  product_name: string
  category: string
  nrv: number
  sec_qty: number
  fo_qty: number
  sec_value: number
  fo_value: number
  total_value: number
  month_year: string
}

export interface WorkbookParseResult {
  division: string
  monthYear: string
  productsCount: number
  stockistsCount: number
  entriesCount: number
  totalSecValue: number
  totalFoValue: number
  totalGrossValue: number
  stockists: ParsedStockist[]
  salesEntries: ParsedSalesEntry[]
}

function colLetterToIndex(colStr: string): number {
  let idx = 0
  for (let i = 0; i < colStr.length; i++) {
    idx = idx * 26 + (colStr.charCodeAt(i) - 64)
  }
  return idx - 1 // 0-indexed
}

/**
 * Parses an ALPHA-SEC or BETA-SEC Excel workbook buffer into structured stockists and secondary sales records.
 */
export function parseSecondarySalesWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  targetMonthYear?: string,
  divisionOverride?: string
): WorkbookParseResult {
  const wb = XLSX.read(buffer, { type: 'buffer' })

  // 1. Detect division
  let division = divisionOverride
  if (!division) {
    if (wb.SheetNames.includes('TN-ALPHA')) division = 'Alpha'
    else if (wb.SheetNames.includes('TAMILNADU')) division = 'Beta'
    else division = getDefaultDivision()
  }

  const summarySheetName = division === 'Alpha' ? 'TN-ALPHA' : 'TAMILNADU'
  const summarySheet = wb.Sheets[summarySheetName]
  if (!summarySheet) {
    throw new Error(
      `Summary sheet "${summarySheetName}" not found in workbook. Detected sheets: ${wb.SheetNames.join(', ')}`
    )
  }

  // 2. Detect month if not provided
  let monthYear = targetMonthYear
  if (!monthYear) {
    for (let r = 1; r <= 4; r++) {
      for (let c = 1; c <= 10; c++) {
        const cell = summarySheet[XLSX.utils.encode_cell({ r: r - 1, c: c - 1 })]
        if (cell && cell.v) {
          const str = String(cell.v).toUpperCase()
          const match = str.match(
            /(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)[^\d]*(\d{4})/
          )
          if (match) {
            const months = [
              'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
              'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
            ]
            const mIdx = months.indexOf(match[1]) + 1
            monthYear = `${match[2]}-${String(mIdx).padStart(2, '0')}`
            break
          }
        }
      }
      if (monthYear) break
    }
    if (!monthYear) monthYear = '2026-08'
  }

  const range = XLSX.utils.decode_range(summarySheet['!ref'] || 'A1:Z50')

  // 3. Extract products from summary sheet
  const prodCol = 2 // Col C
  const nrvCol = 3  // Col D
  const firstProdRow = 4 // Row 5 (0-indexed 4)
  const productsList: Array<{ rowIndex: number; name: string; nrv: number; category: string }> = []
  let currentCategory = 'Core Brands'

  for (let r = 4; r <= range.e.r; r++) {
    const pCell = summarySheet[XLSX.utils.encode_cell({ r, c: prodCol })]
    const nrvCell = summarySheet[XLSX.utils.encode_cell({ r, c: nrvCol })]
    if (!pCell || pCell.v === undefined || pCell.v === null) continue

    const pStr = String(pCell.v).trim()
    if (!pStr) continue

    // When we hit the 'CORE BRANDS' subtotal row, all subsequent rows are Non Core Brands!
    if (pStr.toUpperCase() === 'CORE BRANDS' || pStr.toUpperCase() === 'CORE') {
      currentCategory = 'Non Core Brands'
      continue
    } else if (pStr.toUpperCase().includes('NON CORE') || pStr.toUpperCase().includes('TOTAL')) {
      continue
    }

    let nrv = 0
    if (nrvCell && nrvCell.v !== undefined && nrvCell.v !== null) {
      nrv = parseFloat(nrvCell.v) || 0
    }

    productsList.push({
      rowIndex: r,
      name: pStr,
      nrv,
      category: currentCategory
    })
  }

  // 4. Parse HQ regional total column links from row 5 in summary sheet
  const hqTotalCols: Record<string, number> = {}
  for (let c = 4; c <= range.e.c; c++) {
    const cell = summarySheet[XLSX.utils.encode_cell({ r: firstProdRow, c })]
    if (cell && (cell.f || cell.v)) {
      const formula = String(cell.f || cell.v)
      const match = formula.match(/=?['"]?([A-Za-z0-9&_\-]+)['"]?!([A-Z]+)\d+/)
      if (match) {
        const sheetName = match[1]
        const colLetter = match[2]
        if (!hqTotalCols[sheetName]) {
          hqTotalCols[sheetName] = colLetterToIndex(colLetter)
        }
      }
    }
  }

  // Fallback: If no formula links found (e.g. values only), use sheet names directly
  if (Object.keys(hqTotalCols).length === 0) {
    const regionalSheetNames = wb.SheetNames.filter(
      s => !['TN-ALPHA', 'TAMILNADU', 'Sheet1', 'Sheet2'].includes(s)
    )
    for (const sName of regionalSheetNames) {
      const s = wb.Sheets[sName]
      if (s && s['!ref']) {
        const sRange = XLSX.utils.decode_range(s['!ref'])
        hqTotalCols[sName] = Math.max(4, sRange.e.c - 1)
      }
    }
  }

  const stockistsMaster: ParsedStockist[] = []
  const salesEntries: ParsedSalesEntry[] = []
  let totalSecVal = 0
  let totalFoVal = 0

  // 5. Iterate through each Headquarters Sheet
  for (const [hqName, totalColIdx] of Object.entries(hqTotalCols)) {
    const sheet = wb.Sheets[hqName]
    if (!sheet) continue

    // Identify stockists from column 4 (E) up to totalColIdx - 1
    const sheetStockists: Array<{
      name: string
      headquarters: string
      division: string
      isPlaceholder: boolean
      colSec: number
      colFo: number
    }> = []

    for (let c = 4; c < totalColIdx; c += 2) {
      const cell = sheet[XLSX.utils.encode_cell({ r: 2, c })] // Row 3
      if (cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') {
        const stkStr = String(cell.v).trim()
        const isPlaceholder = stkStr.startsWith('STK-') || stkStr.toUpperCase() === 'DIRECT'

        sheetStockists.push({
          name: stkStr,
          headquarters: hqName,
          division,
          isPlaceholder,
          colSec: c,
          colFo: c + 1
        })

        stockistsMaster.push({
          name: stkStr,
          headquarters: hqName,
          division,
          isPlaceholder
        })
      }
    }

    // Extract product entries for each stockist
    for (const prod of productsList) {
      const r = prod.rowIndex
      for (const stk of sheetStockists) {
        const secCell = sheet[XLSX.utils.encode_cell({ r, c: stk.colSec })]
        const foCell = sheet[XLSX.utils.encode_cell({ r, c: stk.colFo })]

        const secQty = secCell && secCell.v ? parseInt(secCell.v, 10) || 0 : 0
        const foQty = foCell && foCell.v ? parseInt(foCell.v, 10) || 0 : 0

        if (secQty > 0 || foQty > 0) {
          const secVal = Math.round(secQty * prod.nrv * 100) / 100
          const foVal = Math.round(foQty * prod.nrv * 100) / 100
          const totVal = Math.round((secVal + foVal) * 100) / 100

          totalSecVal += secVal
          totalFoVal += foVal

          salesEntries.push({
            division,
            headquarters: hqName,
            stockist_name: stk.name,
            product_name: prod.name,
            category: prod.category,
            nrv: prod.nrv,
            sec_qty: secQty,
            fo_qty: foQty,
            sec_value: secVal,
            fo_value: foVal,
            total_value: totVal,
            month_year: monthYear
          })
        }
      }
    }
  }

  return {
    division,
    monthYear,
    productsCount: productsList.length,
    stockistsCount: stockistsMaster.length,
    entriesCount: salesEntries.length,
    totalSecValue: Math.round(totalSecVal * 100) / 100,
    totalFoValue: Math.round(totalFoVal * 100) / 100,
    totalGrossValue: Math.round((totalSecVal + totalFoVal) * 100) / 100,
    stockists: stockistsMaster,
    salesEntries
  }
}
