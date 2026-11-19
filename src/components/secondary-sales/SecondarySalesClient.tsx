// src/components/secondary-sales/SecondarySalesClient.tsx
'use client'

import React, { useState, useMemo, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  SecondarySalesDashboardData
} from '@/services/secondarySalesService'
import { Product, Stockist, Doctor } from '@/types/database'
import { SecondarySalesHeader } from './SecondarySalesHeader'
import { SecondarySalesKpiCards } from './SecondarySalesKpiCards'
import { SecondarySalesAreaChart } from './SecondarySalesAreaChart'
import { SecondarySalesUnifiedTable } from './SecondarySalesUnifiedTable'
import { SecondarySalesMonthComparison } from './SecondarySalesMonthComparison'
import { SecondarySalesEntryForm } from './SecondarySalesEntryForm'
import type { SalesLogRow } from './DoctorPharmacySalesTracker'
import { SecondarySalesUploadModal } from './SecondarySalesUploadModal'
import { SecondarySalesDownloadModal } from './SecondarySalesDownloadModal'

interface Props {
  data: SecondarySalesDashboardData
  userRole: string
  userDivision?: string
  userHeadquarters?: string
  allProducts: Product[]
  allStockists: Stockist[]
  doctors?: Doctor[]
  doctorPharmacyMap?: Record<string, string[]>
  teamReps?: { id: string; name: string; headquarters?: string | null; territory?: string | null; division: string | null }[]
  salesLogs?: SalesLogRow[]
}

export function SecondarySalesClient({
  data,
  userRole,
  userDivision,
  userHeadquarters,
  allProducts,
  allStockists,
  doctors = [],
  doctorPharmacyMap = {},
  teamReps = [],
  salesLogs = []
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Modal states for Excel upload & download
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false)

  // Default active view: 'entry' for rep and area_manager, 'executive' for executive roles
  const [activeView, setActiveView] = useState<'executive' | 'entry' | 'compare'>(() => {
    return (userRole === 'rep' || userRole === 'area_manager') ? 'entry' : 'executive'
  })

  // Filter state for executive view: Default to userDivision for managers
  const [activeDivision, setActiveDivision] = useState<string>(() => {
    if (['area_manager', 'division_manager'].includes(userRole) && userDivision) {
      return userDivision
    }
    return 'ALL'
  })

  // Available headquarters
  const availableHeadquarters = useMemo(() => {
    const list = new Set<string>()
    data.regionSummaries.forEach(r => list.add(r.region))
    return Array.from(list).sort()
  }, [data.regionSummaries])

  // Handle month change (updates query param and triggers Next.js transition)
  const handleMonthChange = (newMonth: string) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app:navigation-start'))
    }
    startTransition(() => {
      router.push(`/dashboard/secondary-sales?month=${newMonth}`, { scroll: false })
    })
  }

  // Filtered regions for chart
  const filteredRegions = useMemo(() => {
    if (activeDivision === 'ALL') return data.regionSummaries
    // Filter sales to division and group
    const divSales = data.salesEntries.filter(
      s => s.division.toLowerCase() === activeDivision.toLowerCase()
    )
    const map: Record<string, { secValue: number; foValue: number; stockists: Set<string>; topProduct: string }> = {}
    divSales.forEach(s => {
      const hq = s.headquarters.trim().toUpperCase()
      if (!map[hq]) {
        map[hq] = { secValue: 0, foValue: 0, stockists: new Set(), topProduct: s.product_name }
      }
      map[hq].secValue += Number(s.sec_value) || 0
      map[hq].foValue += Number(s.fo_value) || 0
      if (s.sec_qty > 0 || s.fo_qty > 0) map[hq].stockists.add(s.stockist_name)
    })

    return Object.entries(map).map(([region, val]) => ({
      region,
      secValue: Math.round(val.secValue * 100) / 100,
      foValue: Math.round(val.foValue * 100) / 100,
      totalValue: Math.round((val.secValue + val.foValue) * 100) / 100,
      secQty: 0,
      foQty: 0,
      stockistCount: val.stockists.size,
      topProduct: val.topProduct,
      topProductValue: 0
    })).sort((a, b) => b.secValue - a.secValue)
  }, [data.regionSummaries, data.salesEntries, activeDivision])

  // Dynamically compute division-aware KPIs so cards match activeDivision filter
  const currentKpis = useMemo(() => {
    if (activeDivision === 'ALL') {
      return data.kpis
    }
    const divKey = activeDivision.toLowerCase() === 'alpha' ? 'alpha' : 'beta'
    const div = data.divisionBreakdown[divKey]
    if (!div) return data.kpis

    // Calculate core vs non-core for selected division
    let coreSec = 0
    let coreFo = 0
    let nonCoreSec = 0
    let nonCoreFo = 0
    data.salesEntries.forEach(s => {
      if (s.division.toLowerCase() === activeDivision.toLowerCase()) {
        const isCore = s.category === 'Core Brands'
        const secV = Number(s.sec_value) || 0
        const foV = Number(s.fo_value) || 0
        if (isCore) {
          coreSec += secV
          coreFo += foV
        } else {
          nonCoreSec += secV
          nonCoreFo += foV
        }
      }
    })

    return {
      totalSecValue: div.secValue,
      totalFoValue: div.foValue,
      totalGrossValue: div.totalValue,
      totalSecQty: div.secQty,
      totalFoQty: div.foQty,
      foRatioPercent: div.foRatioPercent,
      activeStockistsCount: div.activeStockists,
      totalStockistsCount: div.totalStockists || 0,
      coreBrandsSecValue: coreSec,
      coreBrandsFoValue: coreFo,
      nonCoreBrandsSecValue: nonCoreSec,
      nonCoreBrandsFoValue: nonCoreFo,
      coreContributionPercent: div.secValue > 0 ? (coreSec / div.secValue) * 100 : 0
    }
  }, [data, activeDivision])

  const currentMasterStockistsCount = useMemo(() => {
    if (activeDivision === 'ALL') {
      const set = new Set(allStockists.map(s => s.name.trim().toUpperCase()))
      return set.size || 111
    }
    const filtered = allStockists.filter(s => (s.division || '').toLowerCase().includes(activeDivision.toLowerCase()))
    const set = new Set(filtered.map(s => s.name.trim().toUpperCase()))
    return set.size
  }, [allStockists, activeDivision])

  return (
    <div style={{
      width: '100%',
      maxWidth: '1440px',
      margin: '0 auto',
      padding: '0.375rem 0.25rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.875rem',
      opacity: isPending ? 0.7 : 1,
      transition: 'opacity 0.2s ease'
    }}>
      {/* Floating Transition Spinner */}
      {isPending && (
        <div style={{
          position: 'fixed',
          top: '1rem',
          right: '1rem',
          zIndex: 9999,
          background: '#0F172A',
          color: '#fff',
          padding: '0.625rem 1rem',
          borderRadius: '0.75rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.625rem',
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          border: '1px solid rgba(255,255,255,0.15)'
        }}>
          <div style={{
            width: '14px',
            height: '14px',
            border: '2px solid rgba(255,255,255,0.3)',
            borderTop: '2px solid #3B82F6',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite'
          }} />
          <span style={{ fontSize: '0.8125rem', fontWeight: 700 }}>Updating sales data...</span>
        </div>
      )}

      {/* 1. Header */}
      <SecondarySalesHeader
        selectedMonth={data.selectedMonth}
        availableMonths={data.availableMonths}
        onMonthChange={handleMonthChange}
        activeView={activeView}
        onViewChange={setActiveView}
        userRole={userRole}
        onOpenUploadModal={() => setIsUploadModalOpen(true)}
        onOpenDownloadModal={() => setIsDownloadModalOpen(true)}
      />

      {/* 2. Executive View */}
      {activeView === 'executive' && (
        <>
          {/* KPI Cards */}
          <SecondarySalesKpiCards kpis={currentKpis} divisionName={activeDivision} />

          {/* Multi-Dimensional Analytics Chart (Product, Trend, Division, Stockist, HQ) */}
          <SecondarySalesAreaChart
            regions={filteredRegions}
            activeDivision={activeDivision}
            onSelectDivision={setActiveDivision}
            selectedMonth={data.selectedMonth}
            topProducts={data.topProducts}
            topStockists={data.topStockists}
            divisionBreakdown={data.divisionBreakdown}
            allHistoricalSales={data.allHistoricalSales || data.salesEntries}
            userRole={userRole}
          />

          {/* Full-Width Unified Table: Top Products & Stockist Matrix */}
          <SecondarySalesUnifiedTable
            products={data.topProducts}
            stockists={data.topStockists}
            activeDivision={activeDivision}
            onSelectDivision={setActiveDivision}
            activeHeadquarters="ALL"
            onSelectHeadquarters={() => {}}
            availableHeadquarters={availableHeadquarters}
            userRole={userRole}
            totalMasterStockists={currentMasterStockistsCount}
          />
        </>
      )}

      {/* 3. Month Comparison View */}
      {activeView === 'compare' && (
        <SecondarySalesMonthComparison
          allSales={data.allHistoricalSales || data.salesEntries}
          availableMonths={data.availableMonths}
          currentMonth={data.selectedMonth}
        />
      )}

      {/* 3. Representative Entry Form & Doctor Pharmacy Tracker */}
      {activeView === 'entry' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <SecondarySalesEntryForm
            userRole={userRole}
            userDivision={userDivision}
            userHeadquarters={userHeadquarters}
            products={allProducts}
            stockists={allStockists}
            availableMonths={data.availableMonths}
            initialMonth={data.selectedMonth}
            doctors={doctors}
            doctorPharmacyMap={doctorPharmacyMap}
            teamReps={teamReps}
            onSubmissionSuccess={() => {
              router.refresh()
            }}
          />

        </div>
      )}

      {/* 4. Upload Excel Workbook Modal */}
      <SecondarySalesUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onImportSuccess={() => {
          router.refresh()
        }}
        currentMonth={data.selectedMonth}
      />

      {/* 5. Download Exact-Format Excel Modal */}
      <SecondarySalesDownloadModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        selectedMonth={data.selectedMonth}
        availableMonths={data.availableMonths}
        stockists={allStockists}
        salesEntries={data.salesEntries}
        products={allProducts}
      />
    </div>
  )
}
