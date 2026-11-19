// src/components/reports/ExecutiveReportsClient.tsx
// Executive Reports. Every filter, chip and page is in the URL; the server returns only the
// visible rows plus counts (rpt_missing_details). The Work details report loads itself, month by month.
'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { ReportsScreen, ReportsParams, MissingRow } from '@/services/reportsScreen'
import { getMissingDetailsDoctorsAction } from '@/app/dashboard/reports/actions'
import { AlertOctagon, Award, Layers, Calendar, Activity, Download, Loader2, CheckCircle2 } from 'lucide-react'
import { getTenantDivisions, getTenantBranding } from '@/lib/config/tenant'

// Modular Components
import { ExecutiveOverviewDashboard } from './ExecutiveOverviewDashboard'
import { ExecutiveReportTables } from './ExecutiveReportTables'
import { WorkDetailsReport } from './WorkDetailsReport'
import { ReportDrilldownModal, DrilldownModalData } from './ReportDrilldownModal'
import { LoadingOverlay } from '@/components/ui/LoadingOverlay'
import { Pagination } from '@/components/ui/Pagination'

interface Props {
  data: ReportsScreen
  userRole: string
  todayIST: string
  /** A division manager sees only their own division */
  lockedDivision?: string | null
}

export type ReportTab =
  | 'work_details'
  | 'missing_details'

// Reports kept for the weekly / monthly review. Prescription continuity was replaced by Work details
// (visits, leave and meetings by day) because sales are not the focus now. Unbilled committed, rep sales,
// area manager performance, weekly team review, non-converting accounts and zero-return calls were removed
// earlier: the CEO Command Center covers them with numbers.
export const REPORT_OPTIONS = [
  { id: 'work_details', label: '1. Work details: reps and area managers', sub: 'Every day of the month: visits, leave, meetings and days with no update', icon: Activity },
  { id: 'missing_details', label: '2. Missing Birthday & Anniversary', sub: 'Missing relationship dates by headquarters', icon: Layers },
]

/** Fixed periods + the last 12 months, generated from today (IST) instead of a hard-coded list. */
export const TIMEFRAME_OPTIONS: { id: string; label: string }[] = (() => {
  const base = [
    { id: 'all', label: 'All Time' },
    { id: 'this_month', label: 'This Month' },
    { id: 'last_month', label: 'Last Month' },
    { id: 'last_30_days', label: 'Last 30 Days' },
    { id: 'this_year', label: 'This Year' },
  ]
  const now = new Date(Date.now() + 5.5 * 3600 * 1000)
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1 - i, 1))
    return {
      id: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    }
  })
  return [...base, ...months]
})()

function toQuery(p: ReportsParams): string {
  const q = new URLSearchParams()
  if (p.division !== 'ALL') q.set('division', p.division)
  if (p.timeframe !== 'all') q.set('timeframe', p.timeframe)
  if (p.tab !== 'work_details') q.set('tab', p.tab)
  if (p.mgr !== 'ALL') q.set('mgr', p.mgr)
  if (p.rep !== 'ALL') q.set('rep', p.rep)
  if (p.terr !== 'ALL') q.set('terr', p.terr)
  if (p.page > 1) q.set('page', String(p.page))
  return q.toString()
}

export function ExecutiveReportsClient({ data, todayIST, lockedDivision }: Props) {
  const p = data.params
  const activeTab: ReportTab = p.tab
  const divisionFilter = p.division
  const timeframeFilter = p.timeframe
  const selectedManager = p.mgr
  const selectedRep = p.rep
  const selectedTerritory = p.terr
  const pageSize = 10
  const [toastNotification, setToastNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [drilldownData, setDrilldownData] = useState<DrilldownModalData | null>(null)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Every change goes through the URL; the server answers with the new page and counts
  const navigate = (patch: Partial<ReportsParams>) => {
    const next: ReportsParams = { ...p, ...patch, page: patch.page ?? 1 }
    startTransition(() => {
      router.push(`/dashboard/reports?${toQuery(next)}`, { scroll: false })
    })
  }
  const handleDivisionChange = (newDivision: string) => navigate({ division: newDivision, mgr: 'ALL', rep: 'ALL', terr: 'ALL' })
  const handleTimeframeChange = (newTimeframe: string) => navigate({ timeframe: newTimeframe })
  const handleTabSelect = (tab: ReportTab) => navigate({ tab })
  const setCurrentPage = (page: number) => navigate({ page })

  // Drill-down: one rep's doctors, loaded when opened
  const openMissingDrilldown = async (row: { repId: string; repName: string; headquarters?: string; territory: string; division: string; areaManagerName: string }) => {
    const res = await getMissingDetailsDoctorsAction({ repId: row.repId, timeframe: timeframeFilter })
    if (!res.success) {
      setToastNotification({ type: 'error', message: res.error })
      setTimeout(() => setToastNotification(null), 4000)
      return
    }
    const hq = row.headquarters || row.territory
    setDrilldownData({
      title: 'Doctors Missing Birthday or Anniversary',
      subtitle: `${row.repName} • ${hq} (${row.division}) • Manager: ${row.areaManagerName}`,
      repName: row.repName, territory: hq, division: row.division, areaManager: row.areaManagerName,
      doctors: res.doctors,
    })
  }

  // Cards for the Missing tab: numbers come from the server (division scope)
  const missingRowsAll = data.missingAll
  const totalDocs = missingRowsAll.reduce((a, b) => a + b.totalDoctors, 0)
  const withBday = missingRowsAll.reduce((a, b) => a + b.withBirthday, 0)
  const withAnniv = missingRowsAll.reduce((a, b) => a + b.withAnniversary, 0)
  const contextualStats = [
    { label: 'Total Doctors in Pool', value: totalDocs, sub: 'Active doctor master', color: '#0F172A' },
    { label: 'With Birthday', value: withBday, sub: `${totalDocs > 0 ? Math.round(((totalDocs - withBday) / totalDocs) * 100) : 0}% missing`, color: '#16A34A' },
    { label: 'With Anniversary', value: withAnniv, sub: `${totalDocs > 0 ? Math.round(((totalDocs - withAnniv) / totalDocs) * 100) : 0}% missing`, color: '#2563EB' },
    { label: 'Missing Both Dates', value: totalDocs - Math.min(withBday, withAnniv), sub: 'Doctors needing date capture', color: '#EF4444' },
  ]

  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true)
      // Loaded on demand: keeps jsPDF + autotable out of the reports bundle
      const { generateExecutivePdf } = await import('@/utils/executivePdfGenerator')
      const currentReportMeta = REPORT_OPTIONS.find(r => r.id === activeTab)!
      generateExecutivePdf({
        reportId: activeTab,
        reportTitle: currentReportMeta.label,
        division: divisionFilter,
        timeframe: TIMEFRAME_OPTIONS.find(t => t.id === timeframeFilter)?.label || 'All Time',
        managerFilter: selectedManager,
        repFilter: selectedRep,
        territoryFilter: selectedTerritory,
        kpis: contextualStats,
        data: data.missingAll
      })
    } catch (err) {
      console.error('Error generating PDF:', err)
      setToastNotification({ type: 'error', message: 'Failed to generate PDF. Please try again.' })
      setTimeout(() => setToastNotification(null), 4000)
    } finally {
      setIsExportingPdf(false)
    }
  }

  const totalItems = data.total
  const safeCurrentPage = p.page
  const paginatedItems = data.missingRows
  const allAreaManagers = data.filters.managers
  const allReps = data.filters.reps
  const allTerritories = data.filters.territories

  const activeReportMeta = REPORT_OPTIONS.find(r => r.id === activeTab)!
  const isWork = activeTab === 'work_details'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '3rem' }}>
      {/* Global Print & PDF Styles */}
      <style>{`
        @media print {
          body {
            background: #ffffff !important;
            color: #000000 !important;
            font-size: 11pt !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          nav, aside, header, .no-print, button, select, input {
            display: none !important;
          }
          .print-only-header {
            display: block !important;
            margin-bottom: 20px !important;
            border-bottom: 2px solid #0f172a !important;
            padding-bottom: 12px !important;
          }
          .print-container {
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 9.5pt !important;
          }
          th, td {
            border: 1px solid #cbd5e1 !important;
            padding: 6px 8px !important;
            color: #000000 !important;
          }
          th {
            background: #f1f5f9 !important;
            font-weight: 700 !important;
          }
          tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
        .print-only-header {
          display: none;
        }
      `}</style>

      {/* ── Official Executive Print Header (Only visible on PDF/Print) ── */}
      <div className="print-only-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '18pt', fontWeight: 900, color: '#0F172A', margin: 0, textTransform: 'uppercase', letterSpacing: '-0.02em' }}>
              {(getTenantBranding().name || 'FIELD INTELLIGENCE').toUpperCase()}
            </h1>
            <h2 style={{ fontSize: '12pt', fontWeight: 700, color: '#2563EB', margin: '4px 0 0 0' }}>
              Executive Field Intelligence &amp; Performance Audit
            </h2>
          </div>
          <div style={{ textAlign: 'right', fontSize: '9pt', color: '#64748B' }}>
            <div><strong>Confidential Executive Document</strong></div>
            <div>Prepared for: Chief Executive Officer</div>
            <div>Generated: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} IST</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '12px', marginTop: '10px', fontSize: '9.5pt', color: '#334155', background: '#F1F5F9', padding: '6px 10px', borderRadius: '4px' }}>
          <span><strong>Report:</strong> {REPORT_OPTIONS.find(r => r.id === activeTab)?.label}</span>
          <span>•</span>
          <span><strong>Division:</strong> {divisionFilter}</span>
          <span>•</span>
          <span><strong>Timeframe:</strong> {TIMEFRAME_OPTIONS.find(t => t.id === timeframeFilter)?.label}</span>
          {selectedManager !== 'ALL' && (
            <>
              <span>•</span>
              <span><strong>Manager:</strong> {selectedManager}</span>
            </>
          )}
          {selectedRep !== 'ALL' && (
            <>
              <span>•</span>
              <span><strong>Rep:</strong> {selectedRep}</span>
            </>
          )}
        </div>
      </div>

      {/* ── Top Header Banner & Filter Controls ── */}
      <div className="no-print" style={{
        background: '#fff',
        borderRadius: '1.25rem',
        padding: '1.25rem 1.5rem',
        border: '1px solid rgba(0,0,0,0.06)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            width: '42px', height: '42px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #0F172A, #334155)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', boxShadow: '0 4px 12px rgba(15,23,42,0.15)'
          }}>
            <Award size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em', margin: 0 }}>
              Executive Reports
            </h1>
            <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '2px 0 0 0' }}>
              Management & headquarters rollups with accurate live data.
            </p>
          </div>
        </div>

        {/* Division, Timeframe Selectors & PDF Export (Missing tab; Work details has its own filters) */}
        {!isWork && <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Timeframe Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', background: '#F8FAFC', border: '1px solid #CBD5E1', padding: '0.25rem 0.5rem', borderRadius: '0.75rem' }}>
            <Calendar size={14} color="#64748B" />
            <select
              value={timeframeFilter}
              onChange={e => handleTimeframeChange(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#0F172A',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {TIMEFRAME_OPTIONS.map(tf => (
                <option key={tf.id} value={tf.id}>{tf.label}</option>
              ))}
            </select>
          </div>

          {/* Division Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', background: '#F1F5F9', padding: '0.25rem', borderRadius: '0.75rem' }}>
            {['ALL', ...getTenantDivisions()].map(div => (
              <button
                key={div}
                onClick={() => handleDivisionChange(div)}
                style={{
                  padding: '0.375rem 0.875rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: 'none',
                  background: divisionFilter === div ? '#0F172A' : 'transparent',
                  color: divisionFilter === div ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                {div === 'ALL' ? 'All Divisions' : div}
              </button>
            ))}
          </div>

          {/* 1-Click Export PDF Button */}
          <button
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              background: '#2563EB',
              color: '#ffffff',
              border: 'none',
              padding: '0.45rem 0.875rem',
              borderRadius: '0.75rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: isExportingPdf ? 'not-allowed' : 'pointer',
              opacity: isExportingPdf ? 0.7 : 1,
              boxShadow: '0 2px 6px rgba(37,99,235,0.25)',
              transition: 'all 0.15s ease'
            }}
          >
            {isExportingPdf ? (
              <>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Generating PDF...
              </>
            ) : (
              <>
                <Download size={14} /> Download PDF
              </>
            )}
          </button>
        </div>}
      </div>

      {/* ── MODULAR DASHBOARD: 4 KPI CARDS & VISUAL CHARTS (CHARTS ONLY FOR REPORT #1) ── */}
      {!isWork && <ExecutiveOverviewDashboard contextualStats={contextualStats} />}


      {/* ── Dropdown Controls & Filters ── */}
      <div className="no-print" style={{
        background: '#fff',
        borderRadius: '1.25rem',
        padding: '1.25rem 1.5rem',
        border: '1px solid rgba(0,0,0,0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          
          {/* 1. Report Selector Dropdown */}
          <div>
            <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
              Select Report View
            </label>
            <select
              value={activeTab}
              onChange={e => handleTabSelect(e.target.value as ReportTab)}
              style={{
                width: '100%',
                padding: '0.625rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1.5px solid #0F172A',
                background: '#F8FAFC',
                fontSize: '0.8125rem',
                fontWeight: 700,
                color: '#0F172A',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {REPORT_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Area Manager Dropdown Filter */}
          {!isWork && <div>
            <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
              Filter Area Manager
            </label>
            <select
              value={selectedManager}
              onChange={e => navigate({ mgr: e.target.value })}
              style={{
                width: '100%',
                padding: '0.625rem 0.875rem',
                borderRadius: '0.625rem',
                border: '1px solid #CBD5E1',
                background: '#fff',
                fontSize: '0.8125rem',
                color: '#0F172A',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Area Managers</option>
              {allAreaManagers.map(mgr => (
                <option key={mgr} value={mgr}>{mgr}</option>
              ))}
            </select>
          </div>}

          {/* 3. Rep Dropdown Filter */}
          {!isWork && (
            <div>
              <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
                Filter Rep
              </label>
              <select
                value={selectedRep}
                onChange={e => navigate({ rep: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.625rem 0.875rem',
                  borderRadius: '0.625rem',
                  border: '1px solid #CBD5E1',
                  background: '#fff',
                  fontSize: '0.8125rem',
                  color: '#0F172A',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">All Reps</option>
                {allReps.map(rep => (
                  <option key={rep} value={rep}>{rep}</option>
                ))}
              </select>
            </div>
          )}

          {/* 4. Headquarter Dropdown Filter */}
          {!isWork && (
            <div>
              <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
                Filter Headquarter
              </label>
              <select
                value={selectedTerritory}
                onChange={e => navigate({ terr: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.625rem 0.875rem',
                  borderRadius: '0.625rem',
                  border: '1px solid #CBD5E1',
                  background: '#fff',
                  fontSize: '0.8125rem',
                  color: '#0F172A',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">All Headquarters</option>
                {allTerritories.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div style={{ fontSize: '0.75rem', color: '#64748B', borderTop: '1px solid #F1F5F9', paddingTop: '0.5rem' }}>
          <strong>Report Scope:</strong> {activeReportMeta.sub}{isWork ? '' : ` (${TIMEFRAME_OPTIONS.find(t => t.id === timeframeFilter)?.label})`}
        </div>
      </div>

      {/* ── WORK DETAILS (own filters, month by month) ── */}
      {isWork && <WorkDetailsReport todayIST={todayIST} divisions={getTenantDivisions()} lockedDivision={lockedDivision} />}

      {/* ── MISSING BIRTHDAY & ANNIVERSARY ── */}
      {!isWork && (
      <div style={{
        background: '#fff',
        borderRadius: '1.25rem',
        border: '1px solid rgba(0,0,0,0.06)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        overflow: 'hidden'
      }}>
        <ExecutiveReportTables
          activeTab={activeTab}
          paginatedItems={paginatedItems as MissingRow[]}
          onOpenDrilldown={openMissingDrilldown}
        />

        {/* ── CLEAN PAGINATION CONTROLS ── */}
        <Pagination
          className="no-print"
          page={safeCurrentPage}
          pageSize={pageSize}
          total={totalItems}
          onPageChange={setCurrentPage}
          label="Records"
        />
      </div>
      )}

      {/* ── MODALS (MODULAR COMPONENTS) ── */}
      <ReportDrilldownModal
        drilldownData={drilldownData}
        onClose={() => setDrilldownData(null)}
      />

      <LoadingOverlay show={isPending} />

      {/* ── In-App Toast Notification ── */}
      {toastNotification && (
        <div style={{
          position: 'fixed',
          bottom: '1.5rem',
          right: '1.5rem',
          zIndex: 13000,
          background: toastNotification.type === 'success' ? '#0F172A' : '#991B1B',
          color: '#fff',
          padding: '0.75rem 1.25rem',
          borderRadius: '0.75rem',
          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.8125rem',
          fontWeight: 700,
          animation: 'fadeIn 0.2s ease-out'
        }}>
          {toastNotification.type === 'success' ? <CheckCircle2 size={16} color="#4ADE80" /> : <AlertOctagon size={16} color="#F87171" />}
          <span>{toastNotification.message}</span>
        </div>
      )}

    </div>
  )
}
