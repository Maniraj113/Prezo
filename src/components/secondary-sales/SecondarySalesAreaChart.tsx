// src/components/secondary-sales/SecondarySalesAreaChart.tsx
'use client'

import React, { useState, useMemo } from 'react'
import { MapPin, Package, Layers, Building, TrendingUp, BarChart3, PieChart as PieChartIcon } from 'lucide-react'
import { RegionSummary, ProductRankItem, StockistRankItem, type SecondarySalesDashboardData } from '@/services/secondarySalesService'
import { SecondarySale } from '@/types/database'
import { formatIndianCurrency, formatIndianLakhs, formatMonthLabel } from './utils'
import { getTenantDivisions } from '@/lib/config/tenant'
import { useOnChange } from '@/lib/hooks'

interface Props {
  regions: RegionSummary[]
  activeDivision: string
  onSelectDivision?: (division: string) => void
  selectedMonth?: string
  topProducts?: ProductRankItem[]
  topStockists?: StockistRankItem[]
  divisionBreakdown?: SecondarySalesDashboardData['divisionBreakdown']
  allHistoricalSales?: SecondarySale[]
  userRole?: string
}

type ChartTab = 'product' | 'trend' | 'division' | 'stockist' | 'hq'

export function SecondarySalesAreaChart({
  regions,
  activeDivision,
  onSelectDivision,
  selectedMonth = '2026-08',
  topProducts = [],
  topStockists = [],
  divisionBreakdown,
  allHistoricalSales = [],
  userRole
}: Props) {
  const isAllTime = selectedMonth === 'all'

  // Default to monthly trend if all time is selected, otherwise product-wise (primary)
  const [activeTab, setActiveTab] = useState<ChartTab>(() => (isAllTime ? 'trend' : 'product'))
  const [metric, setMetric] = useState<'sec' | 'fo'>('sec')
  const [productDisplayMode, setProductDisplayMode] = useState<'pie' | 'bars'>('pie')
  const [trendDisplayMode, setTrendDisplayMode] = useState<'bars' | 'pie'>('bars')
  const [stockistDisplayMode, setStockistDisplayMode] = useState<'bars' | 'pie'>('bars')
  const [hqDisplayMode, setHqDisplayMode] = useState<'bars' | 'pie'>('bars')

  // Auto-switch to trend tab when selectedMonth flips to 'all'
  useOnChange([selectedMonth], () => {
    if (selectedMonth === 'all') {
      setActiveTab('trend')
    } else {
      setActiveTab('product')
    }
  })

  // 1. Monthly Trend Data Aggregation across all historical records
  const monthlyTrendData = useMemo(() => {
    const map: Record<string, { month: string; secValue: number; foValue: number; totalValue: number; secQty: number; foQty: number; foRatioPercent: number }> = {}

    allHistoricalSales.forEach(s => {
      if (activeDivision !== 'ALL' && s.division.toLowerCase() !== activeDivision.toLowerCase()) {
        return
      }
      const m = s.month_year
      if (!m) return
      if (!map[m]) {
        map[m] = { month: m, secValue: 0, foValue: 0, totalValue: 0, secQty: 0, foQty: 0, foRatioPercent: 0 }
      }
      map[m].secValue += Number(s.sec_value) || 0
      map[m].foValue += Number(s.fo_value) || 0
      map[m].totalValue += Number(s.total_value) || 0
      map[m].secQty += Number(s.sec_qty) || 0
      map[m].foQty += Number(s.fo_qty) || 0
    })

    return Object.values(map)
      .filter(m => m.secValue > 1000)
      .map(m => ({
        ...m,
        foRatioPercent: m.secValue > 0 ? (m.foValue / m.secValue) * 100 : 0
      }))
      .sort((a, b) => a.month.localeCompare(b.month))
  }, [allHistoricalSales, activeDivision])

  // 2. Filtered Products for Product Chart
  const filteredProducts = useMemo(() => {
    let list = topProducts
    if (activeDivision !== 'ALL') {
      list = list.filter(p => p.division.toLowerCase() === activeDivision.toLowerCase())
    }
    return [...list]
      .sort((a, b) => (metric === 'sec' ? b.secValue - a.secValue : b.foValue - a.foValue))
      .slice(0, 10)
  }, [topProducts, activeDivision, metric])

  // 3. Filtered Stockists for Stockist Chart
  const filteredStockists = useMemo(() => {
    let list = topStockists
    if (activeDivision !== 'ALL') {
      list = list.filter(s => s.division.toLowerCase().includes(activeDivision.toLowerCase()))
    }
    return [...list]
      .sort((a, b) => (metric === 'sec' ? b.secValue - a.secValue : b.foValue - a.foValue))
      .slice(0, 10)
  }, [topStockists, activeDivision, metric])

  // Reusable High-Contrast SVG Donut / Pie View
  interface DonutSliceItem {
    key: string
    label: string
    val: number
    subLabel?: string
    secVal?: number
    foVal?: number
    foPct?: number
    grossVal?: number
  }

  const renderDonutPie = ({
    items,
    centerTitle,
    centerSub,
    showDualMetrics = false,
    emptyMessage = 'No data available for this selection.'
  }: {
    items: DonutSliceItem[]
    centerTitle: string
    centerSub: string
    showDualMetrics?: boolean
    emptyMessage?: string
  }) => {
    if (items.length === 0) {
      return (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
          {emptyMessage}
        </div>
      )
    }

    const PIE_COLORS = [
      '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899',
      '#06B6D4', '#F97316', '#6366F1', '#14B8A6', '#84CC16',
      '#E11D48', '#0284C7', '#D97706', '#7C3AED', '#059669'
    ]

    const totalVal = Math.max(1, items.reduce((sum, item) => sum + item.val, 0))
    let currentAngle = -Math.PI / 2
    const slices = items.map((item, idx) => {
      const fraction = item.val / totalVal
      const sliceAngle = fraction * 2 * Math.PI
      const startA = currentAngle
      const endA = currentAngle + sliceAngle
      currentAngle = endA

      const cx = 130
      const cy = 130
      const rOuter = 105
      const rInner = 60

      const x1 = cx + rOuter * Math.cos(startA)
      const y1 = cy + rOuter * Math.sin(startA)
      const x2 = cx + rOuter * Math.cos(endA)
      const y2 = cy + rOuter * Math.sin(endA)

      const x3 = cx + rInner * Math.cos(endA)
      const y3 = cy + rInner * Math.sin(endA)
      const x4 = cx + rInner * Math.cos(startA)
      const y4 = cy + rInner * Math.sin(startA)

      const largeArc = sliceAngle > Math.PI ? 1 : 0
      const pathData = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4} Z`

      return {
        ...item,
        pct: Math.round(fraction * 1000) / 10,
        color: PIE_COLORS[idx % PIE_COLORS.length],
        pathData
      }
    })

    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        flexWrap: 'wrap',
        gap: '1.5rem',
        padding: '1.25rem 0.5rem',
        borderBottom: '1px solid #E2E8F0'
      }}>
        {/* SVG Donut Graphic */}
        <div style={{ position: 'relative', width: '260px', height: '260px', flexShrink: 0 }}>
          <svg viewBox="0 0 260 260" width="100%" height="100%">
            {slices.map((s, idx) => (
              <path
                key={idx}
                d={s.pathData}
                fill={s.color}
                stroke="#fff"
                strokeWidth="2"
                style={{ transition: 'all 0.2s ease', cursor: 'pointer' }}
              >
                <title>{`${s.label}: ₹${s.val.toLocaleString('en-IN')} (${s.pct}%)`}</title>
              </path>
            ))}
            <text x="130" y="125" textAnchor="middle" style={{ fontSize: '13px', fontWeight: 900, fill: '#0F172A' }}>
              {centerTitle}
            </text>
            <text x="130" y="142" textAnchor="middle" style={{ fontSize: '10px', fontWeight: 700, fill: '#64748B' }}>
              {centerSub}
            </text>
          </svg>
        </div>

        {/* Legend Matrix */}
        <div style={{
          flex: '1 1 320px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.625rem',
          maxHeight: '260px',
          overflowY: 'auto'
        }}>
          {slices.map((s, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.45rem 0.65rem',
                background: '#F8FAFC',
                borderRadius: '0.5rem',
                border: '1px solid #E2E8F0'
              }}
            >
              <div style={{
                width: '10px',
                height: '10px',
                borderRadius: '3px',
                background: s.color,
                flexShrink: 0
              }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: '#0F172A',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '4px'
                }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</span>
                  <span style={{ color: '#2563EB', fontWeight: 800 }}>{s.pct}%</span>
                </div>
                {showDualMetrics && s.secVal !== undefined && s.foVal !== undefined ? (
                  <div style={{ fontSize: '0.65rem', color: '#64748B', fontWeight: 600, marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '1px' }}>
                    <span>SEC: {formatIndianLakhs(s.secVal)} • FO: {formatIndianLakhs(s.foVal)} ({s.foPct?.toFixed(1)}%)</span>
                    {s.grossVal !== undefined && (
                      <span style={{ color: '#0F172A', fontWeight: 700 }}>Gross: {formatIndianLakhs(s.grossVal)}</span>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.65rem', color: '#64748B', fontWeight: 600, marginTop: '2px' }}>
                    {formatIndianCurrency(s.val)} {s.subLabel ? `• ${s.subLabel}` : ''}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div style={{
      background: '#fff',
      borderRadius: '0.875rem',
      padding: '1.25rem',
      border: '1px solid #E2E8F0',
      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem'
    }}>
      {/* ── Top Control Strip: Chart Mode Selector + Division Pills + Metric Toggle ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        borderBottom: '1px solid #F1F5F9',
        paddingBottom: '0.875rem'
      }}>
        {/* Left: Chart View Selector Tabs */}
        <div style={{
          display: 'flex',
          background: '#F1F5F9',
          borderRadius: '0.5rem',
          padding: '0.2rem',
          border: '1px solid #E2E8F0',
          gap: '0.125rem'
        }}>
          <button
            type="button"
            onClick={() => setActiveTab('product')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.35rem 0.625rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeTab === 'product' ? '#0F172A' : 'transparent',
              color: activeTab === 'product' ? '#fff' : '#64748B',
              transition: 'all 0.15s ease'
            }}
          >
            <Package size={13} />
            <span>Product-Wise</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('trend')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.35rem 0.625rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeTab === 'trend' ? '#0F172A' : 'transparent',
              color: activeTab === 'trend' ? '#fff' : '#64748B',
              transition: 'all 0.15s ease'
            }}
          >
            <TrendingUp size={13} />
            <span>{isAllTime ? 'Monthly Trend (All Time)' : 'Monthly Trend'}</span>
          </button>

          {!['division_manager', 'area_manager'].includes(userRole || '') && (
          <button
            type="button"
            onClick={() => setActiveTab('division')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.35rem 0.625rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeTab === 'division' ? '#0F172A' : 'transparent',
              color: activeTab === 'division' ? '#fff' : '#64748B',
              transition: 'all 0.15s ease'
            }}
          >
            <Layers size={13} />
            <span>Division-Wise</span>
          </button>
        )}

          <button
            type="button"
            onClick={() => setActiveTab('stockist')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.35rem 0.625rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeTab === 'stockist' ? '#0F172A' : 'transparent',
              color: activeTab === 'stockist' ? '#fff' : '#64748B',
              transition: 'all 0.15s ease'
            }}
          >
            <Building size={13} />
            <span>Stockist-Wise</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('hq')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.35rem 0.625rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
              background: activeTab === 'hq' ? '#0F172A' : 'transparent',
              color: activeTab === 'hq' ? '#fff' : '#64748B',
              transition: 'all 0.15s ease'
            }}
          >
            <MapPin size={13} />
            <span>Headquarters-Wise</span>
          </button>
        </div>

        {/* Right: Division Filter + SEC/FO Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
          {/* Division Selector Pills */}
          {onSelectDivision && (
            <div style={{
              display: 'flex',
              background: '#F1F5F9',
              borderRadius: '0.5rem',
              padding: '0.2rem',
              border: '1px solid #E2E8F0'
            }}>
              {[
                { key: 'ALL', label: 'All divisions' },
                ...getTenantDivisions().map(d => ({ key: d, label: d }))
              ].map(d => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => onSelectDivision(d.key)}
                  style={{
                    padding: '0.25rem 0.625rem',
                    borderRadius: '0.375rem',
                    border: 'none',
                    fontSize: '0.6875rem',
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
          )}

          {/* Toggle SEC vs FO */}
          <div style={{
            display: 'flex',
            background: '#F1F5F9',
            borderRadius: '0.5rem',
            padding: '0.2rem',
            border: '1px solid #E2E8F0'
          }}>
            <button
              type="button"
              onClick={() => setMetric('sec')}
              style={{
                padding: '0.25rem 0.625rem',
                borderRadius: '0.375rem',
                border: 'none',
                fontSize: '0.6875rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: metric === 'sec' ? '#2563EB' : 'transparent',
                color: metric === 'sec' ? '#fff' : '#64748B',
                transition: 'all 0.15s ease'
              }}
            >
              SEC Value (Paid)
            </button>
            <button
              type="button"
              onClick={() => setMetric('fo')}
              style={{
                padding: '0.25rem 0.625rem',
                borderRadius: '0.375rem',
                border: 'none',
                fontSize: '0.6875rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: metric === 'fo' ? '#7C3AED' : 'transparent',
                color: metric === 'fo' ? '#fff' : '#64748B',
                transition: 'all 0.15s ease'
              }}
            >
              FO Value (Free)
            </button>
          </div>
        </div>
      </div>

      {/* ── 1. PRODUCT-WISE CHART (PRIMARY VIEW) ── */}
      {activeTab === 'product' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <div>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Top Products by {metric === 'sec' ? 'Paid Secondary Sales' : 'Free Offer Value'} • {formatMonthLabel(selectedMonth)}
              </h4>
              <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>
                {activeDivision === 'ALL' ? 'Combined Portfolio' : `${activeDivision} Division`}
              </span>
            </div>

            {/* View Mode Toggle: Pie Chart vs Pillar Bars */}
            <div style={{
              display: 'inline-flex',
              background: '#F1F5F9',
              borderRadius: '0.375rem',
              padding: '2px',
              border: '1px solid #E2E8F0'
            }}>
              <button
                type="button"
                onClick={() => setProductDisplayMode('pie')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: productDisplayMode === 'pie' ? '#0F172A' : 'transparent',
                  color: productDisplayMode === 'pie' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <PieChartIcon size={12} />
                <span>Pie Chart</span>
              </button>
              <button
                type="button"
                onClick={() => setProductDisplayMode('bars')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: productDisplayMode === 'bars' ? '#0F172A' : 'transparent',
                  color: productDisplayMode === 'bars' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <BarChart3 size={12} />
                <span>Pillars</span>
              </button>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
              No product data available for this selection.
            </div>
          ) : productDisplayMode === 'pie' ? (
            renderDonutPie({
              items: filteredProducts.map(p => ({
                key: p.productName,
                label: p.productName,
                val: metric === 'sec' ? p.secValue : p.foValue,
                subLabel: `${p.stockistsSellingCount} Stockists`
              })),
              centerTitle: formatIndianLakhs(Math.max(1, filteredProducts.reduce((sum, p) => sum + (metric === 'sec' ? p.secValue : p.foValue), 0))),
              centerSub: 'Total Product Sales',
              showDualMetrics: false
            })
          ) : (
            (() => {
              const maxProdVal = Math.max(1, ...filteredProducts.map(p => (metric === 'sec' ? p.secValue : p.foValue)))
              const topProdName = filteredProducts[0]?.productName
              return (
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: '0.625rem',
                  height: '275px',
                  padding: '2rem 0.5rem 0.75rem',
                  borderBottom: '1px solid #E2E8F0',
                  overflowX: 'auto',
                  position: 'relative'
                }}>
                  {filteredProducts.map((p, idx) => {
                    const val = metric === 'sec' ? p.secValue : p.foValue
                    const heightPercent = Math.max(8, Math.round((val / maxProdVal) * 100))
                    const isTop = p.productName === topProdName
                    const isCore = p.category === 'Core Brands'
                    const barColor = metric === 'sec'
                      ? isTop ? 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' : 'linear-gradient(180deg, #3B82F6 0%, #60A5FA 100%)'
                      : isTop ? 'linear-gradient(180deg, #7C3AED 0%, #6D28D9 100%)' : 'linear-gradient(180deg, #8B5CF6 0%, #A78BFA 100%)'

                    return (
                      <div
                        key={p.productName}
                        style={{
                          flex: 1,
                          minWidth: '85px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          height: '100%',
                          justifyContent: 'flex-end',
                          position: 'relative'
                        }}
                        title={`${p.productName}: ₹${val.toLocaleString('en-IN')} (${p.stockistsSellingCount} Stockists)`}
                      >
                        {/* Numerical Value on top */}
                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#475569',
                          marginBottom: '0.375rem',
                          whiteSpace: 'nowrap'
                        }}>
                          {formatIndianLakhs(val)}
                        </div>

                        {/* Pillar */}
                        <div style={{
                          width: '100%',
                          maxWidth: '42px',
                          height: `${heightPercent}%`,
                          background: barColor,
                          borderRadius: '0.375rem 0.375rem 0 0',
                          boxShadow: isTop ? '0 4px 12px rgba(37,99,235,0.25)' : 'none',
                          position: 'relative',
                          display: 'flex',
                          justifyContent: 'center',
                          transition: 'height 0.3s ease'
                        }}>
                          {isTop && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '4px',
                                color: '#FEF08A',
                                fontSize: '0.75rem',
                                textShadow: '0 1px 2px rgba(0,0,0,0.4)'
                              }}
                              title="★ #1 Product"
                            >
                              ★
                            </span>
                          )}
                        </div>

                        {/* Product Name */}
                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#334155',
                          marginTop: '0.625rem',
                          textAlign: 'center',
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          width: '100%',
                          padding: '0 2px'
                        }}>
                          {isCore && <span style={{ color: '#D97706', marginRight: '2px' }}>★</span>}
                          {p.productName}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* ── 2. MONTHLY TREND CHART (ALL TIME AT A GLANCE) ── */}
      {activeTab === 'trend' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Monthly Sales Trend
              </h4>
              <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                Revenue progression across active months • SEC Value, FO Value & FO %
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Pie vs Pillars Toggle */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                background: '#F1F5F9',
                borderRadius: '0.375rem',
                padding: '2px',
                border: '1px solid #E2E8F0',
                gap: '2px'
              }}>
                <button
                  type="button"
                  onClick={() => setTrendDisplayMode('pie')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.25rem 0.55rem',
                    borderRadius: '0.25rem',
                    border: 'none',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: trendDisplayMode === 'pie' ? '#0F172A' : 'transparent',
                    color: trendDisplayMode === 'pie' ? '#fff' : '#64748B',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <PieChartIcon size={12} />
                  <span>Pie Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrendDisplayMode('bars')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.25rem 0.55rem',
                    borderRadius: '0.25rem',
                    border: 'none',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: trendDisplayMode === 'bars' ? '#0F172A' : 'transparent',
                    color: trendDisplayMode === 'bars' ? '#fff' : '#64748B',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <BarChart3 size={12} />
                  <span>Pillars</span>
                </button>
              </div>
              <span style={{ fontSize: '0.6875rem', color: '#2563EB', fontWeight: 700, background: '#EFF6FF', padding: '2px 8px', borderRadius: '4px' }}>
                {monthlyTrendData.length} Months Tracked
              </span>
            </div>
          </div>

          {monthlyTrendData.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
              No historical monthly data found.
            </div>
          ) : trendDisplayMode === 'pie' ? (
            renderDonutPie({
              items: monthlyTrendData.map(m => ({
                key: m.month,
                label: formatMonthLabel(m.month),
                val: metric === 'sec' ? m.secValue : m.totalValue,
                secVal: m.secValue,
                foVal: m.foValue,
                foPct: m.foRatioPercent,
                grossVal: m.totalValue
              })),
              centerTitle: formatIndianLakhs(monthlyTrendData.reduce((sum, m) => sum + (metric === 'sec' ? m.secValue : m.totalValue), 0)),
              centerSub: metric === 'sec' ? 'Total SEC Sales' : 'Total Gross Sales',
              showDualMetrics: true,
              emptyMessage: 'No historical monthly data found.'
            })
          ) : (
            (() => {
              const maxMonthSec = Math.max(1, ...monthlyTrendData.map(m => m.secValue))
              const peakMonth = monthlyTrendData.reduce((prev, curr) => (curr.secValue > prev.secValue ? curr : prev), monthlyTrendData[0])?.month

              return (
                <div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: '1rem',
                    height: '290px',
                    padding: '2.5rem 0.5rem 0.75rem',
                    borderBottom: '1px solid #E2E8F0',
                    overflowX: 'auto'
                  }}>
                    {monthlyTrendData.map(m => {
                      const isPeak = m.month === peakMonth
                      const secHeight = Math.max(14, Math.round((m.secValue / maxMonthSec) * 100))
                      const foHeight = Math.max(10, Math.round((m.foValue / maxMonthSec) * 100))

                      return (
                        <div
                          key={m.month}
                          style={{
                            flex: 1,
                            minWidth: '105px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            height: '100%',
                            justifyContent: 'flex-end',
                            position: 'relative'
                          }}
                          title={`${m.month}: SEC ${formatIndianCurrency(m.secValue)} | FO ${formatIndianCurrency(m.foValue)} (${m.foRatioPercent.toFixed(1)}%) | Gross ${formatIndianCurrency(m.totalValue)}`}
                        >
                          {/* Dual Pillar Values on Top */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            gap: '4px',
                            marginBottom: '0.375rem',
                            whiteSpace: 'nowrap'
                          }}>
                            {/* SEC Value */}
                            <span style={{
                              fontSize: '0.6875rem',
                              fontWeight: isPeak ? 900 : 700,
                              color: isPeak ? '#1D4ED8' : '#0F172A'
                            }}>
                              {formatIndianLakhs(m.secValue)}
                            </span>
                            {/* FO Ratio Pill */}
                            <span style={{
                              fontSize: '0.625rem',
                              fontWeight: 800,
                              color: '#7C3AED',
                              background: '#F3E8FF',
                              padding: '1px 5px',
                              borderRadius: '4px'
                            }}>
                              {m.foRatioPercent.toFixed(1)}%
                            </span>
                          </div>

                          {/* Dual Pillars: SEC (Blue) & FO (Purple) */}
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', width: '100%', height: '175px', justifyContent: 'center' }}>
                            {/* SEC Pillar */}
                            <div
                              style={{
                                width: '28px',
                                height: `${secHeight}%`,
                                background: isPeak ? 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' : 'linear-gradient(180deg, #3B82F6 0%, #60A5FA 100%)',
                                borderRadius: '0.375rem 0.375rem 0 0',
                                boxShadow: isPeak ? '0 4px 12px rgba(37,99,235,0.25)' : 'none',
                                position: 'relative',
                                display: 'flex',
                                justifyContent: 'center',
                                transition: 'height 0.3s ease'
                              }}
                            >
                              {isPeak && (
                                <span
                                  style={{
                                    position: 'absolute',
                                    top: '4px',
                                    color: '#FEF08A',
                                    fontSize: '0.75rem',
                                    textShadow: '0 1px 2px rgba(0,0,0,0.4)'
                                  }}
                                  title="★ Peak Billing Month"
                                >
                                  ★
                                </span>
                              )}
                            </div>

                            {/* FO Pillar */}
                            <div
                              style={{
                                width: '22px',
                                height: `${foHeight}%`,
                                background: 'linear-gradient(180deg, #8B5CF6 0%, #A78BFA 100%)',
                                borderRadius: '0.375rem 0.375rem 0 0',
                                transition: 'height 0.3s ease'
                              }}
                              title={`FO: ${formatIndianLakhs(m.foValue)} (${m.foRatioPercent.toFixed(1)}%)`}
                            />
                          </div>

                          {/* Month Label & FO Subtitle */}
                          <div style={{
                            marginTop: '0.625rem',
                            textAlign: 'center',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '1px'
                          }}>
                            <div style={{
                              fontSize: '0.6875rem',
                              fontWeight: isPeak ? 900 : 700,
                              color: isPeak ? '#1D4ED8' : '#334155'
                            }}>
                              {formatMonthLabel(m.month)}
                            </div>
                            <div style={{
                              fontSize: '0.625rem',
                              color: '#64748B',
                              fontWeight: 600
                            }}>
                              FO: {formatIndianLakhs(m.foValue)}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Clean Legend Strip */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    padding: '0.75rem 0.25rem 0'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                        <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: '#3B82F6' }} />
                        <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>Secondary Sales (SEC)</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                        <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: '#8B5CF6' }} />
                        <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>Free Offer (FO)</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                        <span style={{ color: '#D97706', fontSize: '0.8125rem' }}>★</span>
                        <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>Peak Billing Month</span>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                      FO % = (FO Value / SEC Value) × 100
                    </div>
                  </div>
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* ── 3. DIVISION-WISE COMPARISON CHART ── */}
      {activeTab === 'division' && divisionBreakdown && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Alpha vs Beta Division Comparison • {formatMonthLabel(selectedMonth)}
            </h4>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1rem',
            padding: '1rem 0'
          }}>
            {/* Alpha Card Chart */}
            <div style={{
              border: '1px solid #DBEAFE',
              background: '#F0F7FF',
              borderRadius: '0.75rem',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, fontSize: '0.9375rem', color: '#1E40AF' }}>Alpha Division</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#2563EB', background: '#DBEAFE', padding: '2px 8px', borderRadius: '4px' }}>
                  {divisionBreakdown.alpha.percentOfTotal.toFixed(1)}% Share
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>SEC Value (Paid)</div>
                  <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#1D4ED8' }}>{formatIndianLakhs(divisionBreakdown.alpha.secValue)}</div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>FO Value (Free)</span>
                    <span style={{
                      fontSize: '0.6875rem',
                      fontWeight: 800,
                      color: '#7C3AED',
                      background: '#EDE9FE',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      whiteSpace: 'nowrap'
                    }}>
                      {(divisionBreakdown.alpha.foRatioPercent ?? (divisionBreakdown.alpha.secValue > 0 ? (divisionBreakdown.alpha.foValue / divisionBreakdown.alpha.secValue) * 100 : 0)).toFixed(1)}% FO
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#7C3AED' }}>{formatIndianLakhs(divisionBreakdown.alpha.foValue)}</div>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280' }}>
                      ({(divisionBreakdown.alpha.foRatioPercent ?? (divisionBreakdown.alpha.secValue > 0 ? (divisionBreakdown.alpha.foValue / divisionBreakdown.alpha.secValue) * 100 : 0)).toFixed(1)}% of SEC)
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600, borderTop: '1px solid #DBEAFE', paddingTop: '0.5rem' }}>
                Stockists: <strong>{divisionBreakdown.alpha.activeStockists} / {divisionBreakdown.alpha.totalStockists}</strong> ({((divisionBreakdown.alpha.activeStockists / (divisionBreakdown.alpha.totalStockists || 1)) * 100).toFixed(1)}% Active)
              </div>
            </div>

            {/* Beta Card Chart */}
            <div style={{
              border: '1px solid #EDE9FE',
              background: '#FAF5FF',
              borderRadius: '0.75rem',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, fontSize: '0.9375rem', color: '#6B21A8' }}>Beta Division</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#7C3AED', background: '#EDE9FE', padding: '2px 8px', borderRadius: '4px' }}>
                  {divisionBreakdown.beta.percentOfTotal.toFixed(1)}% Share
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>SEC Value (Paid)</div>
                  <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#1D4ED8' }}>{formatIndianLakhs(divisionBreakdown.beta.secValue)}</div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>FO Value (Free)</span>
                    <span style={{
                      fontSize: '0.6875rem',
                      fontWeight: 800,
                      color: '#7C3AED',
                      background: '#EDE9FE',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      whiteSpace: 'nowrap'
                    }}>
                      {(divisionBreakdown.beta.foRatioPercent ?? (divisionBreakdown.beta.secValue > 0 ? (divisionBreakdown.beta.foValue / divisionBreakdown.beta.secValue) * 100 : 0)).toFixed(1)}% FO
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#7C3AED' }}>{formatIndianLakhs(divisionBreakdown.beta.foValue)}</div>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280' }}>
                      ({(divisionBreakdown.beta.foRatioPercent ?? (divisionBreakdown.beta.secValue > 0 ? (divisionBreakdown.beta.foValue / divisionBreakdown.beta.secValue) * 100 : 0)).toFixed(1)}% of SEC)
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600, borderTop: '1px solid #EDE9FE', paddingTop: '0.5rem' }}>
                Stockists: <strong>{divisionBreakdown.beta.activeStockists} / {divisionBreakdown.beta.totalStockists}</strong> ({((divisionBreakdown.beta.activeStockists / (divisionBreakdown.beta.totalStockists || 1)) * 100).toFixed(1)}% Active)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 4. STOCKIST-WISE CHART ── */}
      {activeTab === 'stockist' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Top 10 Stockists by {metric === 'sec' ? 'Paid Secondary Sales' : 'Free Offer Value'} • {formatMonthLabel(selectedMonth)}
            </h4>
            {/* Pie vs Bars Toggle */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              background: '#F1F5F9',
              borderRadius: '0.375rem',
              padding: '2px',
              border: '1px solid #E2E8F0',
              gap: '2px'
            }}>
              <button
                type="button"
                onClick={() => setStockistDisplayMode('pie')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: stockistDisplayMode === 'pie' ? '#0F172A' : 'transparent',
                  color: stockistDisplayMode === 'pie' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <PieChartIcon size={12} />
                <span>Pie Chart</span>
              </button>
              <button
                type="button"
                onClick={() => setStockistDisplayMode('bars')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: stockistDisplayMode === 'bars' ? '#0F172A' : 'transparent',
                  color: stockistDisplayMode === 'bars' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <BarChart3 size={12} />
                <span>Bars</span>
              </button>
            </div>
          </div>

          {filteredStockists.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
              No stockist data available for this selection.
            </div>
          ) : stockistDisplayMode === 'pie' ? (
            renderDonutPie({
              items: filteredStockists.map(s => ({
                key: s.stockistName,
                label: s.stockistName,
                val: metric === 'sec' ? s.secValue : s.foValue,
                subLabel: s.headquarters
              })),
              centerTitle: formatIndianLakhs(Math.max(1, filteredStockists.reduce((sum, s) => sum + (metric === 'sec' ? s.secValue : s.foValue), 0))),
              centerSub: 'Top 10 Stockists',
              showDualMetrics: false,
              emptyMessage: 'No stockist data available for this selection.'
            })
          ) : (
            (() => {
              const maxStkVal = Math.max(1, ...filteredStockists.map(s => (metric === 'sec' ? s.secValue : s.foValue)))
              const topStkName = filteredStockists[0]?.stockistName

              return (
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: '0.625rem',
                  height: '275px',
                  padding: '2rem 0.5rem 0.75rem',
                  borderBottom: '1px solid #E2E8F0',
                  overflowX: 'auto'
                }}>
                  {filteredStockists.map(s => {
                    const val = metric === 'sec' ? s.secValue : s.foValue
                    const heightPercent = Math.max(8, Math.round((val / maxStkVal) * 100))
                    const isTop = s.stockistName === topStkName
                    const barColor = metric === 'sec'
                      ? isTop ? 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' : 'linear-gradient(180deg, #3B82F6 0%, #60A5FA 100%)'
                      : isTop ? 'linear-gradient(180deg, #7C3AED 0%, #6D28D9 100%)' : 'linear-gradient(180deg, #8B5CF6 0%, #A78BFA 100%)'

                    return (
                      <div
                        key={s.stockistName}
                        style={{
                          flex: 1,
                          minWidth: '90px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          height: '100%',
                          justifyContent: 'flex-end',
                          position: 'relative'
                        }}
                        title={`${s.stockistName}: ₹${val.toLocaleString('en-IN')}`}
                      >
                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#475569',
                          marginBottom: '0.375rem',
                          whiteSpace: 'nowrap'
                        }}>
                          {formatIndianLakhs(val)}
                        </div>

                        <div style={{
                          width: '100%',
                          maxWidth: '42px',
                          height: `${heightPercent}%`,
                          background: barColor,
                          borderRadius: '0.375rem 0.375rem 0 0',
                          position: 'relative',
                          display: 'flex',
                          justifyContent: 'center',
                          transition: 'height 0.3s ease'
                        }}>
                          {isTop && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '4px',
                                color: '#FEF08A',
                                fontSize: '0.75rem',
                                textShadow: '0 1px 2px rgba(0,0,0,0.4)'
                              }}
                              title="★ #1 Stockist"
                            >
                              ★
                            </span>
                          )}
                        </div>

                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#334155',
                          marginTop: '0.625rem',
                          textAlign: 'center',
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          width: '100%',
                          padding: '0 2px'
                        }}>
                          {s.stockistName}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* ── 5. HEADQUARTERS-WISE CHART (EXISTING REGIONAL HQ PERFORMANCE) ── */}
      {activeTab === 'hq' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h4 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Headquarters-Wise Sales Performance • {formatMonthLabel(selectedMonth)}
            </h4>
            {/* Pie vs Bars Toggle */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              background: '#F1F5F9',
              borderRadius: '0.375rem',
              padding: '2px',
              border: '1px solid #E2E8F0',
              gap: '2px'
            }}>
              <button
                type="button"
                onClick={() => setHqDisplayMode('pie')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: hqDisplayMode === 'pie' ? '#0F172A' : 'transparent',
                  color: hqDisplayMode === 'pie' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <PieChartIcon size={12} />
                <span>Pie Chart</span>
              </button>
              <button
                type="button"
                onClick={() => setHqDisplayMode('bars')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0.25rem 0.55rem',
                  borderRadius: '0.25rem',
                  border: 'none',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: hqDisplayMode === 'bars' ? '#0F172A' : 'transparent',
                  color: hqDisplayMode === 'bars' ? '#fff' : '#64748B',
                  transition: 'all 0.15s ease'
                }}
              >
                <BarChart3 size={12} />
                <span>Bars</span>
              </button>
            </div>
          </div>

          {regions.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
              No headquarters sales data available for this selection.
            </div>
          ) : hqDisplayMode === 'pie' ? (
            renderDonutPie({
              items: regions.map(r => ({
                key: r.region,
                label: r.region,
                val: metric === 'sec' ? r.secValue : r.foValue,
                subLabel: `${r.stockistCount} Stockists`
              })),
              centerTitle: formatIndianLakhs(Math.max(1, regions.reduce((sum, r) => sum + (metric === 'sec' ? r.secValue : r.foValue), 0))),
              centerSub: 'All Headquarters',
              showDualMetrics: false,
              emptyMessage: 'No headquarters sales data available for this selection.'
            })
          ) : (
            (() => {
              const maxHqVal = Math.max(1, ...regions.map(r => (metric === 'sec' ? r.secValue : r.foValue)))
              const topRegionName = regions.reduce((prev, curr) => {
                const valCurr = metric === 'sec' ? curr.secValue : curr.foValue
                const valPrev = metric === 'sec' ? prev.secValue : prev.foValue
                return valCurr > valPrev ? curr : prev
              }, regions[0])?.region

              return (
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: '0.75rem',
                  height: '275px',
                  padding: '2rem 0.5rem 0.75rem',
                  borderBottom: '1px solid #E2E8F0',
                  overflowX: 'auto',
                  position: 'relative'
                }}>
                  {regions.map(r => {
                    const val = metric === 'sec' ? r.secValue : r.foValue
                    const heightPercent = Math.max(6, Math.round((val / maxHqVal) * 100))
                    const isTop = r.region === topRegionName
                    const barColor = metric === 'sec'
                      ? isTop ? 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' : 'linear-gradient(180deg, #3B82F6 0%, #60A5FA 100%)'
                      : isTop ? 'linear-gradient(180deg, #7C3AED 0%, #6D28D9 100%)' : 'linear-gradient(180deg, #8B5CF6 0%, #A78BFA 100%)'

                    return (
                      <div
                        key={r.region}
                        style={{
                          flex: 1,
                          minWidth: '85px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          height: '100%',
                          justifyContent: 'flex-end',
                          position: 'relative'
                        }}
                        title={`${r.region}: ${formatIndianCurrency(val)} (${r.stockistCount} Stockists)`}
                      >
                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#475569',
                          marginBottom: '0.375rem',
                          whiteSpace: 'nowrap'
                        }}>
                          {formatIndianLakhs(val)}
                        </div>

                        <div style={{
                          width: '100%',
                          maxWidth: '42px',
                          height: `${heightPercent}%`,
                          background: barColor,
                          borderRadius: '0.375rem 0.375rem 0 0',
                          position: 'relative',
                          display: 'flex',
                          justifyContent: 'center',
                          transition: 'height 0.3s ease'
                        }}>
                          {isTop && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '4px',
                                color: '#FEF08A',
                                fontSize: '0.75rem',
                                textShadow: '0 1px 2px rgba(0,0,0,0.4)'
                              }}
                              title="★ Top Headquarters"
                            >
                              ★
                            </span>
                          )}
                        </div>

                        <div style={{
                          fontSize: '0.6875rem',
                          fontWeight: isTop ? 900 : 700,
                          color: isTop ? '#0F172A' : '#475569',
                          marginTop: '0.625rem',
                          textAlign: 'center',
                          lineHeight: 1.25,
                          wordBreak: 'break-word',
                          width: '100%',
                          padding: '0 2px'
                        }}>
                          {r.region}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* ── Chart Footer & Legend Key (Mandatory per rule) ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        fontSize: '0.6875rem',
        color: '#64748B',
        paddingTop: '0.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <span style={{ color: '#EAB308', fontWeight: 900 }}>★</span>
            <span>Top Rank Performer</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#2563EB' }} />
            <span>Secondary Sales (SEC)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#8B5CF6' }} />
            <span>Free Offer (FO)</span>
          </div>
        </div>

        <div style={{ fontWeight: 600 }}>
          {activeTab === 'product' && `${filteredProducts.length} Leading Products displayed`}
          {activeTab === 'trend' && `${monthlyTrendData.length} Months Total Progression`}
          {activeTab === 'stockist' && `${filteredStockists.length} Top Stockists displayed`}
          {activeTab === 'hq' && `${regions.length} Active Headquarters`}
          {activeTab === 'division' && 'Beta & Alpha Portfolios'}
        </div>
      </div>
    </div>
  )
}
