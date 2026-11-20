'use client'
// src/components/planner/DailyPlanner.tsx — Production Planned vs. Visited Planner with Uncluttered Filters & Auto-'ALL' Reset
import React, { useState, useMemo, useTransition, useCallback, useRef, useEffect } from 'react'
import { toISTDateStr } from '@/lib/dates'
import { useRouter } from 'next/navigation'
import { Doctor, DailyPlan, Visit, Product } from '@/types/database'
import { toggleDailyPlanAction, batchPlanDoctorsAction } from '@/app/dashboard/planner/actions'
import { LogVisitModal } from '@/components/visits/LogVisitModal'
import { PrepareCardsButton } from '@/components/prezo/PrepareCardsButton'
import { Search, CheckCircle, Clock, XCircle, Plus, Trash2, CalendarDays, Users, Sparkles, Info, MapPin } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { DatePickerButton } from '@/components/ui/DatePickerButton'
import { formatDate, getTomorrowIST, getTodayIST } from '@/lib/utils'
import { formatDoctorName } from '@/lib/doctorName'
import { PageHeader } from '@/components/ui/PageHeader'
import { FIELD_STYLE } from '@/components/ui/controlStyles'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { getTenantDivisions } from '@/lib/config/tenant'
import { getPlannerPoolAction } from '@/app/dashboard/planner/poolActions'
import { Pagination } from '@/components/ui/Pagination'
import { useOnChange } from '@/lib/hooks'
import type { UserRole } from '@/types/database'
import { DoctorName } from '@/components/doctors/DoctorName'
import { normalizeSpecialty } from '@/lib/specialties'

interface RepItem {
  id: string
  name: string
  role?: string
  division?: string
}

interface DailyPlannerProps {
  doctors: Doctor[]
  userId: string
  repList?: RepItem[]
  role?: string
  selectedDivision?: string
  initialDailyPlans?: DailyPlan[]
  initialVisits?: Visit[]
  /** Selected day ('YYYY-MM-DD', IST). The server loads only this day's plans and visits. */
  activeDate: string
  products?: Product[]
}

// Stable empty defaults: a fresh [] per render would re-trigger the
// useOnChange syncs below on every render (infinite loop).
const NO_REPS: RepItem[] = []
const NO_PLANS: DailyPlan[] = []
const NO_VISITS: Visit[] = []
const NO_PRODUCTS: Product[] = []
type PoolChip = 'ALL' | 'focus' | 'core' | 'non_prescriber' | 'overdue' | 'committed'
const POOL_CHIPS: { id: PoolChip; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'focus', label: '★ Focus' },
  { id: 'core', label: 'Core' },
  { id: 'non_prescriber', label: 'Non-prescriber' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'committed', label: 'Committed' },
]

const ITEMS_PER_PAGE_ROSTER = 10
const ITEMS_PER_PAGE_POOL = 10

export function DailyPlanner({ 
  doctors, 
  userId, 
  repList = NO_REPS, 
  role = 'rep', 
  selectedDivision = 'ALL',
  initialDailyPlans = NO_PLANS,
  initialVisits = NO_VISITS,
  activeDate,
  products = NO_PRODUCTS
}: DailyPlannerProps) {
  const router = useRouter()
  const todayStr = getTodayIST()
  const tomorrowStr = getTomorrowIST()
  
  // Changing the date reloads that day's plans and visits from the server
  const [isDateLoading, startDateTransition] = useTransition()
  const setActiveDate = (date: string) => {
    if (date === activeDate) return
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
    params.set('date', date)
    startDateTransition(() => {
      router.push(`/dashboard/planner?${params.toString()}`, { scroll: false })
    })
  }
  const [searchQuery, setSearchQuery] = useState('')
  // Same pill filters as My Doctors (applied to the Doctor Pool, in SQL)
  const [poolChip, setPoolChip] = useState<PoolChip>('ALL')
  const [isUpdating, setIsUpdating] = useState<string | null>(null)

  // Distinct areas from assigned doctors for area-wise planning
  const distinctAreas = useMemo(() => {
    const set = new Set<string>()
    doctors.forEach(d => {
      const a = d.area?.trim()
      if (a) set.add(a)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [doctors])
  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>('ALL')
  
  // Executive Division & Role Filters
  const isManager = role !== 'rep'
  const isGlobalExec = ['ceo', 'admin'].includes(role || '')
  
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState<string>(selectedDivision || 'ALL')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('ALL')

  // Filter repList by Division and Role
  const filteredRepList = useMemo(() => {
    return repList.filter(r => {
      if (selectedDivisionFilter !== 'ALL' && r.division && r.division.toLowerCase() !== selectedDivisionFilter.toLowerCase()) return false
      if (selectedRoleFilter !== 'ALL') {
        const rRole = (r.role || '').toLowerCase()
        const targetRole = selectedRoleFilter.toLowerCase()
        if (targetRole === 'rep' && rRole !== 'rep') return false
        if (targetRole === 'area_manager' && rRole !== 'area_manager') return false
        if (targetRole === 'division_manager' && rRole !== 'division_manager') return false
      }
      return true
    })
  }, [repList, selectedDivisionFilter, selectedRoleFilter])

  // Default selectedRepId: Managers/CEOs default to 'ALL' so team members are shown by default; reps default to own ID.
  const defaultRepId = useMemo(() => {
    if (isManager) return 'ALL'
    if (filteredRepList.some(r => r.id === userId)) return userId
    return 'ALL'
  }, [isManager, filteredRepList, userId])

  const [selectedRepId, setSelectedRepId] = useState<string>(defaultRepId)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Handle Division Change: Auto-select 'ALL' team members when division changes
  const handleDivisionChange = (newDiv: string) => {
    setSelectedDivisionFilter(newDiv)
    setSelectedRepId('ALL')
  }

  // Handle Role Change: Auto-select 'ALL' team members when role changes
  const handleRoleChange = (newRole: string) => {
    setSelectedRoleFilter(newRole)
    setSelectedRepId('ALL')
  }

  // Pagination states
  const [rosterPage, setRosterPage] = useState(1)
  const [poolPage, setPoolPage] = useState(1)

  // Reset pagination pages when date or filters change
  useOnChange([activeDate, selectedRepId, selectedDivisionFilter, selectedRoleFilter], () => {
    setRosterPage(1)
    setPoolPage(1)
  })

  useOnChange([searchQuery, poolChip, selectedAreaFilter], () => {
    setPoolPage(1)
  })

  // Scoped Doctors based on Division filter
  // Doctors on the day's plan (from the server) plus doctors added from the pool in this session
  const [addedDoctors, setAddedDoctors] = useState<Doctor[]>([])
  const scopedDoctors = useMemo(() => {
    const byId = new Map<string, Doctor>()
    for (const d of [...doctors, ...addedDoctors]) if (!byId.has(d.id)) byId.set(d.id, d)
    const all = Array.from(byId.values())
    if (selectedDivisionFilter === 'ALL') return all
    return all.filter(d => d.division && d.division.toLowerCase() === selectedDivisionFilter.toLowerCase())
  }, [doctors, addedDoctors, selectedDivisionFilter])

  const [localPlans, setLocalPlans] = useState<DailyPlan[]>(initialDailyPlans)
  const [doctorForLog, setDoctorForLog] = useState<Doctor | null>(null)
  const [isBatchPlanning, setIsBatchPlanning] = useState(false)

  // Doctors removed from the plan on this screen. A removed doctor can still carry
  // follow_up_date === activeDate in the (stale) props until the next server load,
  // and the fallback below then put them straight back in the roster.
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(() => new Set())
  const markRemoved = useCallback((doctorIds: string[], removed: boolean) => {
    setRemovedKeys(prev => {
      const next = new Set(prev)
      doctorIds.forEach(id => (removed ? next.add(`${id}|${activeDate}`) : next.delete(`${id}|${activeDate}`)))
      return next
    })
  }, [activeDate])

  useOnChange([initialDailyPlans], () => {
    setLocalPlans(initialDailyPlans)
  })

  // Set of employee IDs matching current Division + Role filters
  const selectedRoleEmployeeIds = useMemo(() => {
    if (selectedRoleFilter === 'ALL') return null
    return new Set(filteredRepList.map(r => r.id))
  }, [selectedRoleFilter, filteredRepList])

  // Filter daily plans strictly by the daily_plans table records for activeDate and selectedRepId / selectedRoleFilter
  const activeDailyPlans = useMemo(() => {
    return localPlans.filter(p => {
      if (p.plan_date !== activeDate) return false
      if (isManager && selectedRepId !== 'ALL' && p.rep_id !== selectedRepId) return false
      if (isManager && selectedRepId === 'ALL' && selectedRoleEmployeeIds && !selectedRoleEmployeeIds.has(p.rep_id)) return false
      return true
    })
  }, [localPlans, activeDate, isManager, selectedRepId, selectedRoleEmployeeIds])

  // Planned Doctors List driven by daily_plans table records
  const plannedItems = useMemo(() => {
    const map = new Map<string, {
      doctor: Doctor
      planStatus: 'completed' | 'pending' | 'missed'
      visitedAt?: string | null
      visit?: Visit | null
      plannedByRole: string
    }>()

    // 1. Process explicit daily_plans table records FIRST (Primary Source of Truth)
    const doctorById = new Map(scopedDoctors.map(d => [d.id, d]))
    activeDailyPlans.forEach(plan => {
      const doc = doctorById.get(plan.doctor_id)
      if (!doc) return

      let status = plan.status as 'completed' | 'pending' | 'missed'
      if (status === 'pending' && activeDate < todayStr) {
        status = 'missed'
      }

      const matchingVisit = initialVisits.find(v => 
        v.doctor_id === doc.id && 
        toISTDateStr(v.visit_date) === activeDate
      )

      if (matchingVisit) {
        status = 'completed'
      }

      map.set(doc.id, {
        doctor: doc,
        planStatus: status,
        visitedAt: plan.visited_at || matchingVisit?.visit_date,
        visit: matchingVisit || null,
        plannedByRole: plan.planned_by_role || 'rep'
      })
    })

    // 2. Fallback: Include doctors whose follow_up_date === activeDate if not already added
    scopedDoctors.forEach(doc => {
      if (doc.follow_up_date === activeDate && !map.has(doc.id) && !removedKeys.has(`${doc.id}|${activeDate}`)) {
        if (isManager && selectedRepId !== 'ALL' && doc.assigned_rep_id !== selectedRepId) return
        if (isManager && selectedRepId === 'ALL' && selectedRoleEmployeeIds && !selectedRoleEmployeeIds.has(doc.assigned_rep_id || '')) return

        const matchingVisit = initialVisits.find(v => 
          v.doctor_id === doc.id && 
          toISTDateStr(v.visit_date) === activeDate
        )

        let status: 'completed' | 'pending' | 'missed' = matchingVisit ? 'completed' : 'pending'
        if (status === 'pending' && activeDate < todayStr) {
          status = 'missed'
        }

        map.set(doc.id, {
          doctor: doc,
          planStatus: status,
          visitedAt: matchingVisit?.visit_date,
          visit: matchingVisit || null,
          plannedByRole: doc.planned_by_role || 'rep'
        })
      }
    })

    return Array.from(map.values())
  }, [activeDailyPlans, scopedDoctors, activeDate, todayStr, initialVisits, isManager, selectedRepId, selectedRoleEmployeeIds, removedKeys])

  const plannedDoctorIds = useMemo(() => {
    return new Set(plannedItems.map(item => item.doctor.id))
  }, [plannedItems])

  // Monthly visit rule: whose visits are we planning? (selected team member, else the viewer; executives plan rep visits)
  const planningRole = useMemo(() => {
    if (isManager && selectedRepId !== 'ALL') return repList.find(r => r.id === selectedRepId)?.role || 'rep'
    return role === 'area_manager' || role === 'division_manager' ? role : 'rep'
  }, [isManager, selectedRepId, repList, role])

  // Compact stats
  const stats = useMemo(() => {
    const total = plannedItems.length
    const completed = plannedItems.filter(i => i.planStatus === 'completed').length
    const pending = plannedItems.filter(i => i.planStatus === 'pending').length
    const missed = plannedItems.filter(i => i.planStatus === 'missed').length
    return { total, completed, pending, missed }
  }, [plannedItems])

  // ── Doctor Pool: one page of 10 from the server (filter, search, "still owed" order in SQL) ──
  const ownerIds = useMemo(() => {
    if (selectedRepId !== 'ALL') return [selectedRepId]
    if (selectedRoleEmployeeIds) return Array.from(selectedRoleEmployeeIds)
    return null
  }, [selectedRepId, selectedRoleEmployeeIds])
  const [debouncedSearch, setDebouncedSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300)
    return () => clearTimeout(t)
  }, [searchQuery])
  const excludeIds = useMemo(() => Array.from(plannedDoctorIds).sort(), [plannedDoctorIds])
  const poolKey = JSON.stringify([activeDate, ownerIds, selectedDivisionFilter, debouncedSearch, poolPage, excludeIds, planningRole, poolChip, selectedAreaFilter])
  const [pool, setPool] = useState<{ key: string; total: number; rows: { doc: Doctor; need: number }[]; error?: string }>({ key: '', total: 0, rows: [] })
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const base = {
        date: activeDate,
        needRole: planningRole,
        division: selectedDivisionFilter === 'ALL' ? null : selectedDivisionFilter,
        excludeIds,
        search: debouncedSearch,
        area: selectedAreaFilter === 'ALL' ? null : selectedAreaFilter,
        page: poolPage,
        pageSize: ITEMS_PER_PAGE_POOL,
        chip: poolChip
      }
      let res = await getPlannerPoolAction({ ...base, ownerIds })
      // Smart manager fallback (as before): a team member without assigned doctors sees the whole pool
      if (res.success && res.total === 0 && selectedRepId !== 'ALL' && !debouncedSearch && poolChip === 'ALL' && selectedAreaFilter === 'ALL') res = await getPlannerPoolAction({ ...base, ownerIds: null })
      if (cancelled) return
      setPool(res.success ? { key: poolKey, total: res.total, rows: res.rows } : { key: poolKey, total: 0, rows: [], error: res.error })
    }
    load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- poolKey captures every input
  }, [poolKey])
  const poolLoading = pool.key !== poolKey

  // Paginated Roster Items
  const totalRosterPages = Math.ceil(plannedItems.length / ITEMS_PER_PAGE_ROSTER) || 1
  const paginatedRoster = useMemo(() => {
    const start = (rosterPage - 1) * ITEMS_PER_PAGE_ROSTER
    return plannedItems.slice(start, start + ITEMS_PER_PAGE_ROSTER)
  }, [plannedItems, rosterPage])

  const totalPoolPages = Math.ceil(pool.total / ITEMS_PER_PAGE_POOL) || 1

  const getDateLabel = () => {
    const formatted = formatDate(activeDate)
    if (activeDate === todayStr) return `Today · ${formatted}`
    if (activeDate === tomorrowStr) return `Tomorrow · ${formatted}`
    return formatted
  }

  // P-01: Batch plan handler
  const handleBatchPlan = async (doctorIds: string[]) => {
    setIsBatchPlanning(true)
    markRemoved(doctorIds, false)
    const optPlans: DailyPlan[] = doctorIds.map(docId => ({
      id: `opt-${Date.now()}-${docId}`,
      rep_id: isManager && selectedRepId !== 'ALL' ? selectedRepId : userId,
      doctor_id: docId,
      plan_date: activeDate,
      planned_by_role: role === 'rep' ? 'rep' : 'manager',
      status: 'pending' as const,
      visited_at: null,
      visit_id: null,
      created_at: new Date().toISOString()
    }))

    setLocalPlans(prev => [
      ...prev.filter(p => !(doctorIds.includes(p.doctor_id) && p.plan_date === activeDate)),
      ...optPlans
    ])

    setToastMessage(`Added ${doctorIds.length} doctors to plan`)
    setTimeout(() => setToastMessage(null), 3000)

    try {
      const res = await batchPlanDoctorsAction({
        doctorIds,
        planDate: activeDate,
        targetRepId: selectedRepId
      })
      if (!res.success) {
        setLocalPlans(initialDailyPlans)
        setToastMessage(`Failed to plan: ${res.error}`)
      }
    } catch {
      setLocalPlans(initialDailyPlans)
      setToastMessage('Error planning visits')
    } finally {
      setIsBatchPlanning(false)
    }
  }

  const [showPlanRules, setShowPlanRules] = useState(false)

  // "Plan my day": the top 10 by the planning ranking (computed in SQL), planned in one go
  const handlePlanMyDay = async () => {
    const res = await getPlannerPoolAction({
      date: activeDate, needRole: planningRole, ownerIds,
      division: selectedDivisionFilter === 'ALL' ? null : selectedDivisionFilter,
      area: selectedAreaFilter === 'ALL' ? null : selectedAreaFilter,
      excludeIds, sort: 'suggest', pageSize: 10,
    })
    if (!res.success) { setToastMessage(`Failed: ${res.error}`); return }
    if (res.rows.length === 0) { setToastMessage('No doctors to suggest'); return }
    setAddedDoctors(prev => [...prev, ...res.rows.map(r => r.doc).filter(d => !prev.some(p => p.id === d.id))])
    await handleBatchPlan(res.rows.map(r => r.doc.id))
  }

  // One toast at a time: a new message replaces the old one and restarts its timer
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMessage(null), 2000)
  }, [])

  const handleTogglePlan = async (doctor: Doctor, plan: boolean) => {
    if (plan) setAddedDoctors(prev => (prev.some(d => d.id === doctor.id) ? prev : [...prev, doctor]))
    // 1. Instant optimistic update (the doctor moves between pool and roster at once)
    const previous = localPlans.filter(p => p.doctor_id === doctor.id && p.plan_date === activeDate)
    if (plan) {
      const optPlan: DailyPlan = {
        id: `opt-${doctor.id}-${activeDate}`,
        rep_id: isManager && selectedRepId !== 'ALL' ? selectedRepId : userId,
        doctor_id: doctor.id,
        plan_date: activeDate,
        planned_by_role: role === 'rep' ? 'rep' : 'manager',
        status: 'pending',
        visited_at: null,
        visit_id: null,
        created_at: new Date().toISOString()
      }
      setLocalPlans(prev => [...prev.filter(p => !(p.doctor_id === doctor.id && p.plan_date === activeDate)), optPlan])
    } else {
      setLocalPlans(prev => prev.filter(p => !(p.doctor_id === doctor.id && p.plan_date === activeDate)))
    }
    markRemoved([doctor.id], !plan)
    showToast(plan ? `Added ${formatDoctorName(doctor.name)}` : `Removed ${formatDoctorName(doctor.name)}`)

    // 2. Save in the background; on failure undo only this doctor
    const rollback = () => {
      setLocalPlans(prev => [
        ...prev.filter(p => !(p.doctor_id === doctor.id && p.plan_date === activeDate)),
        ...previous,
      ])
      if (!plan) markRemoved([doctor.id], false)
    }
    setIsUpdating(doctor.id)
    try {
      const res = await toggleDailyPlanAction({
        doctorId: doctor.id,
        planDate: activeDate,
        plan: plan,
        targetRepId: selectedRepId
      })
      if (!res.success) {
        rollback()
        showToast(`Failed: ${res.error || 'could not update plan'}`)
      }
    } catch {
      rollback()
      showToast('Failed: no connection, plan not saved')
    } finally {
      setIsUpdating(prev => (prev === doctor.id ? null : prev))
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2.5rem' }}>
      
      {/* ── TOAST: floats above the bottom nav so the page never jumps ── */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'calc(5.25rem + env(safe-area-inset-bottom))',
            transform: 'translateX(-50%)',
            zIndex: 9000,
            maxWidth: 'min(92vw, 420px)',
            background: toastMessage.startsWith('Failed') ? '#7F1D1D' : '#0F172A',
            color: '#FFFFFF',
            borderRadius: '999px',
            padding: '0.55rem 1rem',
            fontSize: '0.8125rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            boxShadow: '0 8px 24px rgba(15,23,42,0.25)',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <CheckCircle size={15} color="#4ADE80" style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{toastMessage}</span>
        </div>
      )}

      {/* ── UNCLUTTERED COMPACT HEADER & FILTERS BAR ── */}
      {/* G-02: Shared PageHeader across all views */}
      <PageHeader
        title="Planner"
        subtitle={getDateLabel()}
        inline
        tight
        action={undefined}
      />

      <div style={{
        background: '#FFFFFF',
        borderRadius: '0.75rem',
        padding: '0.65rem 0.85rem',
        border: '1px solid #E2E8F0',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A' }}>
              {isDateLoading ? 'Loading…' : 'Schedule Date'}
            </span>
          </div>

          {/* P-03: Quick Date Switcher — Today | Tomorrow | Pick date with formatDate label in the active-date badge above */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#F1F5F9', padding: '0.25rem', borderRadius: '0.6rem', border: '1px solid #CBD5E1' }}>
            <button
              onClick={() => setActiveDate(todayStr)}
              aria-label="Select today"
              aria-pressed={activeDate === todayStr}
              style={{
                height: '2.35rem',
                padding: '0 0.85rem',
                borderRadius: '0.45rem',
                fontSize: '0.8125rem',
                fontWeight: 800,
                border: 'none',
                background: activeDate === todayStr ? '#3B6FFF' : 'transparent',
                color: activeDate === todayStr ? '#FFFFFF' : '#475569',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              Today
            </button>
            <button
              onClick={() => setActiveDate(tomorrowStr)}
              aria-label="Select tomorrow"
              aria-pressed={activeDate === tomorrowStr}
              style={{
                height: '2.35rem',
                padding: '0 0.85rem',
                borderRadius: '0.45rem',
                fontSize: '0.8125rem',
                fontWeight: 800,
                border: 'none',
                background: activeDate === tomorrowStr ? '#3B6FFF' : 'transparent',
                color: activeDate === tomorrowStr ? '#FFFFFF' : '#475569',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              Tomorrow
            </button>
            <DatePickerButton
              value={activeDate}
              onChange={setActiveDate}
              active={(activeDate !== todayStr && activeDate !== tomorrowStr)}
              ariaLabel="Pick date"
              label={activeDate !== todayStr && activeDate !== tomorrowStr ? formatDate(activeDate) : 'Pick date'}
              style={{ height: '2.35rem', padding: '0 0.75rem', borderRadius: '0.45rem', fontSize: '0.8125rem', fontWeight: 800, border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', transition: 'all 0.15s ease' }}
              activeStyle={{ background: '#3B6FFF', color: '#FFFFFF' }}
            />
          </div>
        </div>

        {/* Uncluttered 1-Row Inline Filter Strip */}
        {isManager && (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.35rem', borderTop: '1px dashed #E2E8F0' }}>
            
            {/* Division Filter */}
            {isGlobalExec && (
              <div style={{ minWidth: '130px', flex: '1 1 130px' }}>
                <CustomSelect
                  value={selectedDivisionFilter}
                  onChange={(val) => handleDivisionChange(val)}
                  options={[
                    { value: 'ALL', label: 'All Divisions' },
                    ...getTenantDivisions().map(d => ({ value: d, label: d }))
                  ]}
                  searchPlaceholder="Filter division..."
                />
              </div>
            )}

            {/* Role Filter */}
            {isGlobalExec && (
              <div style={{ minWidth: '140px', flex: '1 1 140px' }}>
                <CustomSelect
                  value={selectedRoleFilter}
                  onChange={(val) => handleRoleChange(val)}
                  options={[
                    { value: 'ALL', label: 'All Roles' },
                    { value: 'rep', label: 'Reps Only' },
                    { value: 'area_manager', label: 'Area Managers' },
                    { value: 'division_manager', label: 'Division Managers' }
                  ]}
                  searchPlaceholder="Filter role..."
                />
              </div>
            )}

            {/* Member Dropdown Selector */}
            <div style={{ minWidth: '180px', flex: '1 1 240px' }}>
              <CustomSelect
                value={selectedRepId}
                onChange={(val) => setSelectedRepId(val)}
                options={[
                  { value: 'ALL', label: 'All Team Members' },
                  ...filteredRepList.map(r => ({ value: r.id, label: r.name }))
                ]}
                searchPlaceholder="Search team member..."
              />
            </div>

          </div>
        )}
      </div>

      {/* ── ULTRA-COMPACT MOBILE METRIC STRIP ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '0.35rem'
      }}>
        {/* Planned */}
        <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.35rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>PLANNED</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0F172A', marginTop: '0.05rem' }}>{stats.total}</div>
        </div>

        {/* Visited */}
        <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.35rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', color: '#059669' }}>VISITED</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#059669', marginTop: '0.05rem' }}>{stats.completed}</div>
        </div>

        {/* Pending */}
        <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.35rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', color: '#D97706' }}>PENDING</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#D97706', marginTop: '0.05rem' }}>{stats.pending}</div>
        </div>

        {/* Missed */}
        <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.35rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', color: '#DC2626' }}>MISSED</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#DC2626', marginTop: '0.05rem' }}>{stats.missed}</div>
        </div>
      </div>

      {/* ── 2-COLUMN LAYOUT: PLANNED ROSTER vs DOCTOR POOL ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '0.85rem' }}>
        
        {/* COLUMN 1: PLANNED ROSTER */}
        <div style={{
          background: '#FFFFFF',
          borderRadius: '0.875rem',
          padding: '0.85rem',
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, whiteSpace: 'nowrap' }}>
              <CalendarDays size={15} color="#3B6FFF" /> Planned Roster ({plannedItems.length})
            </h2>
            {/* One "Plan my day" on screen: here once doctors are planned, in the empty box otherwise */}
            {!isGlobalExec && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => setShowPlanRules(true)}
                  aria-label="How Plan my day picks doctors"
                  title="How Plan my day picks doctors"
                  style={{ width: 30, height: 30, borderRadius: '0.45rem', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <Info size={14} />
                </button>
                {plannedItems.length > 0 && (role === 'rep' || selectedRepId !== 'ALL') && (
                  <PrepareCardsButton
                    repId={role === 'rep' ? userId : selectedRepId}
                    doctorIds={plannedItems.filter((i) => i.planStatus === 'pending').map((i) => i.doctor.id)}
                  />
                )}
                {plannedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handlePlanMyDay}
                    disabled={isBatchPlanning}
                    aria-label="Plan my day"
                    style={{ height: 30, padding: '0 0.6rem', borderRadius: '0.45rem', background: '#0F172A', color: '#FFFFFF', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: isBatchPlanning ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', whiteSpace: 'nowrap' }}
                  >
                    <Sparkles size={13} color="#F59E0B" />
                    {isBatchPlanning ? 'Planning…' : 'Plan my day'}
                  </button>
                )}
              </div>
            )}
          </div>

          {plannedItems.length === 0 ? (
            <div style={{
              padding: '1.75rem 1rem',
              textAlign: 'center',
              background: '#F8FAFC',
              borderRadius: '0.65rem',
              border: '1px dashed #CBD5E1',
              color: '#64748B'
            }}>
              <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#334155' }}>No doctors planned for {getDateLabel()}</p>
              <p style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.15rem' }}>Add doctors from Doctor Pool or use one-tap smart suggestion.</p>
              <button
                type="button"
                onClick={handlePlanMyDay}
                disabled={isBatchPlanning}
                style={{
                  marginTop: '0.75rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.875rem',
                  borderRadius: '0.5rem',
                  background: '#0F172A',
                  color: '#FFFFFF',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                <Sparkles size={14} color="#F59E0B" />
                Plan my day
              </button>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {paginatedRoster.map(({ doctor, planStatus }) => (
                  <div
                    key={doctor.id}
                    style={{
                      padding: '0.65rem 0.75rem',
                      borderRadius: '0.65rem',
                      background: planStatus === 'completed' ? '#F0FDF4' : planStatus === 'missed' ? '#FEF2F2' : '#F8FAFC',
                      border: `1px solid ${planStatus === 'completed' ? '#BBF7D0' : planStatus === 'missed' ? '#FECACA' : '#E2E8F0'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem'
                    }}
                  >
                    {/* Doctor Info with Full Visibility & Committed Doctor Highlighting */}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <h3 style={{ fontSize: '0.875rem', margin: 0, minWidth: 0 }}>
                        <DoctorName name={doctor.name} classification={doctor.classification} convertedDate={doctor.converted_date} status={doctor.prescribing_status} />
                      </h3>
                      <div style={{
                        fontSize: '0.72rem',
                        color: '#64748B',
                        marginTop: '0.1rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {[normalizeSpecialty(doctor.specialty), doctor.area, doctor.city].filter(Boolean).join(' · ')}
                      </div>
                    </div>

                    {/* Status Icon Badge (Icon only, no word for pending per user req #5) & Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      {planStatus === 'completed' ? (
                        <div title="Visited" style={{ background: '#DCFCE7', color: '#15803D', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <CheckCircle size={14} />
                        </div>
                      ) : planStatus === 'missed' ? (
                        <div title="Missed" style={{ background: '#FEE2E2', color: '#B91C1C', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <XCircle size={14} />
                        </div>
                      ) : (
                        <div title="Pending" style={{ background: '#FEF3C7', color: '#B45309', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Clock size={14} />
                        </div>
                      )}

                      {planStatus === 'pending' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <a
                            href={`/dashboard/doctors/${doctor.id}?tab=prep`}
                            title="Open the AI talk card before the visit"
                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.35rem', background: '#F59E0B', color: '#0F172A', fontSize: '0.7rem', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                          >
                            Prep
                          </a>
                          <button
                            type="button"
                            onClick={() => setDoctorForLog(doctor)}
                            title="Log Visit for this doctor"
                            style={{
                              padding: '0.25rem 0.5rem',
                              borderRadius: '0.35rem',
                              background: '#2563EB',
                              color: '#FFFFFF',
                              border: 'none',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.2rem'
                            }}
                          >
                            Log Visit
                          </button>

                          <button
                            onClick={() => handleTogglePlan(doctor, false)}
                            disabled={isUpdating === doctor.id}
                            title="Remove from plan"
                            style={{
                              padding: '0.25rem',
                              borderRadius: '0.35rem',
                              background: 'transparent',
                              color: '#EF4444',
                              border: '1px solid #FECACA',
                              cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Roster Pagination Controls */}
              {totalRosterPages > 1 && (
                <Pagination
                  page={rosterPage}
                  pageSize={ITEMS_PER_PAGE_ROSTER}
                  total={plannedItems.length}
                  onPageChange={setRosterPage}
                  label="Doctors"
                />
              )}
            </>
          )}
        </div>

        {/* COLUMN 2: DOCTOR POOL (Hidden for CEO role) */}
        {!['ceo', 'admin'].includes(role) && (
          <div style={{
            background: '#FFFFFF',
            borderRadius: '0.875rem',
            padding: '0.85rem',
            border: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Users size={15} color="#3B6FFF" /> Doctor Pool ({pool.total}){poolLoading ? ' …' : ''}
              </h2>
            </div>

            {/* Search Box & Area Filter */}
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search doctors by name, area..."
                  style={{ ...FIELD_STYLE, height: 36, paddingLeft: '2rem', border: '1px solid #CBD5E1', fontSize: '0.78rem' }}
                />
              </div>
              {distinctAreas.length > 0 && (
                <div style={{ position: 'relative', width: '135px', flexShrink: 0 }}>
                  <MapPin size={12} style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', pointerEvents: 'none' }} />
                  <select
                    value={selectedAreaFilter}
                    onChange={e => setSelectedAreaFilter(e.target.value)}
                    style={{
                      ...FIELD_STYLE,
                      height: 36,
                      paddingLeft: '1.6rem',
                      paddingRight: '0.5rem',
                      fontSize: '0.72rem',
                      border: selectedAreaFilter !== 'ALL' ? '1.5px solid #3B6FFF' : '1px solid #CBD5E1',
                      background: selectedAreaFilter !== 'ALL' ? '#EFF6FF' : '#FFFFFF',
                      color: selectedAreaFilter !== 'ALL' ? '#1E40AF' : '#475569',
                      fontWeight: selectedAreaFilter !== 'ALL' ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    <option value="ALL">All Areas</option>
                    {distinctAreas.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Pill filters (same as My Doctors; filtered in SQL) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: '0.1rem' }}>
              {POOL_CHIPS.map(chip => {
                const active = poolChip === chip.id
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setPoolChip(chip.id)}
                    aria-pressed={active}
                    style={{
                      flexShrink: 0,
                      minHeight: '32px',
                      padding: '0 0.8rem',
                      borderRadius: '999px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      border: active ? '1.5px solid #3B6FFF' : '1px solid #E2E8F0',
                      background: active ? '#3B6FFF' : '#FFFFFF',
                      color: active ? '#FFFFFF' : '#475569',
                      cursor: 'pointer'
                    }}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>

            {/* Pool List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {pool.rows.length === 0 ? (
                <div style={{ padding: '1.75rem 1rem', textAlign: 'center', color: '#94A3B8', background: '#F8FAFC', borderRadius: '0.65rem', border: '1px dashed #E2E8F0', fontSize: '0.75rem' }}>
                  {poolLoading ? 'Loading doctors…' : pool.error ? `Could not load doctors: ${pool.error}` : 'No matching doctors found in pool.'}
                </div>
              ) : (
                pool.rows.map(({ doc, need }) => (
                  <div
                    key={doc.id}
                    style={{
                      padding: '0.55rem 0.65rem',
                      borderRadius: '0.55rem',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <h4 style={{ fontSize: '0.875rem', margin: 0, minWidth: 0 }}>
                        <DoctorName name={doc.name} classification={doc.classification} convertedDate={doc.converted_date} status={doc.prescribing_status} />
                      </h4>
                      <div style={{
                        fontSize: '0.7rem',
                        color: '#64748B',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {[normalizeSpecialty(doc.specialty), doc.area, doc.city].filter(Boolean).join(' · ')}
                      </div>
                      {need > 0 && (
                        <span
                          title="Visits still needed this month (rep ≥2, area manager ≥1, division manager ≥1)"
                          style={{
                            display: 'inline-block', marginTop: '0.2rem', fontSize: '0.625rem', fontWeight: 800,
                            padding: '0.05rem 0.4rem', borderRadius: '999px',
                            background: '#FFFBEB', color: '#92400E', border: '1px solid #FDE68A', whiteSpace: 'nowrap',
                          }}
                        >
                          {need} visit{need > 1 ? 's' : ''} due this month
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => handleTogglePlan(doc, true)}
                      disabled={isUpdating === doc.id}
                      style={{
                        padding: '0.25rem 0.5rem',
                        borderRadius: '0.35rem',
                        fontSize: '0.6875rem',
                        fontWeight: 700,
                        background: isUpdating === doc.id ? '#F1F5F9' : '#FFFFFF',
                        color: '#3B6FFF',
                        border: '1px solid #3B6FFF',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                    >
                      {isUpdating === doc.id ? 'Adding...' : <><Plus size={11} /> Add to Plan</>}
                    </button>
                  </div>
                ))
              )}
            </div>

          {/* Pool Pagination Controls */}
          {totalPoolPages > 1 && (
            <Pagination
              page={poolPage}
              pageSize={ITEMS_PER_PAGE_POOL}
              total={pool.total}
              onPageChange={setPoolPage}
              label="Doctors"
            />
          )}
        </div>
        )}

      </div>

      {/* ── PLAN MY DAY RULES ── */}
      <Modal open={showPlanRules} onClose={() => setShowPlanRules(false)} title="How Plan my day picks" subtitle="Top 10 unplanned doctors, in this order" maxWidth={420}>
        <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.8125rem', color: '#334155', lineHeight: 1.4 }}>
          <li><strong>Committed, no sale in 30 days</strong> (promised but not billed)</li>
          <li><strong>Visits still owed this month</strong> (rep 2, area manager 1, division manager 1); most owed first</li>
          <li><strong>Overdue</strong>: focus after 14 days, core after 21, non-prescriber after 30; most overdue first</li>
          <li><strong>Classification</strong>: focus, then core, then non-prescriber; then name</li>
          <li>If fewer than 10 match the above: doctors in the <strong>same area</strong> as the first pick, then the rest</li>
        </ol>
        <p style={{ margin: '0.75rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>Already planned doctors are skipped. Only your (or the selected member&apos;s) doctors are used.</p>
      </Modal>

      {/* ── LOG VISIT MODAL ── */}
      {doctorForLog && (
        <LogVisitModal
          doctor={doctorForLog}
          products={products}
          repId={userId}
          userRole={role as UserRole}
          onClose={() => setDoctorForLog(null)}
          onSuccess={() => {
            setDoctorForLog(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

