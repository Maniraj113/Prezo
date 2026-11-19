// src/app/dashboard/visits/page.tsx — CEO Requirements v2 (2026-05-16)
// CEO Req 3: Manager can filter by rep
// CEO Req 4: Division Manager & CEO see all logs
// CEO Req 6: Rep cannot see manager logs (logged_by_role filter)
// CEO Req 2: Show committed badge (gold trophy) on committed visits
import { createClient } from '@/lib/supabase/server'
import { addDays, isDateStr, istDayEnd, istDayStart, todayISTStr } from '@/lib/dates'
import { requireSession } from '@/lib/auth-server'
import { VisitsClientFilter } from '../../../components/visits/VisitsClientFilter'
import { getActiveProducts } from '@/services/productService'
import { PAGE_TITLE_STYLE, PAGE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'
import type { VisitEntry } from '@/components/visits/VisitsClientFilter'
import { employeeLabel } from '@/lib/utils'

const getRoleAbbr = (role: string) => {
  switch (role) {
    case 'area_manager': return 'AM';
    case 'division_manager': return 'DM';
    case 'ceo': return 'CEO';
    case 'admin': return 'ADMIN';
    case 'rep': return 'REP';
    default: return role.replace('_', ' ').toUpperCase();
  }
}

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function VisitsPage(props: PageProps) {
  const session = await requireSession()
  const { user, profile } = session

  const searchParams = await props.searchParams
  const page = typeof searchParams.page === 'string' ? parseInt(searchParams.page, 10) : 1
  const showAll = searchParams.showAll === 'true'
  const repIdFilter = typeof searchParams.repId === 'string' && searchParams.repId !== 'ALL' ? searchParams.repId : undefined
  const divisionFilter = typeof searchParams.division === 'string' && searchParams.division !== 'ALL' ? searchParams.division : undefined
  const commitsOnly = searchParams.filter === 'committed'

  const supabase = await createClient()
  const isRep = profile.role === 'rep'
  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)
  const tenantId = profile.tenant_id

  const selectString = `
    id,
    created_at,
    doctor_id,
    visit_date,
    reaction,
    promises,
    next_action,
    personal_notes,
    rep_id,
    committed,
    committed_at,
    logged_by_role,
    products_pushed,
    follow_up_date,
    doctors!inner (
      id,
      name,
      specialty,
      clinic_name,
      city,
      area,
      phone,
      assigned_rep_id,
      follow_up_date,
      status,
      division
    ),
    employees (
      name,
      headquarters,
      role
    )
  `

  let visitQuery = supabase
    .from('visits')
    .select(selectString, { count: 'exact' })
    .order('visit_date', { ascending: false })
    .order('id', { ascending: false })

  // Only visits to active doctors
  visitQuery = visitQuery.eq('doctors.status', 'active')

  if (tenantId) {
    visitQuery = visitQuery.eq('tenant_id', tenantId)
  }

  let everyone: { id: string; name: string; role: string; manager_id: string | null; division: string }[] = []
  let repList: { id: string; name: string }[] = []

  // Fetch employees and build hierarchical list for the dropdown filter if manager/executive
  if (!isRep) {
    let empQuery = supabase.from('employees').select('id, name, headquarters, role, manager_id, division, status').eq('status', 'active').order('name')
    if (tenantId) {
      empQuery = empQuery.eq('tenant_id', tenantId)
    }
    if (!isGlobalExec) {
      empQuery = empQuery.eq('division', profile.division)
    }
    const { data: allEmployees } = await empQuery
    everyone = (allEmployees || []).map(e => ({ id: e.id, name: employeeLabel(e), role: e.role, manager_id: e.manager_id, division: e.division ?? '' }))
    
    if (isGlobalExec) {
      const filteredEveryone = divisionFilter 
        ? everyone.filter(e => e.division === divisionFilter)
        : everyone
      repList = filteredEveryone.map(e => ({ id: e.id, name: `${e.name} (${getRoleAbbr(e.role)})` }))
    } else if (profile.role === 'division_manager') {
      const directReports = everyone.filter(e => e.manager_id === profile.id)
      const directReportIds = new Set(directReports.map(e => e.id))
      const indirectReports = everyone.filter(e => e.manager_id !== null && directReportIds.has(e.manager_id))
      
      const selfItem = everyone.find(e => e.id === profile.id)
      const team = [
        ...(selfItem ? [selfItem] : []),
        ...directReports,
        ...indirectReports
      ]
      repList = team.map(e => ({ id: e.id, name: `${e.name} (${getRoleAbbr(e.role)})` }))
    } else if (profile.role === 'area_manager') {
      const directReports = everyone.filter(e => e.manager_id === profile.id)
      const selfItem = everyone.find(e => e.id === profile.id)
      const team = [
        ...(selfItem ? [selfItem] : []),
        ...directReports
      ]
      repList = team.map(e => ({ id: e.id, name: `${e.name} (${getRoleAbbr(e.role)})` }))
    }
    
    repList.sort((a, b) => a.name.localeCompare(b.name))
  }

  // CEO Req 6: Role-based log visibility and division isolation
  if (isRep) {
    visitQuery = visitQuery.eq('rep_id', profile.id).eq('logged_by_role', 'rep')
  } else if (!isGlobalExec) {
    if (profile.role === 'division_manager') {
      const teamRepIds = repList.map(r => r.id)
      if (teamRepIds.length > 0) {
        visitQuery = visitQuery.in('rep_id', teamRepIds)
      }
    } else if (profile.role === 'area_manager') {
      const teamRepIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
      const allIds = [...teamRepIds, profile.id]
      if (allIds.length > 0) {
        visitQuery = visitQuery.in('rep_id', allIds)
      }
    }
  }

  // ── DATE RANGE EXTRACTION & DEFAULTING ──
  const startDateParam = typeof searchParams.startDate === 'string' && searchParams.startDate ? searchParams.startDate : undefined
  const endDateParam = typeof searchParams.endDate === 'string' && searchParams.endDate ? searchParams.endDate : undefined

  // Default range is the last 7 IST days (today - 6 days)
  const todayStr = todayISTStr()
  const defaultStartDateStr = addDays(todayStr, -6)

  let startDateStr = isDateStr(startDateParam) ? startDateParam : defaultStartDateStr
  const endDateStr = isDateStr(endDateParam) ? endDateParam : todayStr
  if (startDateStr > endDateStr) startDateStr = addDays(endDateStr, -6)

  // Enforce maximum date range of 60 days (2 months)
  if (startDateStr < addDays(endDateStr, -60)) {
    startDateStr = addDays(endDateStr, -60)
  }

  // Scope queries to the selected IST date range
  const startISO = istDayStart(startDateStr)
  const endISO = istDayEnd(endDateStr)
  visitQuery = visitQuery.gte('visit_date', startISO).lte('visit_date', endISO)

  // Area and division managers open on their own visits; ?scope=team shows their whole team
  const isManagerRole = profile.role === 'area_manager' || profile.role === 'division_manager'
  const viewTeam = searchParams.scope === 'team'
  const effectiveRepId = repIdFilter ?? (isManagerRole && !viewTeam ? profile.id : undefined)
  if (effectiveRepId) {
    visitQuery = visitQuery.eq('rep_id', effectiveRepId)
  }

  if (divisionFilter) {
    visitQuery = visitQuery.eq('doctors.division', divisionFilter)
  }

  if (commitsOnly) {
    visitQuery = visitQuery.eq('committed', true)
  }

  const limit = 25
  const safePage = Number.isFinite(page) && page > 0 ? page : 1
  const offset = (safePage - 1) * limit

  // Calendar pop-up scope label (data loads in the pop-up, scoped on the server)

  // Server-side paging: only the 25 visits on this page are sent to the browser.
  const [{ data, count, error: visitsError }, products] = await Promise.all([
    visitQuery.range(offset, offset + limit - 1),
    getActiveProducts(isGlobalExec ? (divisionFilter || undefined) : profile.division, tenantId),
  ])
  if (visitsError) {
    throw new Error(`Failed to load visits: ${visitsError.message}`)
  }

  const visits = (data || []) as unknown as VisitEntry[]
  const total = count ?? visits.length
  const totalPages = Math.ceil(total / limit)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>

      {/* Header */}
      <div style={{
        display: 'flex', flexWrap: 'wrap',
        alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem',
      }}>
        <div style={{ flex: '1 1 240px' }}>
          <h1 style={PAGE_TITLE_STYLE}>
            Activity History
          </h1>
          <p style={PAGE_SUBTITLE_STYLE}>
            Page {safePage} of {totalPages || 1} ({total} entries)
          </p>
        </div>
      </div>

      {/* CEO Req 5: Client-side Rep filter (for managers) + visit list + Outreach Report */}
      <VisitsClientFilter
        visits={visits}
        everyone={everyone}
        repList={repList}
        isRep={isRep}
        products={products}
        userProfile={profile}
        totalPages={totalPages}
        currentPage={safePage}
        totalEntries={total}
        showAll={showAll}
        startDate={startDateStr}
        endDate={endDateStr}
      />
    </div>
  )
}
