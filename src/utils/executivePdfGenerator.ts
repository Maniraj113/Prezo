// src/utils/executivePdfGenerator.ts
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { MissingDetailsReport } from '@/services/reportsService'
import { getTenantBranding } from '@/lib/config/tenant'

export interface PdfExportOptions {
  reportId: string
  reportTitle: string
  division: string
  timeframe: string
  managerFilter: string
  repFilter: string
  headquartersFilter?: string
  territoryFilter?: string
  kpis: { label: string; value: string | number; sub: string }[]
  /** Report rows; the shape depends on reportId */
  data: unknown[]
}

function sanitizePdfString(str: string): string {
  if (!str) return ''
  return String(str)
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[\u20B9\u00B9]/g, '')
    .trim()
}

export function generateExecutivePdf(options: PdfExportOptions) {
  const {
    reportId,
    reportTitle,
    division,
    timeframe,
    managerFilter,
    repFilter,
    headquartersFilter,
    territoryFilter,
    kpis,
    data,
  } = options

  // 1. Initialize Landscape Document for executive tables
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const branding = getTenantBranding()

  // 2. Draw Top Executive Header Banner
  doc.setFillColor(15, 23, 42) // Slate 900
  doc.rect(0, 0, pageWidth, 24, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text((branding.name || 'FIELD INTELLIGENCE').toUpperCase(), 14, 11)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(203, 213, 225)
  doc.text('Executive Field Intelligence & Performance Audit', 14, 18)

  doc.setFontSize(8)
  doc.setTextColor(148, 163, 184)
  const dateStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  doc.text(`Confidential • Prepared for CEO • Generated: ${dateStr} IST`, pageWidth - 14, 14, { align: 'right' })

  // 3. Sub-header with Active Filters & Scope
  doc.setFillColor(241, 245, 249) // Slate 100
  doc.rect(14, 28, pageWidth - 28, 12, 'F')
  doc.setDrawColor(203, 213, 225)
  doc.rect(14, 28, pageWidth - 28, 12, 'S')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(15, 23, 42)
  doc.text(`REPORT: ${sanitizePdfString(reportTitle)}`, 18, 35)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  const hqVal = headquartersFilter || territoryFilter || 'ALL'
  const filterSummary = `Division: ${division}  |  Timeframe: ${timeframe}  |  Manager: ${managerFilter}  |  Rep: ${repFilter}  |  Headquarters: ${hqVal}`
  doc.text(filterSummary, pageWidth - 18, 35, { align: 'right' })

  // 4. Render KPI Cards
  let startY = 44
  if (kpis && kpis.length > 0) {
    const kpiCount = kpis.length
    const gap = 4
    const totalGap = (kpiCount - 1) * gap
    const cardWidth = (pageWidth - 28 - totalGap) / kpiCount
    const cardHeight = 16

    kpis.forEach((kpi, idx) => {
      const cardX = 14 + idx * (cardWidth + gap)
      doc.setFillColor(248, 250, 252)
      doc.roundedRect(cardX, startY, cardWidth, cardHeight, 2, 2, 'F')
      doc.setDrawColor(226, 232, 240)
      doc.roundedRect(cardX, startY, cardWidth, cardHeight, 2, 2, 'S')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setTextColor(100, 116, 139)
      doc.text(sanitizePdfString(kpi.label).toUpperCase(), cardX + 4, startY + 5)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(15, 23, 42)
      doc.text(sanitizePdfString(String(kpi.value)), cardX + 4, startY + 11)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(100, 116, 139)
      doc.text(sanitizePdfString(kpi.sub), cardX + 4, startY + 14.5)
    })

    startY += 20
  }

  // 5. Construct Clean Table Columns & Rows (No clutter, clean executive summary)
  let head: string[][] = []
  let body: (string | number)[][] = []

  switch (reportId) {
    case 'missing_details':
      head = [['Headquarters', 'Division', 'Representative', 'Area Manager', 'Total Doctors', 'Has Birthday', 'Missing Birthday %', 'Has Anniversary', 'Missing Anniversary %']]
      body = (data as MissingDetailsReport[]).map(item => [
        item.headquarters || item.territory,
        item.division,
        item.repName,
        item.areaManagerName,
        item.totalDoctors,
        item.withBirthday,
        `${item.missingBirthdayPct}%`,
        item.withAnniversary,
        `${item.missingAnniversaryPct}%`
      ])
      break

  }

  // 6. Generate Data Table with AutoTable
  autoTable(doc, {
    head: head,
    body: body,
    startY: startY,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14, top: 20, bottom: 16 },
    didDrawPage: (pageData) => {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(148, 163, 184)
      doc.text(`MeuAmor Pharmaceuticals Confidential Executive Report • Page ${pageData.pageNumber}`, 14, pageHeight - 8)
      doc.text(`Total Records: ${body.length}`, pageWidth - 14, pageHeight - 8, { align: 'right' })
    }
  })

  // 7. Save Document
  const sanitizedReportTitle = reportTitle.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()
  const fileName = `MeuAmor_Executive_${sanitizedReportTitle}_${new Date().toISOString().split('T')[0]}.pdf`
  doc.save(fileName)
}
