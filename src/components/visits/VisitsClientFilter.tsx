'use client'
import { useState } from 'react'
import { useSearchParams, useRouter, usePathname } from 'next/navigation'
import { ClipboardList, Edit3, ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { employeeLabel, formatDate } from '@/lib/utils'
import { LogVisitModal } from './LogVisitModal'
import { LogVisitBottomSheet } from './LogVisitBottomSheet'
import { Product, Doctor, Employee } from '@/types/database'
import { DoctorDetailsModal } from '../doctors/DoctorDetailsModal'
import { CustomSelect } from '../ui/CustomSelect'
import { getTenantDivisions } from '@/lib/config/tenant'
import { DoctorName } from '@/components/doctors/DoctorName'
import { isCommittedDoctor } from '@/lib/doctorCommitment'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'

export interface VisitEntry {
  id: string
  doctor_id: string
  visit_date: string
  reaction: string | null
  promises: string | null
  next_action: string | null
  rep_id: string
  committed: boolean
  committed_at: string | null
  logged_by_role: string
  products_pushed?: string[] | null
  follow_up_date?: string | null
  personal_notes?: string | null
  doctors: Doctor | null
  employees?: {
    name: string
    headquarters?: string | null
    /** The person's own role: shown as R / M / D on the card */
    role?: string | null
  } | null
}

/** Active employee used for the hierarchy filter */
export interface EmployeeOption {
  id: string
  name: string
  role: string
  manager_id: string | null
  division: string
}

interface RepItem {
  id: string
  name: string
}

interface VisitsClientFilterProps {
  visits: VisitEntry[]
  everyone: EmployeeOption[]
  repList: RepItem[]
  isRep: boolean
  products: Product[]
  userProfile: Employee
  totalPages: number
  currentPage: number
  totalEntries: number
  showAll: boolean
  startDate: string
  endDate: string
}

/** One small letter for who made the visit: R rep, M area manager, D division manager (from the person's own role). */
const ROLE_LETTER: Record<string, { letter: string; bg: string; fg: string }> = {
  rep: { letter: 'R', bg: '#DBEAFE', fg: '#1D4ED8' },
  area_manager: { letter: 'M', bg: '#DCFCE7', fg: '#15803D' },
  division_manager: { letter: 'D', bg: '#EDE9FE', fg: '#6D28D9' },
}
function RoleLetter({ role }: { role?: string | null }) {
  const r = ROLE_LETTER[role || 'rep']
  if (!r) return null
  return (
    <span title={role === 'area_manager' ? 'Area manager' : role === 'division_manager' ? 'Division manager' : 'Rep'}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 15, height: 15, borderRadius: 4, background: r.bg, color: r.fg, fontSize: '0.625rem', fontWeight: 900, marginRight: 5, verticalAlign: 'middle' }}>
      {r.letter}
    </span>
  )
}

export function VisitsClientFilter({
  visits,
  repList,
  isRep,
  products,
  userProfile,
  totalPages,
  currentPage,
  startDate,
  endDate
}: VisitsClientFilterProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [editingVisit, setEditingVisit] = useState<VisitEntry | null>(null)
  const [selectedDoctorForDetails, setSelectedDoctorForDetails] = useState<Doctor | null>(null)
  const [expandedVisitIds, setExpandedVisitIds] = useState<Set<string>>(new Set())
  const [isQuickLogOpen, setIsQuickLogOpen] = useState(false)

  const toggleExpand = (id: string) => {
    setExpandedVisitIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const [startDateVal, setStartDateVal] = useState(startDate || '')
  const [endDateVal, setEndDateVal] = useState(endDate || '')

  const selectedRepId = searchParams.get('repId') || 'ALL'
  const selectedDivision = searchParams.get('division') || 'ALL'
  const isGlobalExec = ['ceo', 'admin'].includes(userProfile.role)

  const updateParams = (newParams: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString())
    Object.entries(newParams).forEach(([key, val]) => {
      if (val === null || val === 'ALL' || val === '') {
        params.delete(key)
      } else {
        params.set(key, val)
      }
    })
    // Reset page to 1 on filter change unless page is explicitly set
    if (!newParams.hasOwnProperty('page')) {
      params.set('page', '1')
    }
    router.push(`${pathname}?${params.toString()}`)
  }

  const handleDateRangeChange = (start: string, end: string) => {
    setStartDateVal(start)
    setEndDateVal(end)
    updateParams({ startDate: start, endDate: end })
  }

  const getThisWeekRange = () => {
    const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
    const day = today.getDay()
    const diffToMon = (day === 0 ? -6 : 1) - day
    const mon = new Date(today)
    mon.setDate(today.getDate() + diffToMon)
    const sun = new Date(mon)
    sun.setDate(mon.getDate() + 6)
    const fmt = (d: Date) => {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const date = String(d.getDate()).padStart(2, '0')
      return `${year}-${month}-${date}`
    }
    return { start: fmt(mon), end: fmt(sun) }
  }

  const getThisMonthRange = () => {
    const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
    const first = new Date(today.getFullYear(), today.getMonth(), 1)
    const last = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    const fmt = (d: Date) => {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const date = String(d.getDate()).padStart(2, '0')
      return `${year}-${month}-${date}`
    }
    return { start: fmt(first), end: fmt(last) }
  }

  const thisWeekRange = getThisWeekRange()
  const thisMonthRange = getThisMonthRange()

  const isPresetWeek = startDateVal === thisWeekRange.start && endDateVal === thisWeekRange.end
  const isPresetMonth = startDateVal === thisMonthRange.start && endDateVal === thisMonthRange.end
  const [showCustomDates, setShowCustomDates] = useState(!isPresetWeek && !isPresetMonth)

  const isManager = !isRep && repList.length > 0
  // Area and division managers open on their own visits; "My team" shows the team
  const isTeamManager = userProfile.role === 'area_manager' || userProfile.role === 'division_manager'
  const viewingTeam = searchParams.get('scope') === 'team' || (selectedRepId !== 'ALL' && selectedRepId !== userProfile.id)
  const filtered = visits // Server does the filtering

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>

      {/* Compact Filters Control Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', width: '100%' }}>
        {/* Row 1: Manager / Division Selectors side-by-side in a single row */}
        {isTeamManager && (
          <div role="tablist" aria-label="My visits or my team" style={{ display: 'flex', gap: '0.4rem' }}>
            {([['My visits', false], ['My team', true]] as const).map(([text, team]) => {
              const on = viewingTeam === team
              return (
                <button key={text} type="button" role="tab" aria-selected={on}
                  onClick={() => updateParams(team ? { scope: 'team', repId: null } : { scope: null, repId: null })}
                  style={{ height: '34px', padding: '0 0.95rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: `1px solid ${on ? '#0F172A' : '#E2E8F0'}`, background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#475569' }}>
                  {text}
                </button>
              )
            })}
          </div>
        )}
        {(isGlobalExec || (isManager && (!isTeamManager || viewingTeam))) && (
          <div style={{ display: 'flex', gap: '0.4rem', width: '100%', flexWrap: 'wrap' }}>
            {isGlobalExec && (
              <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                <CustomSelect
                  value={selectedDivision}
                  onChange={(val) => updateParams({ division: val, repId: 'ALL' })}
                  options={[
                    { value: 'ALL', label: 'All Divisions' },
                    ...getTenantDivisions().map(d => ({ value: d, label: `${d} Division` }))
                  ]}
                  searchPlaceholder="Search divisions..."
                />
              </div>
            )}
            {isManager && (
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <CustomSelect
                  value={selectedRepId}
                  onChange={(val) => updateParams({ repId: val })}
                  options={[
                    { value: 'ALL', label: 'All Reps' },
                    ...repList.map(rep => ({ value: rep.id, label: rep.name }))
                  ]}
                  searchPlaceholder="Search reps..."
                />
              </div>
            )}
          </div>
        )}

        {/* Row 2: Date Preset Pills + Custom Date Inputs (only when Custom is open) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', width: '100%', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              setShowCustomDates(false)
              handleDateRangeChange(thisWeekRange.start, thisWeekRange.end)
            }}
            style={{
              height: '34px',
              padding: '0 0.85rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              border: isPresetWeek ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
              background: isPresetWeek ? '#3B6FFF' : '#FFFFFF',
              color: isPresetWeek ? '#FFFFFF' : '#475569',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            aria-pressed={isPresetWeek}
          >
            This week
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCustomDates(false)
              handleDateRangeChange(thisMonthRange.start, thisMonthRange.end)
            }}
            style={{
              height: '34px',
              padding: '0 0.85rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              border: isPresetMonth ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
              background: isPresetMonth ? '#3B6FFF' : '#FFFFFF',
              color: isPresetMonth ? '#FFFFFF' : '#475569',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            aria-pressed={isPresetMonth}
          >
            This month
          </button>
          <button
            type="button"
            onClick={() => setShowCustomDates(!showCustomDates)}
            style={{
              height: '34px',
              padding: '0 0.85rem',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              border: showCustomDates ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
              background: showCustomDates ? '#EEF4FF' : '#FFFFFF',
              color: showCustomDates ? '#2563EB' : '#475569',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              transition: 'all 0.15s ease'
            }}
            aria-expanded={showCustomDates}
          >
            <span>Custom</span>
            <ChevronDown size={14} style={{ transform: showCustomDates ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          </button>
        </div>

        {/* Custom Start & End Inputs — Sleek inline row */}
        {showCustomDates && (
          <div style={{ display: 'flex', gap: '0.4rem', width: '100%', alignItems: 'center' }}>
            <div style={{
              flex: 1,
              background: '#fff',
              border: '1px solid #E2E8F0',
              borderRadius: '0.625rem',
              padding: '0.25rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase' }}>Start:</span>
              <input
                type="date"
                value={startDateVal}
                onChange={e => handleDateRangeChange(e.target.value, endDateVal)}
                style={{ flex: 1, height: '28px', border: 'none', background: 'transparent', fontSize: '0.75rem', fontWeight: 600, color: '#0F172A', outline: 'none' }}
              />
            </div>
            <div style={{
              flex: 1,
              background: '#fff',
              border: '1px solid #E2E8F0',
              borderRadius: '0.625rem',
              padding: '0.25rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase' }}>End:</span>
              <input
                type="date"
                value={endDateVal}
                onChange={e => handleDateRangeChange(startDateVal, e.target.value)}
                style={{ flex: 1, height: '28px', border: 'none', background: 'transparent', fontSize: '0.75rem', fontWeight: 600, color: '#0F172A', outline: 'none' }}
              />
            </div>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div style={{
          padding: '5rem 2rem', textAlign: 'center',
          background: '#fff', borderRadius: '1.5rem',
          border: '1px solid rgba(0,0,0,0.06)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
        }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '18px',
            background: 'linear-gradient(135deg, #F1F5F9, #E2E8F0)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <ClipboardList size={32} color="#94A3B8" />
          </div>
          <div>
            <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0D1117', marginBottom: '0.375rem' }}>No Interactions Yet</div>
            <div style={{ fontSize: '0.875rem', color: '#9CA3AF', maxWidth: '300px', margin: '0 auto', lineHeight: 1.5 }}>
              {selectedRepId !== 'ALL' ? 'No visits from this rep yet.' : 'Log your first visit to begin building your doctor network.'}
            </div>
            <button
              type="button"
              onClick={() => setIsQuickLogOpen(true)}
              style={{
                marginTop: '1rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.625rem 1.25rem',
                borderRadius: '0.625rem',
                background: '#0F172A',
                color: '#FFFFFF',
                fontSize: '0.875rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                minHeight: '44px'
              }}
            >
              <Plus size={16} />
              Log a visit
            </button>
          </div>
        </div>
      ) : (
        /* V-01: Single-line row per visit (doctor, date, product chips, small committed badge), tap expands note (8+ per screen) */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {filtered.map((v) => {
            const isExpanded = expandedVisitIds.has(v.id)
            const isCommitted = Boolean(v.committed || v.doctors?.converted_date)
            let productsPushedArray: string[] = []
            if (v.products_pushed) {
              if (typeof v.products_pushed === 'string') {
                try {
                  productsPushedArray = JSON.parse(v.products_pushed)
                } catch {
                  productsPushedArray = []
                }
              } else if (Array.isArray(v.products_pushed)) {
                productsPushedArray = v.products_pushed
              }
            }

            const firstProdId = productsPushedArray[0]
            const firstProduct = firstProdId ? products.find(p => p.id === firstProdId) : null
            const remainingCount = productsPushedArray.length > 1 ? productsPushedArray.length - 1 : 0
            const notesText = v.personal_notes || v.next_action || v.promises || ''

            return (
              <div
                key={v.id}
                style={{
                  background: '#FFFFFF',
                  borderRadius: '0.75rem',
                  border: `1px solid ${isCommitted ? '#FDBA74' : '#E2E8F0'}`,
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                  overflow: 'hidden',
                  transition: 'all 0.15s ease'
                }}
              >
                {/* 4-Line Visit Card Container */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleExpand(v.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      toggleExpand(v.id)
                    }
                  }}
                  aria-expanded={isExpanded}
                  aria-label={`Visit with ${v.doctors?.name ? formatDoctorName(v.doctors.name) : 'Doctor'}, ${formatDate(v.visit_date)}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                    padding: '0.65rem 0.85rem',
                    cursor: 'pointer',
                    background: isExpanded ? '#F8FAFC' : '#FFFFFF'
                  }}
                >
                  {/* LINE 1: Doctor Name (Orange if committed, NO committed word badge) + Date & Chevron */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.875rem', minWidth: 0 }}>
                      <DoctorName name={v.doctors?.name || 'Unknown Doctor'} classification={v.doctors?.classification} committed={isCommitted || isCommittedDoctor({ classification: v.doctors?.classification, converted_date: v.doctors?.converted_date, prescribing_status: v.doctors?.prescribing_status })} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {formatDate(v.visit_date)} · {formatVisitTime(v.visit_date)}
                      </span>
                      <div style={{ color: '#94A3B8', display: 'flex', alignItems: 'center' }}>
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </div>
                    </div>
                  </div>

                  {/* LINE 2: Specialty · Area */}
                  <div style={{
                    fontSize: '0.75rem',
                    color: '#64748B',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {[normalizeSpecialty(v.doctors?.specialty), v.doctors?.area || v.doctors?.city].filter(Boolean).join(' · ')}
                  </div>

                  {/* LINE 3: R / M / D + name · headquarters (Left) + 1st Product Pill (Right) */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{
                      fontSize: '0.72rem',
                      color: '#475569',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      minWidth: 0
                    }}>
                      <RoleLetter role={v.employees?.role} />
                      <span style={{ color: '#64748B', fontWeight: 600 }}>{employeeLabel(v.employees) || 'Rep'}</span>
                    </div>

                    {/* Show only first 1 product on collapsed row, +count if more */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                      {firstProduct && (
                        <span style={{
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          padding: '0.12rem 0.4rem',
                          borderRadius: '0.35rem',
                          background: '#F1F5F9',
                          color: '#334155',
                          border: '1px solid #E2E8F0',
                          maxWidth: '90px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {firstProduct.name}
                        </span>
                      )}
                      {remainingCount > 0 && !isExpanded && (
                        <span style={{ fontSize: '0.625rem', color: '#0F172A', fontWeight: 800 }}>
                          +{remainingCount} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* LINE 4: Discussion Notes Excerpt (Blue Color) */}
                  <div style={{
                    fontSize: '0.75rem',
                    color: '#2563EB',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    lineHeight: 1.3
                  }}>
                    <span style={{ fontWeight: 700, color: '#1D4ED8' }}>Notes: </span>
                    <span>{notesText || 'No discussion notes logged'}</span>
                  </div>
                </div>

                {/* Expanded Details: Full Discussion Notes + All Products on Tap */}
                {isExpanded && (
                  <div style={{
                    padding: '0.85rem',
                    borderTop: '1px solid #E2E8F0',
                    background: '#FAFAFA',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem'
                  }}>
                    {/* Full Discussion Notes */}
                    <div>
                      <div style={{ fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.04em' }}>
                        Discussion Notes
                      </div>
                      <p style={{
                        fontSize: '0.8125rem',
                        color: '#1E293B',
                        margin: '0.25rem 0 0',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap'
                      }}>
                        {notesText || 'No discussion notes logged.'}
                      </p>
                    </div>

                    {/* All Products Pushed (revealed on expand) */}
                    {productsPushedArray.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.04em', marginBottom: '0.25rem' }}>
                          Products Discussed ({productsPushedArray.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                          {productsPushedArray.map(pid => {
                            const prod = products.find(p => p.id === pid)
                            return (
                              <span
                                key={pid}
                                style={{
                                  fontSize: '0.6875rem',
                                  fontWeight: 700,
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '0.4rem',
                                  background: '#EFF6FF',
                                  color: '#1D4ED8',
                                  border: '1px solid #BFDBFE'
                                }}
                              >
                                {prod ? prod.name : pid}
                              </span>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      paddingTop: '0.5rem',
                      borderTop: '1px dashed #E2E8F0'
                    }}>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                        <span>Logged by <strong>{employeeLabel(v.employees) || 'Rep'}</strong></span>
                        {v.follow_up_date && (
                          <span> · Follow-up: <strong>{formatDate(v.follow_up_date)}</strong></span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        {v.doctors && (
                          <button
                            type="button"
                            onClick={() => setSelectedDoctorForDetails(v.doctors)}
                            style={{
                              height: '44px',
                              padding: '0 0.75rem',
                              borderRadius: '0.45rem',
                              border: '1px solid #CBD5E1',
                              background: '#FFFFFF',
                              color: '#334155',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Doctor 360
                          </button>
                        )}

                        {v.rep_id === userProfile.id && (
                          <button
                            type="button"
                            onClick={() => setEditingVisit(v)}
                            aria-label="Edit visit"
                            style={{
                              height: '44px',
                              padding: '0 0.85rem',
                              borderRadius: '0.45rem',
                              border: '1px solid #3B6FFF',
                              background: '#EFF6FF',
                              color: '#2563EB',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Edit3 size={14} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '1.5rem',
          padding: '1rem',
          background: '#fff',
          borderRadius: '1rem',
          border: '1px solid rgba(0,0,0,0.06)',
          boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
        }}>
          <button
            disabled={currentPage <= 1}
            onClick={() => updateParams({ page: String(currentPage - 1) })}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.75rem',
              border: '1px solid #E2E8F0',
              background: currentPage <= 1 ? '#F1F5F9' : '#fff',
              color: currentPage <= 1 ? '#94A3B8' : '#0D1117',
              fontSize: '0.875rem',
              fontWeight: 700,
              cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
            }}
          >
            Previous
          </button>
          
          <span style={{ fontSize: '0.875rem', color: '#64748B', fontWeight: 700 }}>
            Page {currentPage} of {totalPages}
          </span>

          <button
            disabled={currentPage >= totalPages}
            onClick={() => updateParams({ page: String(currentPage + 1) })}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '0.75rem',
              border: '1px solid #E2E8F0',
              background: currentPage >= totalPages ? '#F1F5F9' : '#fff',
              color: currentPage >= totalPages ? '#94A3B8' : '#0D1117',
              fontSize: '0.875rem',
              fontWeight: 700,
              cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
            }}
          >
            Next
          </button>
        </div>
      )}

      {/* Edit Modal */}
      {editingVisit && (
        <LogVisitModal
          doctor={{
            id: editingVisit.doctor_id,
            name: editingVisit.doctors?.name || '',
            specialty: editingVisit.doctors?.specialty || '',
            clinic_name: editingVisit.doctors?.clinic_name || '',
          } as Doctor}
          repId={userProfile.id}
          products={products}
          userRole={userProfile.role}
          existingVisit={editingVisit}
          onClose={() => setEditingVisit(null)}
          onSuccess={() => {
            setEditingVisit(null)
            // No need to refresh manually, revalidatePath in action handles it
          }}
        />
      )}
      {selectedDoctorForDetails && (
        <DoctorDetailsModal
          initialDoctor={selectedDoctorForDetails}
          onClose={() => setSelectedDoctorForDetails(null)}
          currentUserId={userProfile.id}
          userRole={userProfile.role}
          products={products}
          onUpdate={() => router.refresh()}
        />
      )}
      {isQuickLogOpen && (
        <LogVisitBottomSheet
          isOpen={isQuickLogOpen}
          onClose={() => setIsQuickLogOpen(false)}
        />
      )}
      <style>{`
        .visit-card-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.75rem;
        }
        .visit-card-actions {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-shrink: 0;
        }
        .table-row-hover {
          transition: background-color 0.2s ease;
        }
        .table-row-hover:hover {
          background-color: #F8FAFC !important;
        }
      `}</style>
    </div>
  )
}

/** Visit clock time in IST, e.g. "10:35 am" */
function formatVisitTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toLowerCase()
}
