// src/app/dashboard/calendar/page.tsx — My days (visits, leave, meetings) for everyone
// Month view of visits done and doctors planned, per day. Tap a day to see the visits and the plan,
// and jump to the Planner for that day. Scope is enforced on the server (calendarActions):
// rep → own; area / division manager → their team; CEO / admin → company or one division.
import { requireSession } from '@/lib/auth-server'
import { createClient } from '@/lib/supabase/server'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { todayISTStr } from '@/lib/dates'
import { getTenantDivisions } from '@/lib/config/tenant'
import { employeeLabel, formatPersonName } from '@/lib/utils'
import { getTeamMemberIds, requireActor } from '@/lib/withAuth'
import { VisitCalendarView, type CalendarPerson } from '@/components/visits/VisitCalendarView'

export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const { profile } = await requireSession()
  const isExec = profile.role === 'ceo' || profile.role === 'admin'
  const isRep = profile.role === 'rep'

  // People picker for managers and executives: the team (or everyone) with their headquarters
  let people: CalendarPerson[] = []
  if (!isRep) {
    const supabase = await createClient()
    const auth = await requireActor()
    const team = 'error' in auth || isExec ? null : await getTeamMemberIds(auth.actor)
    const rows = await fetchAllWithPagination<{ id: string; name: string; headquarters: string | null; role: string; division: string | null; manager_id: string | null }>(() => {
      let q = supabase.from('employees').select('id, name, headquarters, role, division, manager_id')
        .eq('tenant_id', profile.tenant_id ?? '').eq('status', 'active').in('role', ['rep', 'area_manager', 'division_manager'])
      if (team) q = q.in('id', team)
      return q
    })
    people = rows
      .map(e => ({ id: e.id, label: employeeLabel(e), name: formatPersonName(e.name), headquarters: e.headquarters ?? '', division: e.division ?? '', role: e.role, managerId: e.manager_id }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }

  return (
    <VisitCalendarView
      todayIST={todayISTStr()}
      scopeLabel={isRep ? 'My visits' : isExec ? 'Whole company' : 'My team'}
      people={people}
      divisions={isExec ? getTenantDivisions(profile.tenant_id ?? undefined) : []}
      viewerId={profile.id}
      viewerRole={profile.role}
    />
  )
}
