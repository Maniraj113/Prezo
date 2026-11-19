// src/components/secondary-sales/SecondarySalesUnifiedTable.tsx
'use client'

import React, { useState, useMemo } from 'react'
import { Package, Store, Search } from 'lucide-react'
import { ProductRankItem, StockistRankItem } from '@/services/secondarySalesService'
import { formatIndianCurrency, formatIndianLakhs, formatIndianNumber } from './utils'
import { getTenantDivisions } from '@/lib/config/tenant'
import { Pagination } from '@/components/ui/Pagination'

interface Props {
  products: ProductRankItem[]
  stockists: StockistRankItem[]
  activeDivision: string
  onSelectDivision: (division: string) => void
  activeHeadquarters: string
  onSelectHeadquarters: (headquarters: string) => void
  availableHeadquarters: string[]
  userRole?: string
  totalMasterStockists?: number
}

const PAGE_SIZE = 10

export function SecondarySalesUnifiedTable({
  products,
  stockists,
  activeDivision,
  onSelectDivision,
  activeHeadquarters,
  onSelectHeadquarters,
  availableHeadquarters,
  userRole,
  totalMasterStockists
}: Props) {
  const [activeTab, setActiveTab] = useState<'products' | 'stockists'>('products')
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Core' | 'NonCore'>('ALL')
  const [page, setPage] = useState(1)
  const [expandedHqStockist, setExpandedHqStockist] = useState<string | null>(null)

  const isManager = ['area_manager', 'division_manager'].includes(userRole || '')

  // Division totals for percentage calculations
  const { divisionTotalSec, divisionTotalFo } = useMemo(() => {
    let sec = 0
    let fo = 0
    products.forEach(p => {
      if (activeDivision === 'ALL' || p.division.toLowerCase() === activeDivision.toLowerCase()) {
        sec += p.secValue
        fo += p.foValue
      }
    })
    return { divisionTotalSec: sec, divisionTotalFo: fo }
  }, [products, activeDivision])

  // Reset page when filters change
  const handleTabChange = (tab: 'products' | 'stockists') => {
    setActiveTab(tab)
    setSearchTerm('')
    setPage(1)
  }

  const handleDivisionFilterChange = (div: string) => {
    onSelectDivision(div)
    setPage(1)
  }

  // 1. Filtered Products
  const filteredProducts = useMemo(() => {
    let list = products
    if (activeDivision !== 'ALL') {
      list = list.filter(p => p.division.toLowerCase() === activeDivision.toLowerCase())
    }
    if (categoryFilter === 'Core') {
      list = list.filter(p => p.category === 'Core Brands')
    } else if (categoryFilter === 'NonCore') {
      list = list.filter(p => p.category === 'Non Core Brands')
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase()
      list = list.filter(p => p.productName.toLowerCase().includes(q))
    }
    return list
  }, [products, activeDivision, categoryFilter, searchTerm])

  // 2. Filtered Stockists - strictly unique stockists across Beta and Alpha
  const filteredStockists = useMemo(() => {
    let list = stockists
    if (activeDivision !== 'ALL') {
      list = list.filter(s =>
        s.division.toLowerCase().includes(activeDivision.toLowerCase())
      )
    }
    if (activeHeadquarters !== 'ALL') {
      list = list.filter(s =>
        s.headquarters.toUpperCase().includes(activeHeadquarters.toUpperCase())
      )
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase()
      list = list.filter(s =>
        s.stockistName.toLowerCase().includes(q) ||
        s.headquarters.toLowerCase().includes(q)
      )
    }
    return list
  }, [stockists, activeDivision, activeHeadquarters, searchTerm])

  // Pagination bounds
  const currentTotal = activeTab === 'products' ? filteredProducts.length : filteredStockists.length
  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredProducts.slice(start, start + PAGE_SIZE)
  }, [filteredProducts, page])

  const paginatedStockists = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredStockists.slice(start, start + PAGE_SIZE)
  }, [filteredStockists, page])

  return (
    <div style={{
      background: '#fff',
      borderRadius: '0.875rem',
      border: '1px solid #E2E8F0',
      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      <style>{`
        @media (max-width: 768px) {
          .sec-sales-desktop-table {
            display: none !important;
          }
          .sec-sales-mobile-cards {
            display: flex !important;
          }
          .sec-sales-ctrl-header {
            padding: 0.75rem 0.85rem !important;
            gap: 0.5rem !important;
          }
          .sec-sales-tabs {
            width: 100% !important;
          }
          .sec-sales-tab-btn {
            flex: 1 1 50% !important;
            justify-content: center !important;
            padding: 0.4rem 0.5rem !important;
            font-size: 0.75rem !important;
          }
          .sec-sales-filters {
            width: 100% !important;
            flex-direction: column !important;
            align-items: stretch !important;
          }
          .sec-sales-search {
            width: 100% !important;
          }
          .sec-sales-search input {
            width: 100% !important;
          }
          .sec-sales-footer {
            padding: 0.65rem 0.85rem !important;
          }
        }
        @media (min-width: 769px) {
          .sec-sales-desktop-table {
            display: block !important;
          }
          .sec-sales-mobile-cards {
            display: none !important;
          }
        }
      `}</style>

      {/* Table Header Controls */}
      <div className="sec-sales-ctrl-header" style={{
        padding: '1rem 1.25rem',
        borderBottom: '1px solid #E2E8F0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        background: '#FAFBFD'
      }}>
        {/* Left: View Tabs (Products vs Stockists) */}
        <div className="sec-sales-tabs" style={{
          display: 'flex',
          background: '#F1F5F9',
          borderRadius: '0.5rem',
          padding: '0.25rem',
          border: '1px solid #E2E8F0'
        }}>
          <button
            type="button"
            className="sec-sales-tab-btn"
            onClick={() => handleTabChange('products')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.45rem 0.875rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.78125rem',
              fontWeight: 800,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              background: activeTab === 'products' ? '#0F172A' : 'transparent',
              color: activeTab === 'products' ? '#fff' : '#64748B'
            }}
          >
            <Package size={14} />
            <span>Products ({filteredProducts.length})</span>
          </button>

          <button
            type="button"
            className="sec-sales-tab-btn"
            onClick={() => handleTabChange('stockists')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.45rem 0.875rem',
              borderRadius: '0.375rem',
              border: 'none',
              fontSize: '0.78125rem',
              fontWeight: 800,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              background: activeTab === 'stockists' ? '#0F172A' : 'transparent',
              color: activeTab === 'stockists' ? '#fff' : '#64748B'
            }}
          >
            <Store size={14} />
            <span>Stockists ({filteredStockists.length})</span>
          </button>
        </div>

        {/* Right: Division Filter Pills (CEO/Admin only) + Category/HQ Filter + Search Input */}
        <div className="sec-sales-filters" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Division Filter: Shown only for CEO / Admin */}
          {!isManager && (
            <div style={{
              display: 'flex',
              background: '#F1F5F9',
              borderRadius: '0.5rem',
              padding: '0.2rem',
              border: '1px solid #E2E8F0'
            }}>
              {[
                { key: 'ALL', label: 'All' },
                ...getTenantDivisions().map(d => ({ key: d, label: d }))
              ].map(d => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => handleDivisionFilterChange(d.key)}
                  style={{
                    padding: '0.3rem 0.625rem',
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

          {/* Headquarters Filter (Stockists tab only) */}
          {activeTab === 'stockists' && (
            <select
              value={activeHeadquarters}
              onChange={(e) => {
                onSelectHeadquarters(e.target.value)
                setPage(1)
              }}
              style={{
                padding: '0.375rem 0.5rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#334155',
                background: '#fff',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All HQ ({availableHeadquarters.length})</option>
              {availableHeadquarters.map(hq => (
                <option key={hq} value={hq}>{hq} HQ</option>
              ))}
            </select>
          )}

          {/* Category Filter (Products tab only) */}
          {activeTab === 'products' && (
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as 'ALL' | 'Core' | 'NonCore')
                setPage(1)
              }}
              style={{
                padding: '0.375rem 0.5rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#334155',
                background: '#fff',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Categories</option>
              <option value="Core">★ Core Portfolio Only</option>
              <option value="NonCore">○ Non-Core Brands Only</option>
            </select>
          )}

          {/* Search Box */}
          <div className="sec-sales-search" style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.375rem',
            background: '#fff',
            border: '1px solid #CBD5E1',
            borderRadius: '0.5rem',
            padding: '0.35rem 0.5rem'
          }}>
            <Search size={13} color="#94A3B8" />
            <input
              type="text"
              placeholder={activeTab === 'products' ? 'Search product...' : 'Search stockist...'}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
              style={{
                border: 'none',
                outline: 'none',
                fontSize: '0.72rem',
                color: '#0F172A',
                fontWeight: 600,
                width: '120px'
              }}
            />
          </div>
        </div>
      </div>

      {/* ── 1. MAIN FULL-WIDTH TABLE VIEW (DESKTOP ONLY FOR CEO / LAPTOP) ── */}
      <div className="sec-sales-desktop-table" style={{ overflowX: 'auto' }}>
        {activeTab === 'products' ? (
          /* Products Full-Width Table */
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '0.75rem', fontWeight: 800 }}>
                <th style={{ padding: '0.75rem 1rem', width: '45px' }}>#</th>
                <th style={{ padding: '0.75rem 0.5rem', width: '40px', textAlign: 'center' }} title="★ Core Brand | ○ Non-Core Brand">Type</th>
                <th style={{ padding: '0.75rem 1rem' }}>Product Name</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>NRV Rate</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>SEC Qty</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#1D4ED8' }}>SEC Value (% Share)</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>FO Qty</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#6D28D9' }}>FO Value (% Scheme)</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Stockists</th>
              </tr>
            </thead>
            <tbody>
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
                    No products found matching active filters.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p, idx) => {
                  const rank = (page - 1) * PAGE_SIZE + idx + 1
                  const isCore = p.category === 'Core Brands'
                  const secPercent = divisionTotalSec > 0 ? (p.secValue / divisionTotalSec) * 100 : 0
                  const foPercent = divisionTotalFo > 0 ? (p.foValue / divisionTotalFo) * 100 : 0
                  const foRatio = p.secValue > 0 ? (p.foValue / p.secValue) * 100 : 0
                  return (
                    <tr
                      key={`${p.division}_${p.productName}`}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        transition: 'background 0.1s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: rank <= 3 ? '#2563EB' : '#94A3B8' }}>
                        {rank}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                        {isCore ? (
                          <span
                            title="★ Core Portfolio Brand"
                            style={{
                              color: '#D97706',
                              fontSize: '0.9375rem',
                              fontWeight: 900
                            }}
                          >
                            ★
                          </span>
                        ) : (
                          <span
                            title="○ Non-Core Brand"
                            style={{
                              color: '#94A3B8',
                              fontSize: '0.8125rem'
                            }}
                          >
                            ○
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#0F172A' }}>
                        {p.productName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#475569' }}>
                        ₹{p.nrv.toFixed(2)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                        {formatIndianNumber(p.secQty)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        <div style={{ fontWeight: 900, color: '#1D4ED8' }}>
                          {formatIndianLakhs(p.secValue)}
                        </div>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#2563EB', marginTop: '1px' }}>
                          {secPercent.toFixed(1)}% Share
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>
                        {formatIndianNumber(p.foQty)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }} title={`${p.productName}: ₹${p.foValue.toLocaleString('en-IN')} is ${foPercent.toFixed(1)}% of division FO with a ${foRatio.toFixed(1)}% scheme ratio`}>
                        <div style={{ fontWeight: 800, color: '#7C3AED' }}>
                          {formatIndianLakhs(p.foValue)}
                        </div>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#7C3AED', marginTop: '1px' }}>
                          {foPercent.toFixed(1)}% Share <span style={{ color: '#94A3B8', fontWeight: 600 }}>({foRatio.toFixed(1)}% FO)</span>
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: '#64748B' }}>
                        {p.stockistsSellingCount}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        ) : (
          /* Stockists Full-Width Table */
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '0.75rem', fontWeight: 800 }}>
                <th style={{ padding: '0.75rem 1rem', width: '45px' }}>#</th>
                <th style={{ padding: '0.75rem 1rem' }}>Stockist Name</th>
                <th style={{ padding: '0.75rem 1rem' }}>Headquarters (HQ)</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>SEC Qty</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#1D4ED8' }}>SEC Value</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>FO Qty</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#6D28D9' }}>FO Value</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>FO Ratio</th>
              </tr>
            </thead>
            <tbody>
              {paginatedStockists.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
                    No stockists found matching active filters.
                  </td>
                </tr>
              ) : (
                paginatedStockists.map((s, idx) => {
                  const rank = (page - 1) * PAGE_SIZE + idx + 1
                  const hqList = s.headquarters ? s.headquarters.split(',').map(h => h.trim()).filter(Boolean) : []
                  const isMultiHq = hqList.length > 2
                  const isExpanded = expandedHqStockist === s.stockistName
                  return (
                    <tr
                      key={s.stockistName}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        transition: 'background 0.1s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: rank <= 3 ? '#2563EB' : '#94A3B8' }}>
                        {rank}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#0F172A' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
                          <span>{s.stockistName}</span>
                          {s.division && (
                            <span style={{
                              fontSize: '0.625rem',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '0.25rem',
                              fontWeight: 700,
                              background: s.division.includes('Alpha') && s.division.includes('Beta') ? '#FEF3C7' : s.division.includes('Alpha') ? '#EFF6FF' : '#F5F3FF',
                              color: s.division.includes('Alpha') && s.division.includes('Beta') ? '#B45309' : s.division.includes('Alpha') ? '#2563EB' : '#7C3AED'
                            }}>
                              {s.division}
                            </span>
                          )}
                          {s.isPlaceholder && (
                            <span style={{ fontSize: '0.625rem', padding: '0.1rem 0.35rem', background: '#F1F5F9', color: '#64748B', borderRadius: '0.25rem' }}>
                              Slot
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', position: 'relative' }}>
                        {isMultiHq ? (
                          <div style={{ display: 'inline-block', position: 'relative' }}>
                            <button
                              type="button"
                              onClick={() => setExpandedHqStockist(isExpanded ? null : s.stockistName)}
                              style={{
                                padding: '0.2rem 0.5rem',
                                borderRadius: '0.375rem',
                                background: isExpanded ? '#EFF6FF' : '#F1F5F9',
                                border: isExpanded ? '1px solid #3B82F6' : '1px solid #E2E8F0',
                                color: isExpanded ? '#1D4ED8' : '#334155',
                                fontSize: '0.6875rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="Click to view all headquarters"
                            >
                              <span>All HQs ({hqList.length})</span>
                              <span style={{ fontSize: '0.6rem' }}>{isExpanded ? '▲' : '▼'}</span>
                            </button>
                            {isExpanded && (
                              <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 4px)',
                                left: 0,
                                zIndex: 100,
                                background: '#FFFFFF',
                                border: '1px solid #CBD5E1',
                                borderRadius: '0.5rem',
                                boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)',
                                padding: '0.5rem',
                                width: '240px',
                                maxHeight: '180px',
                                overflowY: 'auto',
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '0.25rem'
                              }}>
                                {hqList.map(h => (
                                  <span
                                    key={h}
                                    style={{
                                      padding: '0.15rem 0.4rem',
                                      borderRadius: '0.25rem',
                                      background: '#F1F5F9',
                                      color: '#1E293B',
                                      fontSize: '0.625rem',
                                      fontWeight: 700
                                    }}
                                  >
                                    {h}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '0.375rem',
                            background: '#F1F5F9',
                            color: '#334155',
                            fontSize: '0.6875rem',
                            fontWeight: 700
                          }}>
                            {s.headquarters} HQ
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                        {formatIndianNumber(s.secQty)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 900, color: '#1D4ED8' }}>
                        {formatIndianCurrency(s.secValue)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>
                        {formatIndianNumber(s.foQty)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#7C3AED' }}>
                        {formatIndianCurrency(s.foValue)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: s.foRatioPercent > 25 ? '#DC2626' : '#64748B' }}>
                        {s.foRatioPercent.toFixed(1)}%
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* ── 2. NATIVE MOBILE CARDS (MOBILE ONLY FOR AREA MANAGERS, DIVISION MANAGERS, MRs) ── */}
      <div className="sec-sales-mobile-cards" style={{ display: 'none', flexDirection: 'column', gap: '0.625rem', padding: '0.75rem' }}>
        {activeTab === 'products' ? (
          paginatedProducts.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.75rem' }}>
              No products found matching active filters.
            </div>
          ) : (
            paginatedProducts.map((p, idx) => {
              const rank = (page - 1) * PAGE_SIZE + idx + 1
              const isCore = p.category === 'Core Brands'
              const secPercent = divisionTotalSec > 0 ? (p.secValue / divisionTotalSec) * 100 : 0
              const foPercent = divisionTotalFo > 0 ? (p.foValue / divisionTotalFo) * 100 : 0
              return (
                <div
                  key={`${p.division}_${p.productName}`}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '0.625rem',
                    padding: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                  }}
                >
                  {/* Row 1: Rank, Name, Core/Non-Core Pill */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, flex: 1 }}>
                      <span style={{
                        fontSize: '0.6875rem',
                        fontWeight: 800,
                        color: rank <= 3 ? '#2563EB' : '#94A3B8',
                        background: rank <= 3 ? '#EFF6FF' : '#F1F5F9',
                        padding: '1px 5px',
                        borderRadius: '4px',
                        flexShrink: 0
                      }}>
                        #{rank}
                      </span>
                      <span style={{
                        fontWeight: 800,
                        fontSize: '0.8125rem',
                        color: '#0F172A',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {p.productName}
                      </span>
                    </div>

                    <span style={{
                      padding: '1px 6px',
                      borderRadius: '999px',
                      fontSize: '0.625rem',
                      fontWeight: 800,
                      flexShrink: 0,
                      background: isCore ? '#FEF3C7' : '#F1F5F9',
                      color: isCore ? '#D97706' : '#64748B',
                      border: isCore ? '1px solid #FDE68A' : '1px solid #E2E8F0'
                    }}>
                      {isCore ? '★ CORE' : '○ NON-CORE'}
                    </span>
                  </div>

                  {/* Row 2: Rate & Stockist count */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.75rem',
                    background: '#F8FAFC',
                    padding: '0.375rem 0.5rem',
                    borderRadius: '0.375rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 600 }}>Rate:</span>
                      <span style={{ fontWeight: 700, color: '#334155' }}>₹{p.nrv.toFixed(2)}</span>
                    </div>

                    <span style={{
                      fontSize: '0.625rem',
                      fontWeight: 700,
                      color: '#2563EB',
                      background: '#EFF6FF',
                      padding: '1px 5px',
                      borderRadius: '3px'
                    }}>
                      {p.stockistsSellingCount} Stockists
                    </span>
                  </div>

                  {/* Row 3: Paid SEC vs Free Offer (FO) Units & Values Strip */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '0.375rem',
                    fontSize: '0.6875rem'
                  }}>
                    <div style={{
                      background: '#EFF6FF',
                      borderRadius: '0.375rem',
                      padding: '0.3rem 0.5rem',
                      border: '1px solid #DBEAFE',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#1D4ED8' }}>SEC:</span>
                      <span style={{ fontWeight: 800, color: '#1E40AF' }}>
                        {formatIndianNumber(p.secQty)} <span style={{ fontSize: '0.625rem', fontWeight: 700 }}>({formatIndianLakhs(p.secValue)} • {secPercent.toFixed(1)}%)</span>
                      </span>
                    </div>

                    <div style={{
                      background: '#F5F3FF',
                      borderRadius: '0.375rem',
                      padding: '0.3rem 0.5rem',
                      border: '1px solid #EDE9FE',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#6D28D9' }}>FO:</span>
                      <span style={{ fontWeight: 800, color: '#5B21B6' }}>
                        {formatIndianNumber(p.foQty)} <span style={{ fontSize: '0.625rem', fontWeight: 700 }}>({formatIndianLakhs(p.foValue)} • {foPercent.toFixed(1)}%)</span>
                      </span>
                    </div>
                  </div>
                </div>
              )
            })
          )
        ) : (
          paginatedStockists.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.75rem' }}>
              No stockists found matching active filters.
            </div>
          ) : (
            paginatedStockists.map((s, idx) => {
              const rank = (page - 1) * PAGE_SIZE + idx + 1
              return (
                <div
                  key={s.stockistName}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '0.625rem',
                    padding: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                  }}
                >
                  {/* Row 1: Rank, Stockist Name, HQ Pill */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0, flex: 1, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: '0.6875rem',
                        fontWeight: 800,
                        color: rank <= 3 ? '#2563EB' : '#94A3B8',
                        background: rank <= 3 ? '#EFF6FF' : '#F1F5F9',
                        padding: '1px 5px',
                        borderRadius: '4px',
                        flexShrink: 0
                      }}>
                        #{rank}
                      </span>
                      <span style={{
                        fontWeight: 800,
                        fontSize: '0.8125rem',
                        color: '#0F172A',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {s.stockistName}
                      </span>
                      {s.division && (
                        <span style={{
                          fontSize: '0.5625rem',
                          padding: '1px 5px',
                          borderRadius: '3px',
                          fontWeight: 700,
                          background: s.division.includes('Alpha') && s.division.includes('Beta') ? '#FEF3C7' : s.division.includes('Alpha') ? '#EFF6FF' : '#F5F3FF',
                          color: s.division.includes('Alpha') && s.division.includes('Beta') ? '#B45309' : s.division.includes('Alpha') ? '#2563EB' : '#7C3AED',
                          flexShrink: 0
                        }}>
                          {s.division}
                        </span>
                      )}
                      {s.isPlaceholder && (
                        <span style={{ fontSize: '0.5625rem', padding: '1px 4px', background: '#F1F5F9', color: '#64748B', borderRadius: '3px', flexShrink: 0 }}>
                          Slot
                        </span>
                      )}
                    </div>

                    {/* HQ Pill / Multi-HQ Button */}
                    {s.headquarters && s.headquarters.split(',').length > 2 ? (
                      <span style={{
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                        background: '#EFF6FF',
                        color: '#1D4ED8',
                        flexShrink: 0
                      }}>
                        All HQs ({s.headquarters.split(',').length})
                      </span>
                    ) : (
                      <span style={{
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '0.625rem',
                        fontWeight: 700,
                        background: '#F1F5F9',
                        color: '#334155',
                        flexShrink: 0
                      }}>
                        {s.headquarters} HQ
                      </span>
                    )}
                  </div>

                  {/* Row 2: FO Ratio */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    fontSize: '0.75rem',
                    background: '#F8FAFC',
                    padding: '0.25rem 0.5rem',
                    borderRadius: '0.375rem'
                  }}>
                    <span style={{
                      fontSize: '0.625rem',
                      fontWeight: 800,
                      color: s.foRatioPercent > 25 ? '#DC2626' : '#64748B',
                      background: s.foRatioPercent > 25 ? '#FEF2F2' : '#F1F5F9',
                      padding: '1px 5px',
                      borderRadius: '3px'
                    }}>
                      {s.foRatioPercent.toFixed(1)}% FO Ratio
                    </span>
                  </div>

                  {/* Row 3: SEC Value vs FO Value */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '0.375rem',
                    fontSize: '0.6875rem'
                  }}>
                    <div style={{
                      background: '#EFF6FF',
                      borderRadius: '0.375rem',
                      padding: '0.3rem 0.5rem',
                      border: '1px solid #DBEAFE',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#1D4ED8' }}>SEC:</span>
                      <span style={{ fontWeight: 800, color: '#1E40AF' }}>
                        {formatIndianCurrency(s.secValue)}
                      </span>
                    </div>

                    <div style={{
                      background: '#F5F3FF',
                      borderRadius: '0.375rem',
                      padding: '0.3rem 0.5rem',
                      border: '1px solid #EDE9FE',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#6D28D9' }}>FO:</span>
                      <span style={{ fontWeight: 800, color: '#5B21B6' }}>
                        {formatIndianCurrency(s.foValue)}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })
          )
        )}
      </div>

      {/* Footer: Legend & Bounded 10-Item Pagination */}
      <div className="sec-sales-footer" style={{
        padding: '0.875rem 1.25rem',
        borderTop: '1px solid #E2E8F0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        background: '#FAFBFD',
        fontSize: '0.75rem'
      }}>
        {/* Legend */}
        {activeTab === 'products' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#64748B' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span style={{ color: '#D97706', fontWeight: 900 }}>★</span> Core Portfolio Brand
            </span>
            <span>•</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span style={{ color: '#94A3B8' }}>○</span> Non-Core Brand
            </span>
          </div>
        ) : (
          <div style={{ color: '#64748B' }}>
            {filteredStockists.length} Active billing stockists{totalMasterStockists ? ` out of ${totalMasterStockists} registered master stockists` : ''} across {availableHeadquarters.length} headquarters
          </div>
        )}

        {/* Pagination Controls */}
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={currentTotal}
          onPageChange={setPage}
          label={activeTab === 'products' ? 'Products' : 'Stockists'}
        />
      </div>
    </div>
  )
}
