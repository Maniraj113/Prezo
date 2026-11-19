// src/app/dashboard/doctors/page.tsx
// =============================================================================
// My Doctors. One database call returns the visible page of 20 with every filter,
// search, sort and the overdue count applied in SQL (app_doctor_page, migration v25),
// for every role. Birthdays come from a small month-filtered list. Visits, sales and
// visit-cadence chips are then read only for the 20 doctors on screen.
// =============================================================================

import { createClient } from '@/lib/supabase/server'
import { addDays, currentMonthKeyIST, monthRangeIST, todayISTStr } from '@/lib/dates'
import { requireSession } from '@/lib/auth-server'
import type { Doctor } from '@/types/database'
import { getActiveProducts } from '@/services/productService'
import { DoctorListWrapper } from '@/components/doctors/DoctorListWrapper'
import { getCadenceForDoctors } from '@/services/visitCadenceService'
import { formatDoctorCadence, getCadenceTargets, isDoctorCadenceMetFor } from '@/lib/visitCadence'
import { DEFAULT_TENANT_ID, getOverdueDays } from '@/lib/config/tenant'
import { getBirthdays, getDoctorPage, getRepsInScope, getTeamScope } from '@/services/screenData'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20
const FILTERS = ['committed', 'focus', 'overdue', 'planned_today'] as const
const SORTS = ['needs_attention', 'highest_sales', 'alphabetical', 'overdue'] as const

interface DoctorsPageProps {
  searchParams: Promise<{
    division?: string
    filter?: string
    id?: string
    page?: string
    q?: string
    repId?: string
    sort?: string
  }>
}

export default async function DoctorsPage(props: DoctorsPageProps) {
  const searchParams = await props.searchParams
  const selectedDivision = searchParams.division || 'ALL'
  const filter = (FILTERS as readonly string[]).includes(searchParams.filter || '') ? searchParams.filter! : 'ALL'
  const sort = (SORTS as readonly string[]).includes(searchParams.sort || '') ? searchParams.sort! : 'needs_attention'
  const selectedRepId = searchParams.repId && /^[0-9a-f-]{36}$/i.test(searchParams.repId) ? searchParams.repId : 'ALL'
  const queryText = (searchParams.q || '').trim().slice(0, 80)
  const page = Math.max(1, parseInt(searchParams.page || '1', 10) || 1)

  const { profile } = await requireSession()
  const supabase = await createClient()
  const userId = profile.id
  const isRep = profile.role === 'rep'
  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)
  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID
  const todayStr = todayISTStr()

  // Team (same rule as Home): rep -> self, managers -> their team, CEO / admin -> everyone
  const scope = await getTeamScope(supabase, tenantId, userId, profile.role)

  const [pageRes, birthdays, products, repsList] = await Promise.all([
    getDoctorPage(supabase, {
      tenantId,
      scopeRepIds: scope,
      visitorIds: null,                        // last 30 days sales by anyone (sort "highest sales")
      // Month window keeps the per-doctor visit summary to this month (not used here, but an
      // open window would aggregate every visit ever)
      monthStartISO: monthRangeIST(currentMonthKeyIST()).startISO,
      monthEndISO: monthRangeIST(currentMonthKeyIST()).endISO,
      salesStart: addDays(todayStr, -30),
      salesEnd: todayStr,
      todayIST: todayStr,
      division: isGlobalExec ? selectedDivision : null,
      repId: isRep ? null : selectedRepId,
      classification: filter === 'focus' ? 'focus' : null,
      status: filter === 'committed' || filter === 'overdue' || filter === 'planned_today' ? filter : null,
      search: queryText,
      sort: `md_${sort}`,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    getBirthdays(supabase, {
      tenantId,
      scopeRepIds: scope,
      month: Number(todayStr.slice(5, 7)),
      division: isGlobalExec ? selectedDivision : null,
      repId: isRep ? null : selectedRepId,
    }),
    getActiveProducts(isGlobalExec ? undefined : profile.division, tenantId),
    isRep ? Promise.resolve([]) : getRepsInScope(supabase, { tenantId, scope, division: isGlobalExec ? selectedDivision : null }),
  ])

  const doctors: Doctor[] = pageRes.rows.map(r => r.doc)
  const doctorIdsOnPage = doctors.map(d => d.id)
  const threshold = getOverdueDays(tenantId)
  // Overdue and last visit come from the database (one rule for count, list and badge)
  const overdueByDoctor: Record<string, { daysSince: number | null; isOverdue: boolean; overdueBy: number; neverVisited: boolean }> = {}
  const lastVisitByDoctor: Record<string, string> = {}
  for (const r of pageRes.rows) {
    overdueByDoctor[r.doc.id] = {
      daysSince: r.daysSince,
      isOverdue: r.isOverdue,
      overdueBy: r.isOverdue && r.daysSince !== null ? r.daysSince - threshold : 0,
      neverVisited: !r.lastVisit,
    }
    if (r.lastVisit) lastVisitByDoctor[r.doc.id] = r.lastVisit
  }

  // Details for the 20 doctors on this page only
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows passed through to the client as-is
  let recentVisits: any[] = []
  const doctorSalesMap: Record<string, { currentMonthSales: number; pastSales: number; totalSales: number }> = {}
  const doctorCadence: Record<string, { text: string; met: boolean }> = {}
  if (doctorIdsOnPage.length > 0) {
    const targets = getCadenceTargets(tenantId)
    const [visitsRes, salesRes, cadenceById] = await Promise.all([
      supabase.from('visits')
        .select('doctor_id, visit_date, reaction, follow_up_date, promises, next_action, rep_id, logged_by_role')
        .eq('tenant_id', tenantId)
        .in('doctor_id', doctorIdsOnPage)
        .order('visit_date', { ascending: false })
        .limit(300),
      supabase.from('sales_logs')
        .select('doctor_id, total_value, log_date')
        .eq('tenant_id', tenantId)
        .in('doctor_id', doctorIdsOnPage)
        .gte('log_date', addDays(todayStr, -30)),
      getCadenceForDoctors(supabase, { tenantId, month: currentMonthKeyIST(), doctorIds: doctorIdsOnPage, targets })
        .catch(err => {
          console.error('[doctors] visit cadence unavailable:', err instanceof Error ? err.message : err)
          return {} as Awaited<ReturnType<typeof getCadenceForDoctors>>
        }),
    ])
    recentVisits = visitsRes.data || []
    const currentMonthStr = currentMonthKeyIST()
    for (const sl of (salesRes.data || []) as { doctor_id: string | null; total_value: number | string | null; log_date: string | null }[]) {
      if (!sl.doctor_id) continue
      const val = Number(sl.total_value) || 0
      const m = (doctorSalesMap[sl.doctor_id] ??= { currentMonthSales: 0, pastSales: 0, totalSales: 0 })
      m.totalSales += val
      if (sl.log_date && sl.log_date.startsWith(currentMonthStr)) m.currentMonthSales += val
      else m.pastSales += val
    }
    for (const [id, c] of Object.entries(cadenceById)) {
      doctorCadence[id] = { text: formatDoctorCadence(c, targets, profile.role), met: isDoctorCadenceMetFor(c, profile.role) }
    }
  }

  const committedDoctorIds = pageRes.rows.filter(r => r.isCommitted).map(r => r.doc.id)

  return (
    <DoctorListWrapper
      doctors={doctors}
      recentVisits={recentVisits}
      products={products || []}
      currentUserId={userId}
      role={profile.role}
      repList={isRep ? [] : repsList}
      committedDoctorIds={committedDoctorIds}
      division={profile.division}
      doctorSalesMap={doctorSalesMap}
      totalCount={pageRes.total}
      currentPageNum={page}
      pageSizeNum={PAGE_SIZE}
      birthdayDoctors={birthdays as Doctor[]}
      serverOverdueCount={pageRes.overdue}
      lastVisitByDoctor={lastVisitByDoctor}
      overdueByDoctor={overdueByDoctor}
      doctorCadence={doctorCadence}
      sortBy={sort as 'needs_attention' | 'highest_sales' | 'alphabetical' | 'overdue'}
    />
  )
}
