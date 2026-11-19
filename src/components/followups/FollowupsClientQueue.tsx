'use client'
// src/components/followups/FollowupsClientQueue.tsx — Mobile-First Compliance & Outreach Tracker
import { useState, useMemo, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { DatePickerButton } from '@/components/ui/DatePickerButton'
import { formatDate, getTodayIST, getTomorrowIST } from '@/lib/utils'
import { toISTDateStr } from '@/lib/dates'
import { Doctor, UserRole, Product, DailyPlan } from '@/types/database'
import { DoctorDetailsModal } from '../doctors/DoctorDetailsModal'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { getTenantDivisions } from '@/lib/config/tenant'
import { Pagination } from '@/components/ui/Pagination'
import { useOnChange } from '@/lib/hooks'
import { PAGE_TITLE_STYLE } from '@/components/ui/PageHeader'
import type { FollowupRange } from '@/lib/followupRange'
import { DoctorName } from '@/components/doctors/DoctorName'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'

interface RepItem {
  id: string
  name: string
  role?: string
  division?: string
  manager_id?: string | null
}

interface FollowupsClientQueueProps {
  /** Selected day ('YYYY-MM-DD', IST). The server loads only this day's data. */
  activeDate: string
  /** 'day' (activeDate), or this 'week' / 'month' (rangeStart..rangeEnd) */
  range?: FollowupRange
  rangeStart?: string
  rangeEnd?: string
  products: Product[]
  currentUserId: string
  userRole: UserRole
  repList?: RepItem[]
  allDoctorsList?: Doctor[]
  allVisits?: { doctor_id: string; rep_id: string; visit_date: string }[]
  initialDailyPlans?: DailyPlan[]
}

const ITEMS_PER_PAGE = 10

export function FollowupsClientQueue({
  activeDate,
  range = 'day',
  rangeStart,
  rangeEnd,
  products,
  currentUserId,
  userRole,
  repList = [],
  allDoctorsList = [],
  allVisits = [],
  initialDailyPlans = []
}: FollowupsClientQueueProps) {
  const router = useRouter()
  const todayStr = getTodayIST()
  const tomorrowStr = getTomorrowIST()

  // Role permissions
  const isRep = userRole === 'rep'
  const isManager = userRole !== 'rep'
  const isGlobalExec = ['ceo', 'admin'].includes(userRole || '')

  // Changing the date reloads the server data for that day only
  const [isDateLoading, startDateTransition] = useTransition()
  const setActiveDate = (date: string) => {
    if (range === 'day' && date === activeDate) return
    startDateTransition(() => {
      router.push(`/dashboard/followups?date=${date}`, { scroll: false })
    })
  }
  const setRange = (next: 'week' | 'month') => {
    if (range === next) return
    startDateTransition(() => {
      router.push(`/dashboard/followups?range=${next}`, { scroll: false })
    })
  }
  // Period shown: one day, or this week / month
  const start = rangeStart || activeDate
  const end = rangeEnd || activeDate
  const isRange = range !== 'day'
  const inPeriod = (d: string | null | undefined) => !!d && d >= start && d <= end
  const periodLabel = range === 'week'
    ? `This week · ${formatDate(start)} – ${formatDate(end)}`
    : range === 'month'
      ? `This month · ${new Date(`${start}T00:00:00+05:30`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}`
      : activeDate === todayStr ? `Today · ${formatDate(activeDate)}` : activeDate === tomorrowStr ? `Tomorrow · ${formatDate(activeDate)}` : formatDate(activeDate)
  
  // Executive Division & Role Filters (Applicable for all tabs)
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState<string>('ALL')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('ALL')
  const [selectedRepId, setSelectedRepId] = useState<string>('ALL')

  // State for Visited Dates Modal
  const [datesModalInfo, setDatesModalInfo] = useState<{ doctorName: string; dates: string[] } | null>(null)
  const [selectedDoctorModal, setSelectedDoctorModal] = useState<Doctor | null>(null)

  // Auto-select 'ALL' team members on Division change
  const handleDivisionChange = (newDiv: string) => {
    setSelectedDivisionFilter(newDiv)
    setSelectedRepId('ALL')
  }

  // Auto-select 'ALL' team members on Role change
  const handleRoleChange = (newRole: string) => {
    setSelectedRoleFilter(newRole)
    setSelectedRepId('ALL')
  }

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

  // Pagination states
  const [plannedPage, setPlannedPage] = useState(1)
  const [adhocPage, setAdhocPage] = useState(1)

  useOnChange([activeDate, range, selectedRepId, selectedDivisionFilter, selectedRoleFilter], () => {
    setPlannedPage(1)
    setAdhocPage(1)
  })

  // Scoped doctors list based on Division filter
  const scopedDoctorsList = useMemo(() => {
    if (selectedDivisionFilter === 'ALL') return allDoctorsList
    return allDoctorsList.filter(d => d.division && d.division.toLowerCase() === selectedDivisionFilter.toLowerCase())
  }, [allDoctorsList, selectedDivisionFilter])

  // Set of employee IDs matching current Division + Role filters
  const selectedRoleEmployeeIds = useMemo(() => {
    if (selectedRoleFilter === 'ALL') return null
    return new Set(filteredRepList.map(r => r.id))
  }, [selectedRoleFilter, filteredRepList])

  // Filter daily plans for activeDate and selectedRepId / selectedRoleFilter
  const activePlans = useMemo(() => {
    return initialDailyPlans.filter(p => {
      if (!inPeriod(p.plan_date)) return false
      if (isManager && selectedRepId !== 'ALL' && p.rep_id !== selectedRepId) return false
      if (isManager && selectedRepId === 'ALL' && selectedRoleEmployeeIds && !selectedRoleEmployeeIds.has(p.rep_id)) return false
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inPeriod depends only on start/end
  }, [initialDailyPlans, start, end, isManager, selectedRepId, selectedRoleEmployeeIds])

  // Map of doctors for fast lookup
  const doctorMap = useMemo(() => {
    return new Map(scopedDoctorsList.map(d => [d.id, d]))
  }, [scopedDoctorsList])

  // Rep map
  const repMap = useMemo(() => {
    return new Map(repList.map(r => [r.id, r]))
  }, [repList])

  // Visits by doctor and IST day ("doctorId|YYYY-MM-DD")
  const visitByDoctorDay = useMemo(() => {
    const m = new Map<string, { doctor_id: string; rep_id: string; visit_date: string }>()
    for (const v of allVisits) {
      const day = toISTDateStr(v.visit_date)
      if (day && !m.has(`${v.doctor_id}|${day}`)) m.set(`${v.doctor_id}|${day}`, v)
    }
    return m
  }, [allVisits])

  // Plans and follow-ups in the period: one row per doctor per day
  const plannedRoster = useMemo(() => {
    const map = new Map<string, {
      key: string
      date: string
      doctor: Doctor
      repId: string
      status: 'completed' | 'pending' | 'missed'
      visitedAt?: string
      plannedByRole: string
    }>()

    // 1. Explicit daily_plans
    activePlans.forEach(plan => {
      const doc = doctorMap.get(plan.doctor_id)
      if (!doc) return
      const key = `${doc.id}|${plan.plan_date}`

      let status = plan.status as 'completed' | 'pending' | 'missed'
      if (status === 'pending' && plan.plan_date < todayStr) status = 'missed'

      const matchingVisit = visitByDoctorDay.get(key)
      if (matchingVisit) status = 'completed'

      map.set(key, {
        key,
        date: plan.plan_date,
        doctor: doc,
        repId: plan.rep_id,
        status,
        visitedAt: plan.visited_at || matchingVisit?.visit_date,
        plannedByRole: plan.planned_by_role || 'rep'
      })
    })

    // 2. Fallback follow_up_dates
    scopedDoctorsList.forEach(doc => {
      const date = doc.follow_up_date
      if (!date || !inPeriod(date)) return
      const key = `${doc.id}|${date}`
      if (map.has(key)) return
      if (isManager && selectedRepId !== 'ALL' && doc.assigned_rep_id !== selectedRepId) return
      if (isManager && selectedRepId === 'ALL' && selectedRoleEmployeeIds && !selectedRoleEmployeeIds.has(doc.assigned_rep_id || '')) return

      const matchingVisit = visitByDoctorDay.get(key)
      let status: 'completed' | 'pending' | 'missed' = matchingVisit ? 'completed' : 'pending'
      if (status === 'pending' && date < todayStr) status = 'missed'

      map.set(key, {
        key,
        date,
        doctor: doc,
        repId: doc.assigned_rep_id || 'unassigned',
        status,
        visitedAt: matchingVisit?.visit_date,
        plannedByRole: doc.planned_by_role || 'rep'
      })
    })

    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date) || a.doctor.name.localeCompare(b.doctor.name))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inPeriod depends only on start/end
  }, [activePlans, doctorMap, scopedDoctorsList, start, end, todayStr, visitByDoctorDay, isManager, selectedRepId, selectedRoleEmployeeIds])

  // 3. Ad-hoc visits in the period (a visit on a day the doctor was not planned)
  const adhocVisits = useMemo(() => {
    const plannedKeySet = new Set(plannedRoster.map(r => r.key))
    const list: {
      visit: { doctor_id: string; rep_id: string; visit_date: string }
      doctor: Doctor
      repId: string
      visitedAt: string
    }[] = []

    allVisits.forEach(v => {
      const day = v.visit_date ? toISTDateStr(v.visit_date) : null
      if (!day || !inPeriod(day)) return
      if (plannedKeySet.has(`${v.doctor_id}|${day}`)) return

      const doc = doctorMap.get(v.doctor_id)
      if (!doc) return

      if (isManager && selectedRepId !== 'ALL' && v.rep_id !== selectedRepId) return
      if (isManager && selectedRepId === 'ALL' && selectedRoleEmployeeIds && !selectedRoleEmployeeIds.has(v.rep_id)) return
      if (selectedDivisionFilter !== 'ALL' && doc.division && doc.division.toLowerCase() !== selectedDivisionFilter.toLowerCase()) return

      list.push({
        visit: v,
        doctor: doc,
        repId: v.rep_id,
        visitedAt: v.visit_date
      })
    })

    return list.sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inPeriod depends only on start/end
  }, [allVisits, start, end, plannedRoster, doctorMap, isManager, selectedRepId, selectedRoleEmployeeIds, selectedDivisionFilter])

  // Compliance Stats
  const complianceStats = useMemo(() => {
    const total = plannedRoster.length
    const completed = plannedRoster.filter(r => r.status === 'completed').length
    const pending = plannedRoster.filter(r => r.status === 'pending').length
    const missed = plannedRoster.filter(r => r.status === 'missed').length
    const adhoc = adhocVisits.length
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0

    return { total, completed, pending, missed, adhoc, rate }
  }, [plannedRoster, adhocVisits])

  // Rep Breakdown for Managers — Excludes CEO and Admin roles, scoped by Division and Role filters
  const repBreakdown = useMemo(() => {
    if (!isManager) return []
    const statsByRep: Record<string, { name: string; planned: number; completed: number; missed: number; pending: number; adhoc: number }> = {}

    // 1. Initialize stats from planned roster
    plannedRoster.forEach(r => {
      const rep = repMap.get(r.repId)
      if (rep?.role === 'ceo' || rep?.role === 'admin') return

      if (selectedDivisionFilter !== 'ALL' && rep?.division && rep.division.toLowerCase() !== selectedDivisionFilter.toLowerCase()) return
      if (selectedRoleFilter !== 'ALL') {
        const rRole = (rep?.role || '').toLowerCase()
        const targetRole = selectedRoleFilter.toLowerCase()
        if (targetRole === 'rep' && rRole !== 'rep') return
        if (targetRole === 'area_manager' && rRole !== 'area_manager') return
        if (targetRole === 'division_manager' && rRole !== 'division_manager') return
      }

      const name = rep?.name || 'Unassigned'
      if (!statsByRep[r.repId]) {
        statsByRep[r.repId] = { name, planned: 0, completed: 0, missed: 0, pending: 0, adhoc: 0 }
      }
      statsByRep[r.repId].planned++
      if (r.status === 'completed') statsByRep[r.repId].completed++
      else if (r.status === 'missed') statsByRep[r.repId].missed++
      else statsByRep[r.repId].pending++
    })

    // 2. Add adhoc visits
    adhocVisits.forEach(item => {
      const rep = repMap.get(item.repId)
      if (rep?.role === 'ceo' || rep?.role === 'admin') return

      if (selectedDivisionFilter !== 'ALL' && rep?.division && rep.division.toLowerCase() !== selectedDivisionFilter.toLowerCase()) return
      if (selectedRoleFilter !== 'ALL') {
        const rRole = (rep?.role || '').toLowerCase()
        const targetRole = selectedRoleFilter.toLowerCase()
        if (targetRole === 'rep' && rRole !== 'rep') return
        if (targetRole === 'area_manager' && rRole !== 'area_manager') return
        if (targetRole === 'division_manager' && rRole !== 'division_manager') return
      }

      const name = rep?.name || 'Unassigned'
      if (!statsByRep[item.repId]) {
        statsByRep[item.repId] = { name, planned: 0, completed: 0, missed: 0, pending: 0, adhoc: 0 }
      }
      statsByRep[item.repId].adhoc++
    })

    return Object.entries(statsByRep).map(([id, s]) => ({
      repId: id,
      name: s.name,
      planned: s.planned,
      completed: s.completed,
      missed: s.missed,
      pending: s.pending,
      adhoc: s.adhoc,
      rate: s.planned > 0 ? Math.round((s.completed / s.planned) * 100) : 0
    })).sort((a, b) => (b.completed + b.adhoc) - (a.completed + a.adhoc))
  }, [isManager, plannedRoster, adhocVisits, repMap, selectedDivisionFilter, selectedRoleFilter])

  // Paginated Planned Roster
  const totalPlannedPages = Math.ceil(plannedRoster.length / ITEMS_PER_PAGE) || 1
  const paginatedPlannedRoster = useMemo(() => {
    const start = (plannedPage - 1) * ITEMS_PER_PAGE
    return plannedRoster.slice(start, start + ITEMS_PER_PAGE)
  }, [plannedRoster, plannedPage])
  const paginatedAdhoc = useMemo(() => adhocVisits.slice((adhocPage - 1) * ITEMS_PER_PAGE, adhocPage * ITEMS_PER_PAGE), [adhocVisits, adhocPage])

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '0.85rem', paddingBottom: '3rem' }}>
      
      {/* ── HEADER & GENERIC TOP FILTERS (Applicable for all tabs) ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h1 style={PAGE_TITLE_STYLE}>
            Follow-up Tracking
          </h1>
        </div>

        {/* Generic Rep & Division Filters — Mounted at the Top for Manager & CEO Roles */}
        {isManager && (
          <div style={{
            background: '#FFFFFF',
            borderRadius: '0.75rem',
            padding: '0.65rem 0.85rem',
            border: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem'
          }}>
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

            <div style={{ minWidth: '170px', flex: '1 1 240px' }}>
              <CustomSelect
                value={selectedRepId}
                onChange={(val) => setSelectedRepId(val)}
                options={[
                  { value: 'ALL', label: 'All Representative' },
                  ...filteredRepList.map(r => ({ value: r.id, label: r.name }))
                ]}
                searchPlaceholder="Search representative..."
              />
            </div>
          </div>
        )}

      </div>

      {/* ── DAILY ROUTE & COMPLIANCE TRACKER (MANAGERS & EXECUTIVES) ── */}
      {!isRep && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          
          {/* Period selector: Today | Tomorrow | This week | This month | calendar (any day, incl. past) */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: '0.75rem',
            padding: '0.6rem 0.75rem',
            border: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflowX: 'auto', scrollbarWidth: 'none' }}>
              {([
                { id: 'today', label: 'Today', active: range === 'day' && activeDate === todayStr, go: () => setActiveDate(todayStr) },
                { id: 'tomorrow', label: 'Tomorrow', active: range === 'day' && activeDate === tomorrowStr, go: () => setActiveDate(tomorrowStr) },
                { id: 'week', label: 'This week', active: range === 'week', go: () => setRange('week') },
                { id: 'month', label: 'This month', active: range === 'month', go: () => setRange('month') },
              ]).map(b => (
                <button
                  key={b.id}
                  type="button"
                  onClick={b.go}
                  aria-pressed={b.active}
                  style={{
                    flexShrink: 0, height: 34, padding: '0 0.75rem', borderRadius: '999px',
                    fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
                    border: b.active ? '1.5px solid #0F172A' : '1px solid #E2E8F0',
                    background: b.active ? '#0F172A' : '#FFFFFF',
                    color: b.active ? '#FFFFFF' : '#475569'
                  }}
                >
                  {b.label}
                </button>
              ))}
              {(() => {
                const pickedDay = range === 'day' && activeDate !== todayStr && activeDate !== tomorrowStr
                return (
                  <DatePickerButton
                    value={activeDate}
                    onChange={setActiveDate}
                    active={pickedDay}
                    label={pickedDay ? formatDate(activeDate) : 'Date'}
                    style={{ height: 34, padding: '0 0.7rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#475569' }}
                    activeStyle={{ border: '1.5px solid #0F172A', background: '#0F172A', color: '#FFFFFF' }}
                  />
                )
              })()}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: isDateLoading ? '#3B6FFF' : '#64748B' }} aria-live="polite">
              {isDateLoading ? 'Loading…' : periodLabel}
            </div>
          </div>

          {/* ULTRA-COMPACT MOBILE METRIC STRIP */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: '0.3rem'
          }}>
            <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.25rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>PLANNED</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0F172A', marginTop: '0.05rem' }}>{complianceStats.total}</div>
            </div>
            <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.25rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', color: '#059669' }}>VISITED</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#059669', marginTop: '0.05rem' }}>{complianceStats.completed}</div>
            </div>
            <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.25rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', color: '#D97706' }}>PENDING</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#D97706', marginTop: '0.05rem' }}>{complianceStats.pending}</div>
            </div>
            <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.25rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', color: '#4F46E5' }}>ADHOC</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#4F46E5', marginTop: '0.05rem' }}>{complianceStats.adhoc}</div>
            </div>
            <div style={{ background: '#FFFFFF', borderRadius: '0.65rem', padding: '0.5rem 0.25rem', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', color: '#DC2626' }}>MISSED</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#DC2626', marginTop: '0.05rem' }}>{complianceStats.missed}</div>
            </div>
          </div>

          {/* Rep Breakdown Table for Managers */}
          {isManager && repBreakdown.length > 0 && (
            <div style={{ background: '#FFFFFF', borderRadius: '0.75rem', padding: '0.85rem', border: '1px solid #E2E8F0' }}>
              <h3 style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.5rem' }}>
                Team Rep Roster ({isRange ? (range === 'week' ? 'this week' : 'this month') : formatDate(activeDate)})
              </h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #E2E8F0', textTransform: 'uppercase', fontSize: '0.65rem', color: '#64748B', textAlign: 'left' }}>
                    <th style={{ padding: '0.4rem 0.2rem', width: '46%' }}>Rep</th>
                    <th style={{ padding: '0.4rem 0.2rem', width: '13.5%', textAlign: 'center' }}>Plan</th>
                    <th style={{ padding: '0.4rem 0.2rem', width: '13.5%', textAlign: 'center' }}>Done</th>
                    <th style={{ padding: '0.4rem 0.2rem', width: '13.5%', textAlign: 'center', color: '#4F46E5' }}>Adhoc</th>
                    <th style={{ padding: '0.4rem 0.2rem', width: '13.5%', textAlign: 'center' }}>Miss</th>
                  </tr>
                </thead>
                <tbody>
                  {repBreakdown.map(r => (
                    <tr key={r.repId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.4rem 0.2rem', fontWeight: 700, color: '#0F172A', overflowWrap: 'anywhere' }}>
                        {/* Name on the first line, headquarters under it: a long "Name · HQ" must not be cut on a phone */}
                        {r.name.split(' · ')[0]}
                        {r.name.includes(' · ') && (
                          <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#64748B' }}>{r.name.split(' · ').slice(1).join(' · ')}</div>
                        )}
                      </td>
                      <td style={{ padding: '0.4rem 0.2rem', fontWeight: 700, textAlign: 'center' }}>{r.planned}</td>
                      <td style={{ padding: '0.4rem 0.2rem', fontWeight: 800, color: '#059669', textAlign: 'center' }}>{r.completed}</td>
                      <td style={{ padding: '0.4rem 0.2rem', fontWeight: 800, color: '#4F46E5', textAlign: 'center' }}>{r.adhoc}</td>
                      <td style={{ padding: '0.4rem 0.2rem', fontWeight: 700, color: '#DC2626', textAlign: 'center' }}>{r.missed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Ad-hoc / Unplanned Visits Section (if any visits logged outside planned list) */}
          {adhocVisits.length > 0 && (
            <div style={{ background: '#FFFFFF', borderRadius: '0.75rem', padding: '0.85rem', border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <h3 style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span>Ad-hoc Visits ({adhocVisits.length})</span>
                  <span style={{ background: '#EEF2FF', color: '#4F46E5', padding: '0.1rem 0.35rem', borderRadius: '0.25rem', fontSize: '0.65rem', fontWeight: 800 }}>
                    Unplanned
                  </span>
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {paginatedAdhoc.map(item => {
                  const rep = repMap.get(item.repId)
                  return (
                    <div
                      key={`${item.doctor.id}-${item.visitedAt}-${item.repId}`}
                      onClick={() => setSelectedDoctorModal(item.doctor)}
                      style={{
                        background: '#F8FAFC',
                        borderRadius: '0.55rem',
                        padding: '0.5rem 0.65rem',
                        border: '1px solid #E2E8F0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.78125rem', minWidth: 0 }}>
                          <DoctorName name={item.doctor.name} classification={item.doctor.classification} convertedDate={item.doctor.converted_date} status={item.doctor.prescribing_status} />
                        </div>
                        <div style={{ fontSize: '0.65rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.1rem' }}>
                          <span>{normalizeSpecialty(item.doctor.specialty)}</span>
                          <span>•</span>
                          <span style={{ fontWeight: 600, color: '#334155' }}>Rep: {rep?.name || 'Unassigned'}</span>
                          {isRange && <><span>•</span><span>{formatDate(toISTDateStr(item.visitedAt))}</span></>}
                        </div>
                      </div>

                      <span style={{
                        padding: '0.15rem 0.45rem',
                        borderRadius: '0.25rem',
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        background: '#EEF2FF',
                        color: '#4F46E5',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}>
                        Ad-hoc
                      </span>
                    </div>
                  )
                })}
              </div>
              {adhocVisits.length > ITEMS_PER_PAGE && (
                <Pagination page={adhocPage} pageSize={ITEMS_PER_PAGE} total={adhocVisits.length} onPageChange={setAdhocPage} label="Visits" />
              )}
            </div>
          )}

          {/* Planned Doctor Itinerary Roster */}
          {plannedRoster.length > 0 && (
            <div style={{ background: '#FFFFFF', borderRadius: '0.75rem', padding: '0.85rem', border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <h3 style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A' }}>
                  Planned Itinerary ({plannedRoster.length})
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {paginatedPlannedRoster.map(item => {
                  const rep = repMap.get(item.repId)
                  const statusColors = {
                    completed: { bg: '#ECFDF5', text: '#059669', label: 'Visited' },
                    pending: { bg: '#FFFBEB', text: '#D97706', label: 'Pending' },
                    missed: { bg: '#FEF2F2', text: '#DC2626', label: 'Missed' }
                  }
                  const badge = statusColors[item.status]

                  return (
                    <div
                      key={item.key}
                      onClick={() => setSelectedDoctorModal(item.doctor)}
                      style={{
                        background: '#FFFFFF',
                        borderRadius: '0.55rem',
                        padding: '0.5rem 0.65rem',
                        border: '1px solid #E2E8F0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.78125rem', minWidth: 0 }}>
                          <DoctorName name={item.doctor.name} classification={item.doctor.classification} convertedDate={item.doctor.converted_date} status={item.doctor.prescribing_status} />
                        </div>
                        <div style={{ fontSize: '0.65rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.1rem' }}>
                          <span>{normalizeSpecialty(item.doctor.specialty)}</span>
                          <span>•</span>
                          <span style={{ fontWeight: 600, color: '#334155' }}>Rep: {rep?.name || 'Unassigned'}</span>
                        </div>
                      </div>

                      <span style={{
                        padding: '0.15rem 0.45rem',
                        borderRadius: '0.25rem',
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        background: badge.bg,
                        color: badge.text,
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}>
                        {badge.label}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Legend Indicator for Committed Doctors */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.6rem', fontSize: '0.6875rem', color: '#64748B' }}>
                <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#EA580C' }}></span>
                <span>Orange doctor names indicate <strong>Committed</strong> doctors.</span>
              </div>

              {/* Pagination Controls */}
              {totalPlannedPages > 1 && (
                <Pagination
                  page={plannedPage}
                  pageSize={ITEMS_PER_PAGE}
                  total={plannedRoster.length}
                  onPageChange={setPlannedPage}
                  label="Doctors"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* ── VISITED DATES POPUP MODAL ── */}
      {datesModalInfo && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.5)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: '1rem',
            padding: '1.25rem',
            width: '100%',
            maxWidth: '420px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0F172A' }}>
                  Visit History Log
                </h3>
                <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.1rem' }}>
                  {formatDoctorName(datesModalInfo.doctorName)}
                </p>
              </div>
              <button
                onClick={() => setDatesModalInfo(null)}
                style={{ background: '#F1F5F9', border: 'none', borderRadius: '50%', width: '1.8rem', height: '1.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={14} color="#64748B" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '250px', overflowY: 'auto' }}>
              {datesModalInfo.dates.map(date => (
                <div key={date} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.65rem', background: '#F8FAFC', borderRadius: '0.5rem', border: '1px solid #E2E8F0' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                    {formatDate(date)}
                  </span>
                  <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#059669', background: '#ECFDF5', padding: '0.1rem 0.4rem', borderRadius: '0.25rem' }}>
                    Visited
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={() => setDatesModalInfo(null)}
              style={{ width: '100%', padding: '0.55rem', borderRadius: '0.5rem', border: 'none', background: '#0F172A', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer' }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Doctor Details Modal */}
      {selectedDoctorModal && (
        <DoctorDetailsModal
          initialDoctor={selectedDoctorModal}
          products={products}
          currentUserId={currentUserId}
          userRole={userRole}
          onClose={() => setSelectedDoctorModal(null)}
          onUpdate={() => router.refresh()}
        />
      )}
    </div>
  )
}

