'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'

import { Doctor, UserRole, Product, RepOption } from '@/types/database'
import { getTodayIST } from '@/lib/utils'
import { Plus } from 'lucide-react'
import { LogVisitModal } from '@/components/visits/LogVisitModal'
import { DoctorDetailsModal } from './DoctorDetailsModal'
import { NewDoctorModal } from './NewDoctorModal'
import { MonthlyBirthdaysModal } from './MonthlyBirthdaysModal'
import { DoctorFiltersBar, DoctorStatusFilter, DoctorSortOption } from './DoctorFiltersBar'
import { CompactDoctorRow } from './CompactDoctorRow'
import { getOverdueInfo, type OverdueInfo } from '@/lib/doctorReasonChips'
import { Pagination } from '@/components/ui/Pagination'
import { useOnChange } from '@/lib/hooks'
import { PAGE_TITLE_STYLE, PAGE_INLINE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'

interface RecentVisit {
  doctor_id: string
  visit_date: string
  reaction: string | null
  follow_up_date: string | null
  promises: string | null
  next_action: string | null
}

interface DoctorListClientProps {
  doctors: Doctor[]
  recentVisits: RecentVisit[]
  products: Product[]
  currentUserId: string
  role: UserRole
  repList?: RepOption[]
  committedDoctorIds?: string[]
  division?: string
  doctorSalesMap?: Record<string, { currentMonthSales: number; pastSales: number; totalSales: number }>
  totalCount?: number
  serverPaginated?: boolean
  currentPageNum?: number
  pageSizeNum?: number
  birthdayDoctors?: Doctor[]
  serverOverdueCount?: number
  /** Last visit (any visitor, all time) per doctor on screen — the basis of the overdue rule */
  lastVisitByDoctor?: Record<string, string>
  /** This month's visit cadence per doctor id (rep ≥2, AM ≥1, DM ≥1) */
  doctorCadence?: Record<string, { text: string; met: boolean }>
  /** Overdue per doctor on this page, computed by the database (same rule as the count) */
  overdueByDoctor?: Record<string, OverdueInfo>
  /** Current sort (from the URL) */
  sortBy?: DoctorSortOption
}

export function DoctorListClient({
  doctors,
  recentVisits,
  products,
  currentUserId,
  role,
  repList = [],
  committedDoctorIds = [],
  division,
  doctorSalesMap = {},
  totalCount,
  currentPageNum = 1,
  pageSizeNum = 20,
  birthdayDoctors = [],
  serverOverdueCount,
  lastVisitByDoctor = {},
  doctorCadence = {},
  overdueByDoctor = {},
  sortBy = 'needs_attention'
}: DoctorListClientProps) {
  // The server returns exactly this page: filtering, search, sort and paging are done in SQL
  const router = useRouter()
  const searchParams = useSearchParams()

  const qParam = searchParams.get('q') || ''
  const repParam = searchParams.get('repId') || 'ALL'
  const filterParam = (searchParams.get('filter') as DoctorStatusFilter) || 'ALL'
  const pageParam = Math.max(1, parseInt(searchParams.get('page') || String(currentPageNum), 10))

  const [localDoctors, setLocalDoctors] = useState<Doctor[]>(doctors)
  const [query, setQuery] = useState(qParam)
  const [statusFilter, setStatusFilter] = useState<DoctorStatusFilter>(filterParam)
  const [showFilters, setShowFilters] = useState(false)
  const [selectedRepId, setSelectedRepId] = useState<string>(repParam)
  const [selectedDoctorForDetails, setSelectedDoctorForDetails] = useState<Doctor | null>(null)
  const [detailsTab, setDetailsTab] = useState<'overview' | 'prep'>('overview')
  const [activeDoctorForLog, setActiveDoctorForLog] = useState<Doctor | null>(null)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isBirthdayModalOpen, setIsBirthdayModalOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(pageParam)
  const [localCommittedIds, setLocalCommittedIds] = useState<string[]>(committedDoctorIds)

  const lastPushedQ = useRef(qParam)

  useOnChange([doctors], () => {
    setLocalDoctors(doctors)
  })

  useOnChange([committedDoctorIds], () => {
    setLocalCommittedIds(committedDoctorIds)
  })

  useOnChange([qParam], () => {
    // Only synchronize if qParam was changed externally (e.g. Reset Filters or browser navigation),
    // NEVER when it's an echo of the debounced search the user is actively typing.
    if (qParam !== lastPushedQ.current) {
      lastPushedQ.current = qParam
      setQuery(qParam)
    }
  })

  useOnChange([repParam], () => {
    setSelectedRepId(repParam)
  })

  useOnChange([pageParam], () => {
    setCurrentPage(pageParam)
  })

  useOnChange([searchParams, localDoctors], () => {
    const f = searchParams.get('filter')
    if (f === 'committed' || f === 'focus' || f === 'overdue' || f === 'planned_today') {
      setStatusFilter(f as DoctorStatusFilter)
    } else {
      setStatusFilter('ALL')
    }

    const id = searchParams.get('id')
    if (id) {
      const doc = localDoctors.find(d => d.id === id)
      if (doc) {
        setSelectedDoctorForDetails(doc)
      }
    }
  })

  // Debounced search (pushes ?q=...&page=1)
  useEffect(() => {
    const timer = setTimeout(() => {
      const activeQ = searchParams.get('q') || ''
      if (query.trim() !== activeQ) {
        lastPushedQ.current = query.trim()
        const params = new URLSearchParams(window.location.search)
        if (query.trim()) {
          params.set('q', query.trim())
        } else {
          params.delete('q')
        }
        params.set('page', '1')
        router.push(`${window.location.pathname}?${params.toString()}`)
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [query, searchParams, router])

  const divisionParam = searchParams.get('division') || 'ALL'
  useOnChange([divisionParam], () => {
    setCurrentPage(1)
  })

  const handleDoctorUpdated = (updatedDoc?: Doctor) => {
    if (updatedDoc) {
      if (updatedDoc.status === 'inactive') {
        setLocalDoctors(prev => prev.filter(d => d.id !== updatedDoc.id))
        setSelectedDoctorForDetails(null)
      } else {
        setLocalDoctors(prev => prev.map(d => d.id === updatedDoc.id ? { ...d, ...updatedDoc } : d))
        setSelectedDoctorForDetails(prev => prev && prev.id === updatedDoc.id ? { ...prev, ...updatedDoc } : prev)
      }
      if (updatedDoc.classification === 'non_prescriber') {
        setLocalCommittedIds(prev => prev.filter(id => id !== updatedDoc.id))
      }
    }
    router.refresh()
  }

  const isManager = role !== 'rep'
  const isExecutive = ['ceo', 'admin'].includes(role)
  // CEO, admin and division managers can onboard doctors (a division manager only into their own division and team)
  const canOnboard = isExecutive || role === 'division_manager'

  const latestVisitMap = recentVisits.reduce<Record<string, RecentVisit>>((acc, v) => {
    if (!acc[v.doctor_id]) acc[v.doctor_id] = v
    return acc
  }, {})

  const todayStr = getTodayIST()
  const todayParts = todayStr.split('-')
  const currentMonthInt = parseInt(todayParts[1], 10)
  const currentDayInt = parseInt(todayParts[2], 10)
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date())

  // Monthly birthdays computation across the entire database scope
  const birthdayPool = birthdayDoctors

  const monthlyBirthdays = useMemo(() => {
    return birthdayPool
      .filter(d => {
        if (!d.dob) return false
        const parts = d.dob.split('-')
        return parts.length >= 3 && parseInt(parts[1], 10) === currentMonthInt
      })
      .map(d => {
        const parts = d.dob!.split('-')
        const day = parseInt(parts[2], 10)
        const isToday = day === currentDayInt
        return { doctor: d, day, isToday }
      })
      .sort((a, b) => {
        // TODAY'S BIRTHDAYS STRICTLY AT THE TOP!
        if (a.isToday && !b.isToday) return -1
        if (!a.isToday && b.isToday) return 1
        return a.day - b.day
      })
  }, [birthdayPool, currentMonthInt, currentDayInt])

  const todayBirthdayCount = useMemo(() => {
    return monthlyBirthdays.filter(b => b.isToday).length
  }, [monthlyBirthdays])

  // ONE overdue rule (getOverdueInfo): last visit by anyone > 15 days ago, or never
  // visited and added > 15 days ago. Same rule as the server count and the card badge.
  const lastVisitOf = (doc: Doctor): string | null =>
    lastVisitByDoctor[doc.id] ?? latestVisitMap[doc.id]?.visit_date ?? null
  const overdueOf = (doc: Doctor) => overdueByDoctor[doc.id] ?? getOverdueInfo(lastVisitOf(doc), doc.created_at, todayStr)

  // The page from the server, already filtered and sorted (same rule for list, count and badge)
  const filtered = localDoctors

  const selectedDivision = searchParams.get('division') || 'ALL'
  const ITEMS_PER_PAGE = pageSizeNum
  const effectiveTotal = totalCount ?? doctors.length
  const totalPages = Math.ceil(effectiveTotal / ITEMS_PER_PAGE) || 1
  const paginatedDoctors = filtered

  const pushParams = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === 'ALL' || v === '') params.delete(k); else params.set(k, v) }
    params.set('page', '1')
    router.push(`${window.location.pathname}?${params.toString()}`)
  }

  const handlePageChange = (newPage: number) => {
    const targetPage = Math.max(1, Math.min(newPage, totalPages))
    const params = new URLSearchParams(window.location.search)
    params.set('page', String(targetPage))
    router.push(`${window.location.pathname}?${params.toString()}`)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem', width: '100%' }}>
      {/* ── Left-Aligned Header: "Doctors" ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        marginBottom: '0.25rem',
        flexWrap: 'wrap',
        gap: '0.5rem'
      }}>
        <div style={{ textAlign: 'left', display: 'flex', alignItems: 'baseline', gap: '0.45rem', minWidth: 0 }}>
          <h1 style={{ ...PAGE_TITLE_STYLE, flexShrink: 0 }}>
            Doctors
          </h1>
          <span style={PAGE_INLINE_SUBTITLE_STYLE}>
            · {effectiveTotal} doctors
          </span>
        </div>

        {/* Onboard Doctor Button */}
        {canOnboard && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.65rem',
              background: '#3B6FFF',
              color: '#fff',
              border: 'none',
              fontWeight: 700,
              fontSize: '0.75rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              boxShadow: '0 2px 6px rgba(59, 111, 255, 0.2)'
            }}
            title="Onboard Doctor"
          >
            <Plus size={14} />
            <span>Onboard Doctor</span>
          </button>
        )}
      </div>

      {/* ── Compact Single-Line Birthday Banner ── */}
      {monthlyBirthdays.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #FFFDF7 0%, #FFFBEB 100%)',
          border: '1px solid #FDE68A',
          borderRadius: '0.75rem',
          padding: '0.45rem 0.75rem',
          boxShadow: '0 1px 3px rgba(251, 191, 36, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', color: '#92400E', minWidth: 0 }}>
            <span>🎂</span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {todayBirthdayCount > 0 ? (
                <>
                  <strong style={{ color: '#B45309' }}>{todayBirthdayCount} Birthday{todayBirthdayCount > 1 ? 's' : ''} Today</strong>
                  <span style={{ color: '#D97706', margin: '0 0.35rem' }}>•</span>
                  <span>{monthlyBirthdays.length} this month ({monthName})</span>
                </>
              ) : (
                <>
                  <strong style={{ color: '#B45309' }}>{monthName} Birthdays:</strong> {monthlyBirthdays.length} Doctor{monthlyBirthdays.length > 1 ? 's' : ''}
                </>
              )}
            </span>
          </div>
          <button
            onClick={() => setIsBirthdayModalOpen(true)}
            style={{
              padding: '0.25rem 0.65rem',
              borderRadius: '999px',
              background: '#F59E0B',
              color: '#FFFFFF',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.6875rem',
              cursor: 'pointer',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem'
            }}
          >
            View List
          </button>
        </div>
      )}

      {/* ── Filter & Search Bar ── */}
      <DoctorFiltersBar
        query={query}
        setQuery={(q) => {
          setQuery(q)
          setCurrentPage(1)
        }}
        statusFilter={statusFilter}
        setStatusFilter={(s) => {
          setStatusFilter(s)
          pushParams({ filter: s === 'committed' || s === 'focus' || s === 'overdue' || s === 'planned_today' ? s : null })
        }}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        selectedDivision={selectedDivision}
        onDivisionChange={(div) => {
          const params = new URLSearchParams(window.location.search)
          if (div === 'ALL') {
            params.delete('division')
          } else {
            params.set('division', div)
          }
          params.set('page', '1')
          router.push(`${window.location.pathname}?${params.toString()}`)
          setCurrentPage(1)
        }}
        selectedRepId={selectedRepId}
        onRepChange={(repId) => {
          setSelectedRepId(repId)
          pushParams({ repId })
        }}
        isManager={isManager}
        role={role}
        repList={repList}
        totalDoctorsCount={effectiveTotal}
        overdueCount={serverOverdueCount ?? 0}
        sortBy={sortBy}
        onSortChange={(next) => pushParams({ sort: next === 'needs_attention' ? null : next })}
        onClearAll={() => {
          lastPushedQ.current = ''
          setQuery('')
          setStatusFilter('ALL')
          setSelectedRepId('ALL')
          router.push(window.location.pathname)
        }}
      />

      {/* ── Doctor Cards (Strictly 3 Lines, Perfectly Uniform) ── */}
      {filtered.length === 0 ? (
        <div style={{
          padding: '3rem 1.5rem',
          textAlign: 'center',
          background: '#fff',
          borderRadius: '1rem',
          border: '1px dashed #E2E8F0',
          margin: '0.5rem 0'
        }}>
          <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0D1117', marginBottom: '0.35rem' }}>
            No Doctors found
          </div>
          <p style={{ color: '#64748B', fontSize: '0.875rem', margin: 0 }}>
            {statusFilter === 'planned_today' ? 'No doctors planned for today.' : statusFilter === 'overdue' ? 'No doctors overdue (> 15 days).' : 'Try adjusting your search or filters.'}
          </p>
          <button
            onClick={() => {
              lastPushedQ.current = ''
              setQuery('')
              setStatusFilter('ALL')
              setSelectedRepId('ALL')
              router.push(window.location.pathname)
            }}
            style={{
              marginTop: '1rem',
              padding: '0.5rem 1.25rem',
              borderRadius: '0.65rem',
              background: '#EEF4FF',
              border: '1px solid #BFDBFE',
              fontWeight: 700,
              fontSize: '0.8125rem',
              color: '#3B6FFF',
              cursor: 'pointer'
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          {/* Responsive Layout: Single column on mobile, 2-column grid on desktop */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-5 w-full my-2">
            {paginatedDoctors.map(doc => {
              const lastVisit = latestVisitMap[doc.id]
              const isNonPrescriber = (doc.classification || '').toLowerCase() === 'non_prescriber'
              const hasConvertedDate = Boolean(doc.converted_date && doc.converted_date.trim() !== '')
              const isCommitted = !isNonPrescriber && Boolean(hasConvertedDate || localCommittedIds.includes(doc.id) || doc.prescribing_status === 'committed')

              return (
                <CompactDoctorRow
                  key={doc.id}
                  doctor={doc}
                  isCommitted={isCommitted}
                  overdue={overdueOf(doc)}
                  lastVisitDate={lastVisitOf(doc) ?? lastVisit?.visit_date}
                  visitProgress={doctorCadence[doc.id]?.text}
                  visitProgressMet={doctorCadence[doc.id]?.met}
                  onCardClick={() => { setDetailsTab('overview'); setSelectedDoctorForDetails(doc) }}
                  onPrepClick={() => { setDetailsTab('prep'); setSelectedDoctorForDetails(doc) }}
                  onLogVisitClick={() => setActiveDoctorForLog(doc)}
                />
              )
            })}
          </div>

          {/* ── Bounded Pagination Controls ── */}
          {effectiveTotal > 0 && (
            <Pagination
              className="pager--card"
              page={currentPage}
              pageSize={ITEMS_PER_PAGE}
              total={effectiveTotal}
              onPageChange={handlePageChange}
              label="Doctors"
            />
          )}

          {/* ── Doctor Legend Indicator & Classification Abbreviation Key ── */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem 1.25rem',
            padding: '0.5rem 0',
            fontSize: '0.75rem',
            color: '#64748B',
            fontWeight: 600
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#EA580C', display: 'inline-block' }} />
              <span style={{ color: '#EA580C', fontWeight: 700 }}>Orange: Committed</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: '16px', height: '16px', borderRadius: '3px', background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1D4ED8', fontSize: '0.625rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>F</span>
              <span>Focus</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: '16px', height: '16px', borderRadius: '3px', background: '#F5F3FF', border: '1px solid #DDD6FE', color: '#7C3AED', fontSize: '0.625rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>C</span>
              <span>Core</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: '16px', height: '16px', borderRadius: '3px', background: '#F8FAFC', border: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.625rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>N</span>
              <span>Non-prescriber</span>
            </div>
          </div>
        </>
      )}

      {/* Log Visit Modal */}
      {activeDoctorForLog && (
        <LogVisitModal
          doctor={activeDoctorForLog}
          products={products}
          repId={currentUserId}
          userRole={role}
          onClose={() => setActiveDoctorForLog(null)}
          onSuccess={() => {
            setActiveDoctorForLog(null)
            router.refresh()
          }}
        />
      )}

      {/* Onboarding Modal */}
      {isAddModalOpen && (
        <NewDoctorModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          repId={currentUserId}
          userRole={role}
          repList={repList}
          division={division}
          onSuccess={() => {
            setIsAddModalOpen(false)
            router.refresh()
          }}
        />
      )}

      {/* Doctor Details Modal */}
      {selectedDoctorForDetails && (
        <DoctorDetailsModal
          initialDoctor={selectedDoctorForDetails}
          initialTab={detailsTab}
          initialSalesSummary={doctorSalesMap[selectedDoctorForDetails.id]}
          onClose={() => setSelectedDoctorForDetails(null)}
          currentUserId={currentUserId}
          userRole={role}
          products={products}
          repList={repList}
          onUpdate={handleDoctorUpdated}
          committedDoctorIds={localCommittedIds}
        />
      )}

      {/* Monthly Birthdays Modal */}
      <MonthlyBirthdaysModal
        isOpen={isBirthdayModalOpen}
        onClose={() => setIsBirthdayModalOpen(false)}
        birthdays={monthlyBirthdays}
        monthName={monthName}
        committedDoctorIds={committedDoctorIds}
        onSelectDoctor={(docName) => {
          lastPushedQ.current = docName
          setQuery(docName)
          setCurrentPage(1)
        }}
      />

      <style>{`
        .doctors-grid-container {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          width: 100%;
        }
        @media (min-width: 768px) {
          .doctors-grid-container {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
            gap: 1rem;
          }
        }
      `}</style>
    </div>
  )
}
