// src/utils/secondarySalesExcelExporter.ts
import * as XLSX from 'xlsx'
import { Stockist, SecondarySale, Product } from '@/types/database'

export interface DivisionBlueprint {
  summarySheet: string
  regionalSheets: string[]
  products: Array<{
    name: string
    nrv: number
    category: 'Core Brands' | 'Non Core Brands'
  }>
}

export const ALPHA_BLUEPRINT: DivisionBlueprint = {
  summarySheet: 'TN-ALPHA',
  regionalSheets: [
    'CHENNAI',
    'PONDY',
    'CUDALORE',
    'MADURAI',
    'TIRUNELVELI',
    'NAGERCOIL',
    'COIMBATORE',
    'ERODE',
    'KARUR',
    'TRICHY',
    'THANJAVUR&KUMBAKONAM',
    'DINDIGUL-THENI'
  ],
  products: [
    // Core Brands (16 products)
    { name: '3D FORT CM', nrv: 114.14, category: 'Core Brands' },
    { name: 'AGOGG OD', nrv: 151.07, category: 'Core Brands' },
    { name: 'ALTAMOXX DUO 625', nrv: 123.76, category: 'Core Brands' },
    { name: 'BAMBAST.', nrv: 102.73, category: 'Core Brands' },
    { name: 'BONESALIC  **', nrv: 181.77, category: 'Core Brands' },
    { name: 'EQUTRIXX -PV', nrv: 200.46, category: 'Core Brands' },
    { name: 'GABATRIXX', nrv: 202.4, category: 'Core Brands' },
    { name: 'TONLIV Tab', nrv: 341.62, category: 'Core Brands' },
    { name: 'CISSWALK', nrv: 108.98, category: 'Core Brands' },
    { name: 'GONZYMES', nrv: 138.99, category: 'Core Brands' },
    { name: 'NEFROTRIXX', nrv: 100.55, category: 'Core Brands' },
    { name: 'NEUROTIDE LC', nrv: 146.96, category: 'Core Brands' },
    { name: 'NEUROTIDE OD', nrv: 113.44, category: 'Core Brands' },
    { name: 'NEUROTIDE-NP', nrv: 138.99, category: 'Core Brands' },
    { name: 'TENDOTRIX', nrv: 219.8, category: 'Core Brands' },
    { name: 'MAAYAM', nrv: 101.84, category: 'Core Brands' },
    // Non-Core Brands (18 products)
    { name: '3D FORT TAB', nrv: 103.78, category: 'Non Core Brands' },
    { name: 'ESRABE  20', nrv: 74.77, category: 'Non Core Brands' },
    { name: 'ESRABE  D', nrv: 90.24, category: 'Non Core Brands' },
    { name: 'FEM -130', nrv: 132.78, category: 'Non Core Brands' },
    { name: 'GI - BAKT Cap', nrv: 126.9, category: 'Non Core Brands' },
    { name: 'NUSATRIXX-200', nrv: 277.97, category: 'Non Core Brands' },
    { name: 'REJUMINS  Tab', nrv: 90.24, category: 'Non Core Brands' },
    { name: 'AFTHUSS', nrv: 63.17, category: 'Non Core Brands' },
    { name: 'CALAMIS', nrv: 114.81, category: 'Non Core Brands' },
    { name: 'DERKEETO SHAMPOO', nrv: 170.17, category: 'Non Core Brands' },
    { name: 'DERKEETO SOAP', nrv: 95.4, category: 'Non Core Brands' },
    { name: 'EZFENAC GEL', nrv: 77.35, category: 'Non Core Brands' },
    { name: 'ESFIXX 200- LB', nrv: 114.81, category: 'Non Core Brands' },
    { name: 'ESFIXX OF', nrv: 138.99, category: 'Non Core Brands' },
    { name: 'FLAZACAR 6', nrv: 90.24, category: 'Non Core Brands' },
    { name: 'PLUZCEF 500', nrv: 316.48, category: 'Non Core Brands' },
    { name: 'LAAVO', nrv: 54.14, category: 'Non Core Brands' },
    { name: 'SIMKOOL SUS', nrv: 77.95, category: 'Non Core Brands' }
  ]
}

export const BETA_BLUEPRINT: DivisionBlueprint = {
  summarySheet: 'TAMILNADU',
  regionalSheets: [
    'CHENNAI',
    'PONDY',
    'CUDALORE',
    'VILLUPURAM',
    'TRICHY',
    'TANJORE-KKM',
    'MADURAI-DGL',
    'TNLY-NGKL',
    'ERODE-TIRUPUR',
    'COIM-POLLACHI'
  ],
  products: [
    // Core Brands (8 products)
    { name: '3D - FORTE Drops', nrv: 59.95, category: 'Core Brands' },
    { name: '3D - FORTE Syrup', nrv: 88.95, category: 'Core Brands' },
    { name: 'KAL FD', nrv: 115.29, category: 'Core Brands' },
    { name: 'REJUMINS DROPS', nrv: 39.0, category: 'Core Brands' },
    { name: 'REJUMINS Sy**', nrv: 112.16, category: 'Core Brands' },
    { name: 'F SAF Soft gel **', nrv: 125.05, category: 'Core Brands' },
    { name: 'REKOUNT', nrv: 512.43, category: 'Core Brands' },
    { name: 'REKOUNT-F', nrv: 317.13, category: 'Core Brands' },
    // Non Core Brands (13 products)
    { name: 'ALTAMOXX DUO DS', nrv: 83.65, category: 'Non Core Brands' },
    { name: 'ALTAMOXX FORT', nrv: 96.69, category: 'Non Core Brands' },
    { name: 'FERMAXX DROPS', nrv: 67.04, category: 'Non Core Brands' },
    { name: 'FERMAXX Sus', nrv: 113.61, category: 'Non Core Brands' },
    { name: 'FERMAXX Tab', nrv: 84.6, category: 'Non Core Brands' },
    { name: 'GI - BAKT Sachet', nrv: 14.83, category: 'Non Core Brands' },
    { name: 'JALDHOS Drops', nrv: 49.63, category: 'Non Core Brands' },
    { name: 'JALDHOS Syrup', nrv: 48.34, category: 'Non Core Brands' },
    { name: 'LAAVO JR', nrv: 110.87, category: 'Non Core Brands' },
    { name: 'TERCOF', nrv: 61.23, category: 'Non Core Brands' },
    { name: 'TONLIV SYP', nrv: 90.04, category: 'Non Core Brands' },
    { name: 'REJUMINS-IQ', nrv: 200.75, category: 'Non Core Brands' },
    { name: 'REJUMINS 4G', nrv: 116.67, category: 'Non Core Brands' }
  ]
}

/**
 * Generates an Excel workbook matching the EXACT structure of ALPHA-SEC.xlsx or BETA-SEC.xlsx
 */
export function generateSecondarySalesWorkbook(
  division: string,
  monthYear: string,
  stockists: Stockist[],
  salesEntries: SecondarySale[],
  availableProducts?: Product[]
): XLSX.WorkBook {
  const isAlpha = division.toLowerCase() === 'alpha'
  const bp = isAlpha ? ALPHA_BLUEPRINT : BETA_BLUEPRINT
  const summarySheetName = bp.summarySheet
  const regionalSheets = bp.regionalSheets

  // Products blueprint
  const products = bp.products.map(p => {
    if (availableProducts) {
      const match = availableProducts.find(
        ap => ap.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
              p.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
      )
      if (match && match.mrp) {
        return { ...p, nrv: Number(match.mrp) }
      }
    }
    return p
  })

  const wb = XLSX.utils.book_new()

  const getCanonicalHq = (rawHq: string): string => {
    const u = (rawHq || '').trim().toUpperCase()
    for (const s of regionalSheets) {
      if (s.toUpperCase() === u) return s
    }
    if (division.toLowerCase() === 'beta') {
      if (u.includes('TNLY') || u.includes('TIRUNEL') || u.includes('NGKL') || u.includes('NAGER')) return 'TNLY-NGKL'
      if (u.includes('COIM') || u.includes('POLLACHI')) return 'COIM-POLLACHI'
      if (u.includes('ERODE') || u.includes('TIRUPUR')) return 'ERODE-TIRUPUR'
      if (u.includes('MADURAI') || u.includes('DGL') || u.includes('DINDIGUL')) return 'MADURAI-DGL'
      if (u.includes('TANJ') || u.includes('THANJ') || u.includes('KKM') || u.includes('KUMBAKONAM')) return 'TANJORE-KKM'
    } else {
      if (u.includes('DINDIGUL') || u.includes('THENI')) return 'DINDIGUL-THENI'
      if (u.includes('THANJ') || u.includes('TANJ') || u.includes('KUMBAKONAM') || u.includes('KKM')) return 'THANJAVUR&KUMBAKONAM'
    }
    return rawHq.trim().toUpperCase()
  }

  // Stockists for this division grouped by HQ
  const hqStockistsMap = new Map<string, Stockist[]>()
  for (const hq of regionalSheets) {
    hqStockistsMap.set(hq, [])
  }

  for (const s of stockists) {
    if (s.division.toLowerCase() === division.toLowerCase()) {
      const canonicalHq = getCanonicalHq(s.headquarters)
      const list = hqStockistsMap.get(canonicalHq)
      if (list) {
        if (!list.some(existing => existing.name.trim().toUpperCase() === s.name.trim().toUpperCase())) {
          list.push(s)
        }
      }
    }
  }

  // Map sales entries by: `${canonicalHq}_${stockist}_${product}`
  const salesMap = new Map<string, { secQty: number; foQty: number }>()
  for (const e of salesEntries) {
    if (e.division.toLowerCase() === division.toLowerCase() && (monthYear === 'all' || e.month_year === monthYear)) {
      const normStk = e.stockist_name.trim().toUpperCase()
      const canonicalHq = getCanonicalHq(e.headquarters)
      const normProd = e.product_name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      const key = `${canonicalHq}_${normStk}_${normProd}`
      salesMap.set(key, {
        secQty: Number(e.sec_qty) || 0,
        foQty: Number(e.fo_qty) || 0
      })

      // Ensure stockist is registered in sheet if not already added
      const list = hqStockistsMap.get(canonicalHq)
      if (list && !list.some(s => s.name.trim().toUpperCase() === normStk)) {
        list.push({
          id: e.stockist_id || normStk,
          name: e.stockist_name,
          headquarters: canonicalHq,
          division: e.division,
          is_placeholder: e.stockist_name.startsWith('STK-') || e.stockist_name.toUpperCase() === 'DIRECT',
          status: 'active'
        } as Stockist)
      }
    }
  }

  const coreProducts = products.filter(p => p.category === 'Core Brands')
  const nonCoreProducts = products.filter(p => p.category === 'Non Core Brands')

  // Map each regional sheet's total column letters for summary sheet formulas
  const hqTotalCols: Record<string, { colSecLetter: string; colFoLetter: string }> = {}

  // 1. Generate each Regional Headquarters Sheet
  for (const hq of regionalSheets) {
    const ws: XLSX.WorkSheet = {}
    const stks = hqStockistsMap.get(hq.toUpperCase()) || []

    const setCell = (r: number, c: number, val: string | number | null | undefined, type = 's', formula: string | null = null) => {
      const cellRef = XLSX.utils.encode_cell({ r, c })
      if (formula) {
        ws[cellRef] = { t: 'n', f: formula }
      } else if (type === 'n') {
        ws[cellRef] = { t: 'n', v: Number(val) || 0 }
      } else {
        ws[cellRef] = { t: 's', v: String(val ?? '') }
      }
    }

    // Row 2: Title
    setCell(1, 1, isAlpha ? hq : `SEC VS FREE OFFER -STK-WISE-${hq}`)

    // Row 3: Column Headers
    setCell(2, 1, 'S.NO')
    setCell(2, 2, 'PRODUCTS')
    setCell(2, 3, 'NRV')

    // Stockist columns starting at column 4 (Col E)
    let curCol = 4
    for (const stk of stks) {
      setCell(2, curCol, stk.name)
      setCell(3, curCol, 'SEC')
      setCell(3, curCol + 1, 'F.O')
      curCol += 2
    }

    // Regional Total column
    const totalColSec = curCol
    const totalColFo = curCol + 1
    setCell(2, totalColSec, isAlpha ? hq : 'TOTAL')
    setCell(3, totalColSec, 'SEC')
    setCell(3, totalColFo, 'F.O')

    hqTotalCols[hq] = {
      colSecLetter: XLSX.utils.encode_col(totalColSec),
      colFoLetter: XLSX.utils.encode_col(totalColFo)
    }

    // Product rows
    let curRow = 4 // Row 5 (0-indexed 4)
    let sNo = 1

    // Core Brands
    const coreStartRow = curRow + 1
    for (const prod of coreProducts) {
      setCell(curRow, 1, sNo++, 'n')
      setCell(curRow, 2, prod.name)
      setCell(curRow, 3, prod.nrv, 'n')

      const secColLetters: string[] = []
      const foColLetters: string[] = []

      let sc = 4
      const normP = prod.name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      for (const stk of stks) {
        const normStk = stk.name.trim().toUpperCase()
        const sale = salesMap.get(`${hq.toUpperCase()}_${normStk}_${normP}`) || { secQty: 0, foQty: 0 }
        if (sale.secQty > 0) setCell(curRow, sc, sale.secQty, 'n')
        if (sale.foQty > 0) setCell(curRow, sc + 1, sale.foQty, 'n')

        secColLetters.push(XLSX.utils.encode_cell({ r: curRow, c: sc }))
        foColLetters.push(XLSX.utils.encode_cell({ r: curRow, c: sc + 1 }))
        sc += 2
      }

      if (secColLetters.length > 0) {
        setCell(curRow, totalColSec, 0, 'n', `SUM(${secColLetters.join(',')})`)
        setCell(curRow, totalColFo, 0, 'n', `SUM(${foColLetters.join(',')})`)
      } else {
        setCell(curRow, totalColSec, 0, 'n')
        setCell(curRow, totalColFo, 0, 'n')
      }

      curRow++
    }
    const coreEndRow = curRow

    // Core Subtotal Row
    const coreSubtotalRow = curRow + 1
    setCell(curRow, 2, 'CORE BRANDS')
    for (let c = 4; c <= totalColFo; c++) {
      const colL = XLSX.utils.encode_col(c)
      setCell(curRow, c, 0, 'n', `SUMPRODUCT($D$${coreStartRow}:$D$${coreEndRow},${colL}$${coreStartRow}:${colL}$${coreEndRow})/100000`)
    }
    curRow++

    // Non-Core Brands
    const nonCoreStartRow = curRow + 1
    for (const prod of nonCoreProducts) {
      setCell(curRow, 1, sNo++, 'n')
      setCell(curRow, 2, prod.name)
      setCell(curRow, 3, prod.nrv, 'n')

      const secColLetters: string[] = []
      const foColLetters: string[] = []

      let sc = 4
      const normP = prod.name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      for (const stk of stks) {
        const normStk = stk.name.trim().toUpperCase()
        const sale = salesMap.get(`${hq.toUpperCase()}_${normStk}_${normP}`) || { secQty: 0, foQty: 0 }
        if (sale.secQty > 0) setCell(curRow, sc, sale.secQty, 'n')
        if (sale.foQty > 0) setCell(curRow, sc + 1, sale.foQty, 'n')

        secColLetters.push(XLSX.utils.encode_cell({ r: curRow, c: sc }))
        foColLetters.push(XLSX.utils.encode_cell({ r: curRow, c: sc + 1 }))
        sc += 2
      }

      if (secColLetters.length > 0) {
        setCell(curRow, totalColSec, 0, 'n', `SUM(${secColLetters.join(',')})`)
        setCell(curRow, totalColFo, 0, 'n', `SUM(${foColLetters.join(',')})`)
      } else {
        setCell(curRow, totalColSec, 0, 'n')
        setCell(curRow, totalColFo, 0, 'n')
      }

      curRow++
    }
    const nonCoreEndRow = curRow

    // Non-Core Subtotal Row
    const nonCoreSubtotalRow = curRow + 1
    setCell(curRow, 2, 'NON CORE BRANDS')
    for (let c = 4; c <= totalColFo; c++) {
      const colL = XLSX.utils.encode_col(c)
      setCell(curRow, c, 0, 'n', `SUMPRODUCT($D$${nonCoreStartRow}:$D$${nonCoreEndRow},${colL}$${nonCoreStartRow}:${colL}$${nonCoreEndRow})/100000`)
    }
    curRow++

    // Total Row
    setCell(curRow, 2, 'TOTAL')
    for (let c = 4; c <= totalColFo; c++) {
      const colL = XLSX.utils.encode_col(c)
      setCell(curRow, c, 0, 'n', `${colL}${coreSubtotalRow}+${colL}${nonCoreSubtotalRow}`)
    }

    // Set Column Widths (!cols)
    const cols: XLSX.ColInfo[] = [
      { wch: 4 },  // A: blank
      { wch: 6 },  // B: S.NO
      { wch: 28 }, // C: PRODUCTS
      { wch: 10 }, // D: NRV
    ]
    for (let c = 4; c <= totalColFo; c++) {
      cols.push({ wch: 10 }) // SEC & F.O numeric columns
    }
    ws['!cols'] = cols

    // Merges for header titles and stockist pair headers (!merges)
    const merges: XLSX.Range[] = [
      // Title row: row 2 (index 1), col 1 to 3
      { s: { r: 1, c: 1 }, e: { r: 1, c: 3 } }
    ]
    // Merge stockist names across SEC and FO columns in row 3 (r: 2)
    let mCol = 4
    for (let i = 0; i < stks.length; i++) {
      merges.push({ s: { r: 2, c: mCol }, e: { r: 2, c: mCol + 1 } })
      mCol += 2
    }
    // Merge regional total header across SEC & FO
    merges.push({ s: { r: 2, c: totalColSec }, e: { r: 2, c: totalColFo } })
    ws['!merges'] = merges

    ws['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: curRow + 1, c: totalColFo + 2 }
    })

    XLSX.utils.book_append_sheet(wb, ws, hq)
  }

  // 2. Generate Summary Sheet
  const sumWs: XLSX.WorkSheet = {}
  const setSumCell = (r: number, c: number, val: string | number | null | undefined, type = 's', formula: string | null = null) => {
    const cellRef = XLSX.utils.encode_cell({ r, c })
    if (formula) {
      sumWs[cellRef] = { t: 'n', f: formula }
    } else if (type === 'n') {
      sumWs[cellRef] = { t: 'n', v: Number(val) || 0 }
    } else {
      sumWs[cellRef] = { t: 's', v: String(val ?? '') }
    }
  }

  // Row 2: Title
  setSumCell(1, 1, `${division.toUpperCase()} DIVISION - SECONDARY SALES & F.O DETAILS FOR THE MONTH OF ${monthYear}`)

  // Row 3: Headers
  setSumCell(2, 1, 'S.NO')
  setSumCell(2, 2, 'PRODUCTS')
  setSumCell(2, 3, 'NRV')

  let curSumCol = 4
  const hqSumColMap: Record<string, { sec: number; fo: number }> = {}
  for (const hq of regionalSheets) {
    setSumCell(2, curSumCol, hq)
    setSumCell(3, curSumCol, 'SEC')
    setSumCell(3, curSumCol + 1, 'F.O')
    hqSumColMap[hq] = { sec: curSumCol, fo: curSumCol + 1 }
    curSumCol += 2
  }

  // Grand Total Columns
  const sumTotalSecCol = curSumCol
  const sumTotalFoCol = curSumCol + 1
  const sumTotalSecValCol = curSumCol + 2
  const sumTotalFoValCol = curSumCol + 3
  const sumGrossTotalCol = curSumCol + 4

  setSumCell(2, sumTotalSecCol, 'TOTAL SEC')
  setSumCell(2, sumTotalFoCol, 'TOTAL F.O')
  setSumCell(2, sumTotalSecValCol, 'TOTAL SEC VAL')
  setSumCell(2, sumTotalFoValCol, 'TOTAL F.O VAL')
  setSumCell(2, sumGrossTotalCol, 'GROSS TOTAL')

  setSumCell(3, sumTotalSecCol, 'SEC')
  setSumCell(3, sumTotalFoCol, 'F.O')
  setSumCell(3, sumTotalSecValCol, 'SEC VAL')
  setSumCell(3, sumTotalFoValCol, 'FO VAL')
  setSumCell(3, sumGrossTotalCol, 'GROSS')

  let curSumRow = 4
  let sNoSum = 1

  // Core Products
  const sumCoreStartRow = curSumRow + 1
  for (const prod of coreProducts) {
    setSumCell(curSumRow, 1, sNoSum++, 'n')
    setSumCell(curSumRow, 2, prod.name)
    setSumCell(curSumRow, 3, prod.nrv, 'n')

    const secHqCells: string[] = []
    const foHqCells: string[] = []

    for (const hq of regionalSheets) {
      const regInfo = hqTotalCols[hq]
      const sumCols = hqSumColMap[hq]
      const row1Idx = curSumRow + 1

      const secFormula = `'${hq}'!${regInfo.colSecLetter}${row1Idx}`
      const foFormula = `'${hq}'!${regInfo.colFoLetter}${row1Idx}`
      setSumCell(curSumRow, sumCols.sec, 0, 'n', secFormula)
      setSumCell(curSumRow, sumCols.fo, 0, 'n', foFormula)

      secHqCells.push(XLSX.utils.encode_cell({ r: curSumRow, c: sumCols.sec }))
      foHqCells.push(XLSX.utils.encode_cell({ r: curSumRow, c: sumCols.fo }))
    }

    const r1 = curSumRow + 1
    setSumCell(curSumRow, sumTotalSecCol, 0, 'n', `SUM(${secHqCells.join(',')})`)
    setSumCell(curSumRow, sumTotalFoCol, 0, 'n', `SUM(${foHqCells.join(',')})`)
    setSumCell(curSumRow, sumTotalSecValCol, 0, 'n', `ROUND(${XLSX.utils.encode_col(sumTotalSecCol)}${r1}*$D$${r1},2)`)
    setSumCell(curSumRow, sumTotalFoValCol, 0, 'n', `ROUND(${XLSX.utils.encode_col(sumTotalFoCol)}${r1}*$D$${r1},2)`)
    setSumCell(curSumRow, sumGrossTotalCol, 0, 'n', `${XLSX.utils.encode_col(sumTotalSecValCol)}${r1}+${XLSX.utils.encode_col(sumTotalFoValCol)}${r1}`)

    curSumRow++
  }
  const sumCoreEndRow = curSumRow

  // Core Brands Subtotal Row
  const sumCoreSubtotalRow = curSumRow + 1
  setSumCell(curSumRow, 2, 'CORE BRANDS')
  for (let c = 4; c <= sumTotalFoCol; c++) {
    const colL = XLSX.utils.encode_col(c)
    setSumCell(curSumRow, c, 0, 'n', `SUMPRODUCT($D$${sumCoreStartRow}:$D$${sumCoreEndRow},${colL}$${sumCoreStartRow}:${colL}$${sumCoreEndRow})/100000`)
  }
  curSumRow++

  // Non-Core Products
  const sumNonCoreStartRow = curSumRow + 1
  for (const prod of nonCoreProducts) {
    setSumCell(curSumRow, 1, sNoSum++, 'n')
    setSumCell(curSumRow, 2, prod.name)
    setSumCell(curSumRow, 3, prod.nrv, 'n')

    const secHqCells: string[] = []
    const foHqCells: string[] = []

    for (const hq of regionalSheets) {
      const regInfo = hqTotalCols[hq]
      const sumCols = hqSumColMap[hq]
      const row1Idx = curSumRow + 1

      const secFormula = `'${hq}'!${regInfo.colSecLetter}${row1Idx}`
      const foFormula = `'${hq}'!${regInfo.colFoLetter}${row1Idx}`
      setSumCell(curSumRow, sumCols.sec, 0, 'n', secFormula)
      setSumCell(curSumRow, sumCols.fo, 0, 'n', foFormula)

      secHqCells.push(XLSX.utils.encode_cell({ r: curSumRow, c: sumCols.sec }))
      foHqCells.push(XLSX.utils.encode_cell({ r: curSumRow, c: sumCols.fo }))
    }

    const r1 = curSumRow + 1
    setSumCell(curSumRow, sumTotalSecCol, 0, 'n', `SUM(${secHqCells.join(',')})`)
    setSumCell(curSumRow, sumTotalFoCol, 0, 'n', `SUM(${foHqCells.join(',')})`)
    setSumCell(curSumRow, sumTotalSecValCol, 0, 'n', `ROUND(${XLSX.utils.encode_col(sumTotalSecCol)}${r1}*$D$${r1},2)`)
    setSumCell(curSumRow, sumTotalFoValCol, 0, 'n', `ROUND(${XLSX.utils.encode_col(sumTotalFoCol)}${r1}*$D$${r1},2)`)
    setSumCell(curSumRow, sumGrossTotalCol, 0, 'n', `${XLSX.utils.encode_col(sumTotalSecValCol)}${r1}+${XLSX.utils.encode_col(sumTotalFoValCol)}${r1}`)

    curSumRow++
  }
  const sumNonCoreEndRow = curSumRow

  // Non-Core Brands Subtotal Row
  const sumNonCoreSubtotalRow = curSumRow + 1
  setSumCell(curSumRow, 2, 'NON CORE BRANDS')
  for (let c = 4; c <= sumTotalFoCol; c++) {
    const colL = XLSX.utils.encode_col(c)
    setSumCell(curSumRow, c, 0, 'n', `SUMPRODUCT($D$${sumNonCoreStartRow}:$D$${sumNonCoreEndRow},${colL}$${sumNonCoreStartRow}:${colL}$${sumNonCoreEndRow})/100000`)
  }
  curSumRow++

  // Total Row
  setSumCell(curSumRow, 2, 'TOTAL')
  for (let c = 4; c <= sumTotalFoCol; c++) {
    const colL = XLSX.utils.encode_col(c)
    setSumCell(curSumRow, c, 0, 'n', `${colL}${sumCoreSubtotalRow}+${colL}${sumNonCoreSubtotalRow}`)
  }

  // Summary Column Widths (!cols)
  const sumCols: XLSX.ColInfo[] = [
    { wch: 4 },  // A: blank
    { wch: 6 },  // B: S.NO
    { wch: 28 }, // C: PRODUCTS
    { wch: 10 }, // D: NRV
  ]
  for (let c = 4; c <= sumGrossTotalCol; c++) {
    sumCols.push({ wch: 12 })
  }
  sumWs['!cols'] = sumCols

  // Summary Merges (!merges)
  const sumMerges: XLSX.Range[] = [
    // Title row: row 2 (index 1), col 1 to 5
    { s: { r: 1, c: 1 }, e: { r: 1, c: 5 } }
  ]
  // Merge regional headquarters across SEC and FO in row 3 (r: 2)
  for (const hq of regionalSheets) {
    const cols = hqSumColMap[hq]
    if (cols) {
      sumMerges.push({ s: { r: 2, c: cols.sec }, e: { r: 2, c: cols.fo } })
    }
  }
  sumWs['!merges'] = sumMerges

  sumWs['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: curSumRow + 1, c: sumGrossTotalCol + 2 }
  })

  XLSX.utils.book_append_sheet(wb, sumWs, summarySheetName)

  return wb
}

/**
 * Triggers browser download of the exact-format secondary sales Excel workbook.
 */
export function downloadSecondarySalesExcel(
  division: string,
  monthYear: string,
  stockists: Stockist[],
  salesEntries: SecondarySale[],
  availableProducts?: Product[]
) {
  const wb = generateSecondarySalesWorkbook(
    division,
    monthYear,
    stockists,
    salesEntries,
    availableProducts
  )
  const fileName = `${division.toUpperCase()}-SEC-${monthYear}.xlsx`
  XLSX.writeFile(wb, fileName)
}
