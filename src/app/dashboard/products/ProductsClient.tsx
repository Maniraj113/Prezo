'use client'

import { getTenantDivisions } from '@/lib/config/tenant'
import { useState, useMemo } from 'react'
import { Search, Star } from 'lucide-react'
import type React from 'react'
import type { Product } from '@/types/database'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { PAGE_TITLE_STYLE, PAGE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'
import { FIELD_STYLE } from '@/components/ui/controlStyles'
import { Pagination, usePagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { PageSizeToggle } from '@/components/ui/PageSizeToggle'

interface ProductsClientProps {
  products: Product[]
  userRole?: string
  userDivision?: string | null
}

// Division badge colours by position in the tenant's division list (no names in code)
const TH: React.CSSProperties = { padding: '0.5rem 0.625rem', fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'left', whiteSpace: 'nowrap', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }
const TD: React.CSSProperties = { padding: '0.45rem 0.625rem', fontSize: '0.8125rem', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', borderBottom: '1px solid #F1F5F9', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }

const TONES = [
  { color: '#3B6FFF', bg: 'rgba(59,111,255,0.08)' },
  { color: '#10B981', bg: 'rgba(16,185,129,0.08)' },
  { color: '#9333EA', bg: 'rgba(147,51,234,0.08)' },
  { color: '#D97706', bg: 'rgba(217,119,6,0.08)' },
]
function divisionTone(division: string | null | undefined) {
  const i = getTenantDivisions().findIndex(d => d.toLowerCase() === (division || '').toLowerCase())
  return TONES[(i < 0 ? 0 : i) % TONES.length]
}

export function ProductsClient({ products, userRole, userDivision }: ProductsClientProps) {
  const [search, setSearch] = useState('')
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL')
  const [showAll, setShowAll] = useState(false)

  const isGlobalExec = ['ceo', 'admin'].includes(userRole || '')

  // Available product divisions in the current product list (e.g. 'Beta', 'Alpha')
  const availableProductDivisions = useMemo(() => {
    const set = new Set<string>()
    products.forEach(p => {
      if (p.division) set.add(p.division)
    })
    return Array.from(set).sort()
  }, [products])

  const showDivisionFilter = isGlobalExec || availableProductDivisions.length > 1

  const filtered = products.filter(p => {
    // 1. Division filter (only applies if selectedDivision is not 'ALL')
    if (selectedDivision !== 'ALL') {
      if (p.division?.toLowerCase() !== selectedDivision.toLowerCase()) {
        return false
      }
    }
    // 2. Search filter
    const q = search.trim().toLowerCase()
    return !q || [p.name, p.category, p.form].some(v => (v || '').toLowerCase().includes(q))
  })
  const pager = usePagination(filtered, showAll ? Math.max(filtered.length, 1) : DEFAULT_PAGE_SIZE, [search, selectedDivision, showAll])

  const showDivision = showDivisionFilter || isGlobalExec

  return (
    <div>
      <header style={{ marginBottom: '0.75rem' }}>
        <h1 style={PAGE_TITLE_STYLE}>Medicine Portfolio</h1>
        <p style={PAGE_SUBTITLE_STYLE}>
          <span style={{ fontWeight: 700, color: '#0D1117' }}>{filtered.length}</span> {filtered.length === 1 ? 'medicine' : 'medicines'}
        </p>
      </header>

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
          <Search size={15} style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF' }} />
          <input
            type="search"
            aria-label="Search medicines"
            placeholder="Name, category or form…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ ...FIELD_STYLE, paddingLeft: '2.2rem' }}
          />
        </div>
        {showDivisionFilter && availableProductDivisions.length > 1 && (
          <div style={{ width: 170 }}>
            <CustomSelect
              value={selectedDivision}
              onChange={(val) => setSelectedDivision(val)}
              options={[{ value: 'ALL', label: 'All divisions' }, ...availableProductDivisions.map(d => ({ value: d, label: d }))]}
            />
          </div>
        )}
        <PageSizeToggle all={showAll} onChange={setShowAll} />
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2.5rem 1rem', background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', color: '#94A3B8', fontSize: '0.8125rem', fontWeight: 700 }}>No medicines match.</div>
      ) : (
        <>
          {/* Desktop: table */}
          <div className="products-table" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>Medicine</th>
                  <th style={TH}>MRP</th>
                  {showDivision && <th style={TH}>Division</th>}
                  <th style={TH}>Category</th>
                  <th style={TH}>Form</th>
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.map(product => (
                  <tr key={product.id}>
                    <td style={{ ...TD, fontWeight: 800, color: '#0F172A' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</span>
                        {!!product.is_high_selling && <Star size={12} fill="#F59E0B" color="#F59E0B" aria-label="Core medicine" style={{ flexShrink: 0 }} />}
                      </span>
                    </td>
                    <td style={{ ...TD, fontWeight: 800, color: '#0F172A' }}>{product.mrp != null ? `₹${Number(product.mrp).toFixed(2)}` : '—'}</td>
                    {showDivision && <td style={{ ...TD, color: divisionTone(product.division).color, fontWeight: 800 }}>{product.division || '—'}</td>}
                    <td style={TD}>{product.category || '—'}</td>
                    <td style={TD}>{product.form || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: one card per medicine */}
          <div className="products-cards">
            {pager.pageItems.map(product => (
              <div key={product.id} style={{ background: '#fff', border: product.is_high_selling ? '1.5px solid rgba(245,158,11,0.35)' : '1px solid #E2E8F0', borderRadius: '0.75rem', padding: '0.75rem 0.875rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{product.name}</span>
                    {!!product.is_high_selling && <Star size={14} fill="#F59E0B" color="#F59E0B" aria-label="Core medicine" style={{ flexShrink: 0 }} />}
                  </span>
                  {showDivision && product.division && (
                    <span style={{ flexShrink: 0, fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: divisionTone(product.division).color, background: divisionTone(product.division).bg, padding: '0.15rem 0.45rem', borderRadius: 6 }}>{product.division}</span>
                  )}
                </div>
                <div style={{ marginTop: '0.2rem', fontSize: '1.0625rem', fontWeight: 800, color: '#047857' }}>
                  {product.mrp != null ? `MRP ₹${Number(product.mrp).toFixed(2)}` : 'MRP —'}
                </div>
                <div style={{ marginTop: '0.1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8125rem', fontWeight: 600, color: '#64748B' }}>
                  {[product.category, product.form].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
            ))}
          </div>
          <style>{`
            .products-table { display: none; }
            .products-cards { display: flex; flex-direction: column; gap: 0.5rem; }
            @media (min-width: 768px) {
              .products-table { display: block; }
              .products-cards { display: none; }
            }
          `}</style>
        </>
      )}
      <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="Medicines" />
      <p style={{ fontSize: '0.6875rem', color: '#64748B', margin: '0.25rem 0 0' }}><Star size={11} fill="#F59E0B" color="#F59E0B" style={{ verticalAlign: '-1px' }} /> Core medicine</p>
    </div>
  )
}
