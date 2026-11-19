// src/components/secondary-sales/SecondarySalesMonthComparison.tsx
'use client'

import React, { useState, useMemo } from 'react'
import { TrendingUp, TrendingDown, ArrowRight, Building, Package, Sparkles } from 'lucide-react'
import { SecondarySale } from '@/types/database'
import { formatIndianLakhs, formatMonthLabel } from './utils'
import { getTenantDivisions } from '@/lib/config/tenant'
import { Pagination } from '@/components/ui/Pagination'

interface Props {
  allSales: SecondarySale[]
  availableMonths: string[]
  currentMonth: string
}

const PAGE_SIZE = 10

export function SecondarySalesMonthComparison({
  allSales,
  availableMonths,
  currentMonth
}: Props) {
  // Exclude 'all' from comparison dropdowns
  const selectableMonths = useMemo(() => {
    return availableMonths.filter(m => m !== 'all')
  }, [availableMonths])

  const [monthA, setMonthA] = useState<string>(() => {
    return selectableMonths[1] || '2026-07'
  })
  const [monthB, setMonthB] = useState<string>(() => {
    return (currentMonth && currentMonth !== 'all') ? currentMonth : (selectableMonths[0] || '2026-08')
  })
  const [activeDivision, setActiveDivision] = useState<string>('ALL')
  const [subTab, setSubTab] = useState<'hq' | 'products'>('hq')
  const [page, setPage] = useState(1)

  const [extraSales, setExtraSales] = useState<SecondarySale[]>([])
  const [loadingMonths, setLoadingMonths] = useState<Record<string, boolean>>({})
  const attemptedMonthsRef = React.useRef<Set<string>>(new Set())

  // Combine initial allSales with dynamically fetched months
  const combinedSales = useMemo(() => {
    if (extraSales.length === 0) return allSales
    const set = new Set(allSales.map(s => s.id))
    const deduped = [...allSales]
    for (const s of extraSales) {
      if (!set.has(s.id)) {
        deduped.push(s)
        set.add(s.id)
      }
    }
    return deduped
  }, [allSales, extraSales])

  // Automatically fetch sales data for monthA or monthB if not already loaded in memory (AT MOST ONCE per month)
  React.useEffect(() => {
    const ensureMonthLoaded = async (m: string) => {
      if (!m || m === 'all' || attemptedMonthsRef.current.has(m)) return
      const hasMonth = combinedSales.some(s => s.month_year === m)
      if (hasMonth) {
        attemptedMonthsRef.current.add(m)
        return
      }
      attemptedMonthsRef.current.add(m)
      setLoadingMonths(prev => ({ ...prev, [m]: true }))
      try {
        const { fetchMonthSalesAction } = await import('@/app/dashboard/secondary-sales/actions')
        const res = await fetchMonthSalesAction(m)
        if (res.success && res.salesEntries && res.salesEntries.length > 0) {
          setExtraSales(prev => [...prev, ...res.salesEntries])
        }
      } catch (err) {
        console.error(`Failed to fetch sales for ${m}:`, err)
      } finally {
        setLoadingMonths(prev => ({ ...prev, [m]: false }))
      }
    }

    ensureMonthLoaded(monthA)
    ensureMonthLoaded(monthB)
  }, [monthA, monthB, combinedSales])

  // 1. Filter sales by division
  const filteredSales = useMemo(() => {
    if (activeDivision === 'ALL') return combinedSales
    return combinedSales.filter(s => s.division.toLowerCase() === activeDivision.toLowerCase())
  }, [combinedSales, activeDivision])

  // 2. Sales by month A & month B
  const salesA = useMemo(() => filteredSales.filter(s => s.month_year === monthA), [filteredSales, monthA])
  const salesB = useMemo(() => filteredSales.filter(s => s.month_year === monthB), [filteredSales, monthB])

  // 3. Totals
  const totalSecA = useMemo(() => salesA.reduce((sum, s) => sum + (Number(s.sec_value) || 0), 0), [salesA])
  const totalSecB = useMemo(() => salesB.reduce((sum, s) => sum + (Number(s.sec_value) || 0), 0), [salesB])
  const totalFoA = useMemo(() => salesA.reduce((sum, s) => sum + (Number(s.fo_value) || 0), 0), [salesA])
  const totalFoB = useMemo(() => salesB.reduce((sum, s) => sum + (Number(s.fo_value) || 0), 0), [salesB])

  const secDelta = totalSecB - totalSecA
  const secGrowthPercent = totalSecA > 0 ? (secDelta / totalSecA) * 100 : 0
  const foDelta = totalFoB - totalFoA

  // 4. Headquarters Comparison Aggregations
  const hqComparison = useMemo(() => {
    const map: Record<string, { hq: string; secA: number; secB: number; foA: number; foB: number }> = {}

    salesA.forEach(s => {
      const hq = s.headquarters.trim().toUpperCase()
      if (!map[hq]) map[hq] = { hq, secA: 0, secB: 0, foA: 0, foB: 0 }
      map[hq].secA += Number(s.sec_value) || 0
      map[hq].foA += Number(s.fo_value) || 0
    })

    salesB.forEach(s => {
      const hq = s.headquarters.trim().toUpperCase()
      if (!map[hq]) map[hq] = { hq, secA: 0, secB: 0, foA: 0, foB: 0 }
      map[hq].secB += Number(s.sec_value) || 0
      map[hq].foB += Number(s.fo_value) || 0
    })

    return Object.values(map).map(item => {
      const delta = item.secB - item.secA
      const growth = item.secA > 0 ? (delta / item.secA) * 100 : (item.secB > 0 ? 100 : 0)
      return { ...item, delta, growth }
    }).sort((a, b) => b.secB - a.secB)
  }, [salesA, salesB])

  // 5. Products Comparison Aggregations
  const productComparison = useMemo(() => {
    const map: Record<string, { name: string; category: string; secA: number; secB: number; qtyA: number; qtyB: number }> = {}

    salesA.forEach(s => {
      const p = s.product_name.trim()
      if (!map[p]) map[p] = { name: p, category: s.category, secA: 0, secB: 0, qtyA: 0, qtyB: 0 }
      map[p].secA += Number(s.sec_value) || 0
      map[p].qtyA += Number(s.sec_qty) || 0
    })

    salesB.forEach(s => {
      const p = s.product_name.trim()
      if (!map[p]) map[p] = { name: p, category: s.category, secA: 0, secB: 0, qtyA: 0, qtyB: 0 }
      map[p].secB += Number(s.sec_value) || 0
      map[p].qtyB += Number(s.sec_qty) || 0
    })

    return Object.values(map).map(item => {
      const delta = item.secB - item.secA
      const growth = item.secA > 0 ? (delta / item.secA) * 100 : (item.secB > 0 ? 100 : 0)
      return { ...item, delta, growth }
    }).sort((a, b) => b.secB - a.secB)
  }, [salesA, salesB])

  // Pagination bounds
  const currentList = subTab === 'hq' ? hqComparison : productComparison
  const paginatedList = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return currentList.slice(start, start + PAGE_SIZE)
  }, [currentList, page])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 1. Comparison Controller Strip */}
      <div style={{
        background: '#fff',
        borderRadius: '0.875rem',
        padding: '1.25rem',
        border: '1px solid #E2E8F0',
        boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        {/* Month Selectors */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', marginBottom: '0.25rem' }}>
              Base Month (Period A)
            </label>
            <select
              value={monthA}
              onChange={(e) => setMonthA(e.target.value)}
              style={{
                padding: '0.45rem 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 700,
                outline: 'none',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              {selectableMonths.map(m => (
                <option key={m} value={m}>{formatMonthLabel(m)}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', paddingTop: '1.2rem', color: '#94A3B8' }}>
            <ArrowRight size={18} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', marginBottom: '0.25rem' }}>
              Comparison Month (Period B)
            </label>
            <select
              value={monthB}
              onChange={(e) => setMonthB(e.target.value)}
              style={{
                padding: '0.45rem 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #2563EB',
                fontSize: '0.8125rem',
                fontWeight: 800,
                color: '#1D4ED8',
                outline: 'none',
                background: '#EFF6FF',
                cursor: 'pointer'
              }}
            >
              {selectableMonths.map(m => (
                <option key={m} value={m}>{formatMonthLabel(m)}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Division Filter */}
        <div style={{
          display: 'flex',
          background: '#F1F5F9',
          borderRadius: '0.5rem',
          padding: '0.2rem',
          border: '1px solid #E2E8F0'
        }}>
          {[
            { key: 'ALL', label: 'All Divisions' },
            ...getTenantDivisions().map(d => ({ key: d, label: `${d}` }))
          ].map(d => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                setActiveDivision(d.key)
                setPage(1)
              }}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.375rem',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                background: activeDivision === d.key ? '#2563EB' : 'transparent',
                color: activeDivision === d.key ? '#fff' : '#64748B'
              }}
            >
              {d.label}
            </button>
          ))}
        </div>

        {(loadingMonths[monthA] || loadingMonths[monthB]) && (
          <div style={{
            fontSize: '0.6875rem',
            fontWeight: 700,
            color: '#2563EB',
            background: '#EFF6FF',
            padding: '0.35rem 0.75rem',
            borderRadius: '0.375rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.375rem'
          }}>
            <Sparkles size={13} />
            <span>Loading comparison data...</span>
          </div>
        )}
      </div>

      {/* 2. KPI Delta Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
        {/* SEC Growth Card */}
        <div style={{
          background: '#fff',
          borderRadius: '0.75rem',
          padding: '1rem 1.25rem',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', marginBottom: '0.375rem' }}>
            Secondary Sales (SEC) Growth
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0F172A' }}>
              {formatIndianLakhs(totalSecB)}
            </span>
            <span style={{
              display: 'flex',
              alignItems: 'center',
              fontSize: '0.75rem',
              fontWeight: 800,
              color: secDelta >= 0 ? '#16A34A' : '#DC2626'
            }}>
              {secDelta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {secGrowthPercent >= 0 ? `+${secGrowthPercent.toFixed(1)}%` : `${secGrowthPercent.toFixed(1)}%`}
            </span>
          </div>
          <div style={{ fontSize: '0.6875rem', color: '#94A3B8' }}>
            Base {formatMonthLabel(monthA)}: {formatIndianLakhs(totalSecA)} ({secDelta >= 0 ? '+' : ''}{formatIndianLakhs(secDelta)})
          </div>
        </div>

        {/* Free Offer Leakage Variance */}
        <div style={{
          background: '#fff',
          borderRadius: '0.75rem',
          padding: '1rem 1.25rem',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', marginBottom: '0.375rem' }}>
            Free Offer (FO) Movement
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#7C3AED' }}>
              {formatIndianLakhs(totalFoB)}
            </span>
            <span style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: foDelta <= 0 ? '#16A34A' : '#EA580C'
            }}>
              {foDelta >= 0 ? `+${formatIndianLakhs(foDelta)}` : formatIndianLakhs(foDelta)}
            </span>
          </div>
          <div style={{ fontSize: '0.6875rem', color: '#94A3B8' }}>
            Base {formatMonthLabel(monthA)}: {formatIndianLakhs(totalFoA)}
          </div>
        </div>

        {/* Commercial Ratio Comparison */}
        <div style={{
          background: '#fff',
          borderRadius: '0.75rem',
          padding: '1rem 1.25rem',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', marginBottom: '0.375rem' }}>
            FO Commercial Ratio Variance
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0F172A' }}>
              {totalSecB > 0 ? ((totalFoB / totalSecB) * 100).toFixed(1) : 0}%
            </span>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>
              vs {totalSecA > 0 ? ((totalFoA / totalSecA) * 100).toFixed(1) : 0}% Base
            </span>
          </div>
          <div style={{ fontSize: '0.6875rem', color: '#94A3B8' }}>
            Complimentary goods to paid sales efficiency
          </div>
        </div>
      </div>

      {/* 3. Deep-Dive Variance Table */}
      <div style={{
        background: '#fff',
        borderRadius: '0.875rem',
        border: '1px solid #E2E8F0',
        overflow: 'hidden',
        boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
      }}>
        {/* Table Sub-Tab Switcher */}
        <div style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#FAFBFD'
        }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => {
                setSubTab('hq')
                setPage(1)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.375rem',
                padding: '0.4rem 0.875rem',
                borderRadius: '0.375rem',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer',
                background: subTab === 'hq' ? '#0F172A' : '#F1F5F9',
                color: subTab === 'hq' ? '#fff' : '#64748B'
              }}
            >
              <Building size={14} />
              Headquarters Variance ({hqComparison.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setSubTab('products')
                setPage(1)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.375rem',
                padding: '0.4rem 0.875rem',
                borderRadius: '0.375rem',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer',
                background: subTab === 'products' ? '#0F172A' : '#F1F5F9',
                color: subTab === 'products' ? '#fff' : '#64748B'
              }}
            >
              <Package size={14} />
              Product Movement ({productComparison.length})
            </button>
          </div>

          <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600 }}>
            Comparing {formatMonthLabel(monthA)} to {formatMonthLabel(monthB)}
          </div>
        </div>

        {/* Variance Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '0.75rem', fontWeight: 800 }}>
                <th style={{ padding: '0.75rem 1rem', width: '45px' }}>#</th>
                <th style={{ padding: '0.75rem 1rem' }}>
                  {subTab === 'hq' ? 'Headquarters (HQ)' : 'Product Name'}
                </th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                  {formatMonthLabel(monthA)} (Base)
                </th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                  {formatMonthLabel(monthB)} (Compare)
                </th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                  Growth / Delta (₹)
                </th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                  Growth (%)
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedList.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
                    No sales records found for the selected comparison periods.
                  </td>
                </tr>
              ) : (
                paginatedList.map((item, idx: number) => {
                  const rank = (page - 1) * PAGE_SIZE + idx + 1
                  const isPositive = item.delta >= 0
                  return (
                    <tr
                      key={'hq' in item ? item.hq : item.name}
                      style={{ borderBottom: '1px solid #F1F5F9' }}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#94A3B8' }}>
                        {rank}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#0F172A' }}>
                        {'hq' in item ? `${item.hq} HQ` : item.name}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#64748B' }}>
                        {formatIndianLakhs(item.secA)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>
                        {formatIndianLakhs(item.secB)}
                      </td>
                      <td style={{
                        padding: '0.75rem 1rem',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: isPositive ? '#16A34A' : '#DC2626'
                      }}>
                        {isPositive ? `+${formatIndianLakhs(item.delta)}` : formatIndianLakhs(item.delta)}
                      </td>
                      <td style={{
                        padding: '0.75rem 1rem',
                        textAlign: 'right',
                        fontWeight: 900,
                        color: isPositive ? '#16A34A' : '#DC2626'
                      }}>
                        {item.growth >= 0 ? `+${item.growth.toFixed(1)}%` : `${item.growth.toFixed(1)}%`}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={currentList.length}
          onPageChange={setPage}
          label="Records"
        />
      </div>
    </div>
  )
}
