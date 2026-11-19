'use server'
// src/app/dashboard/homeActions.ts
// Home on-demand reads: CSV export and the WhatsApp daily report.
// Run only when the user clicks; the team scope is always taken from the session.

import { createClient } from '@/lib/supabase/server'
import { requireActor } from '@/lib/withAuth'
import { todayISTStr, istDayStart, istDayEnd, isMonthKey } from '@/lib/dates'
import { loadManagerHqVisits, type ManagerHqRow } from '@/services/ceoCommandCenterService'
import { loadVacantPositions } from '@/services/visitCadenceService'
import { monthRangeIST } from '@/lib/dates'
import { homeWindow, parseHomeParams } from '@/services/commandCenterService'
import { getDoctorPage, getTeamRoster, getTeamScope } from '@/services/screenData'

const UUID = /^[0-9a-f-]{36}$/i

type ExportRow = (string | number)[]

async function scopeFor(actor: { tenantId: string; employeeId: string; role: string }, focusRepId?: string | null) {
  const supabase = await createClient()
  let scope = await getTeamScope(supabase, actor.tenantId, actor.employeeId, actor.role)
  const focus = focusRepId && UUID.test(focusRepId) && (!scope || scope.includes(focusRepId)) ? focusRepId : null
  if (focus) scope = [focus]
  return { supabase, scope, focus }
}

/** All rows for the current Home filters, as CSV cells (team table or doctor list). */
export async function exportHomeAction(rawParams: Record<string, string>, focusRepId?: string | null): Promise<
  { success: true; kind: 'team' | 'doctors'; headers: string[]; rows: ExportRow[] } | { success: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const p = parseHomeParams(rawParams, actor.role, Boolean(focusRepId))
  const win = homeWindow(p.month, actor.tenantId)
  const { supabase, scope, focus } = await scopeFor(actor, focusRepId)
  const rep = actor.role === 'rep' ? 'ALL' : (focus ?? p.rep)

  try {
    if (actor.role !== 'rep' && rep === 'ALL') {
      const res = await getTeamRoster(supabase, {
        tenantId: actor.tenantId, viewerId: actor.employeeId, role: actor.role, focusId: focus,
        monthStartISO: win.startISO, monthEndISO: win.endISO, salesStart: win.startDate, salesEnd: win.endDate,
        commitStart: win.commit?.start ?? null, commitEnd: win.commit?.end ?? null,
        division: p.div, managerId: p.mgr, search: p.q, sort: p.sort === 'name_asc' ? 'name' : p.sort, limit: 10000,
      })
      return {
        success: true, kind: 'team',
        headers: ['Representative', 'Doctors', 'Met twice', 'Met once', 'Not met', 'Focus doctors', 'Newly committed', 'Visits', 'Sales (₹)'],
        rows: res.rows.map(r => [r.repName, r.totalDoctors, r.doctorsTwice, r.doctorsOnce, r.doctorsNever, r.focusOnlyCount, r.newlyCommitted, r.ownVisits, Math.round(r.sales)]),
      }
    }
    const res = await getDoctorPage(supabase, {
      tenantId: actor.tenantId, scopeRepIds: scope, visitorIds: scope,
      monthStartISO: win.startISO, monthEndISO: win.endISO, salesStart: win.startDate, salesEnd: win.endDate,
      todayIST: todayISTStr(), division: p.div, managerId: p.mgr, repId: rep,
      classification: p.cls, status: p.status, search: p.q, sort: p.sort === 'name_asc' ? 'name' : p.sort, limit: 100000,
    })
    const formatPool = (c: string) => {
      if (c === 'focus') return 'Focus Doctor'
      if (c === 'core') return 'Core Doctor'
      return 'Non Prescriber'
    }

    const POOL_ORDER: Record<string, number> = {
      focus: 1,
      core: 2,
      non_prescriber: 3,
    }

    // Sort: 1) Focus Doctors, 2) Core Doctors, 3) Non Prescribers, then Doctor Name A-Z
    const sortedRows = [...res.rows].sort((a, b) => {
      const orderA = POOL_ORDER[a.classification] ?? 4
      const orderB = POOL_ORDER[b.classification] ?? 4
      if (orderA !== orderB) return orderA - orderB
      return a.doc.name.localeCompare(b.doc.name)
    })

    return {
      success: true, kind: 'doctors',
      headers: ['Doctor Name', 'Doctor Pool', 'Assigned Rep', 'Target Calls', 'Visits Done', 'Visit Date'],
      rows: sortedRows.map(r => {
        // Format YYYY-MM-DD to DD-MM-YYYY for clean, uniform presentation in Excel
        const formatDay = (d: string) => {
          if (!d) return ''
          const parts = d.split('-')
          if (parts.length === 3 && parts[0].length === 4) {
            return `${parts[2]}-${parts[1]}-${parts[0]}`
          }
          return d
        }
        // In the selected month window, only show dates of visits that occurred in this month
        const visitDates = r.monthVisits > 0 && r.monthVisitDays && r.monthVisitDays.length > 0
          ? r.monthVisitDays.map(formatDay).join(', ')
          : 'Not Visited'

        return [
          r.doc.name,
          formatPool(r.classification),
          r.repName || 'Unassigned',
          2,
          r.monthVisits,
          visitDates,
        ]
      }),
    }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Numbers for the WhatsApp daily report (current filters, today's visits). */
export async function homeBriefAction(rawParams: Record<string, string>, focusRepId?: string | null): Promise<
  { success: true; visits: number; committedVisits: number } | { success: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const p = parseHomeParams(rawParams, actor.role, Boolean(focusRepId))
  const today = todayISTStr()
  const todayStartISO = istDayStart(today)
  const todayEndISO = istDayEnd(today)
  const { supabase, scope, focus } = await scopeFor(actor, focusRepId)
  const rep = actor.role === 'rep' ? 'ALL' : (focus ?? p.rep)
  try {
    const res = await getDoctorPage(supabase, {
      tenantId: actor.tenantId, scopeRepIds: scope, visitorIds: scope,
      monthStartISO: todayStartISO, monthEndISO: todayEndISO, salesStart: today, salesEnd: today,
      todayIST: today, division: p.div, managerId: p.mgr, repId: rep,
      classification: p.cls, status: p.status, search: p.q, limit: 0,
    })
    return { success: true, visits: res.filteredVisits, committedVisits: res.filteredCommittedVisits }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * A manager's visits headquarters wise for one month (CEO Command Center drill-down).
 * CEO / admin can open any manager; a manager can open themselves or a manager in their team.
 */
export async function loadManagerHqVisitsAction(managerId: string, month: string): Promise<
  { success: true; rows: ManagerHqRow[] } | { success: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  if (!UUID.test(managerId) || !isMonthKey(month)) return { success: false, error: 'Invalid request.' }
  if (actor.role === 'rep') return { success: false, error: 'Access denied.' }
  try {
    const supabase = await createClient()
    const scope = await getTeamScope(supabase, actor.tenantId, actor.employeeId, actor.role)
    if (scope && !scope.includes(managerId)) return { success: false, error: 'Access denied.' }
    return { success: true, rows: await loadManagerHqVisits({ tenantId: actor.tenantId, managerId, month }) }
  } catch (err) {
    console.error('[loadManagerHqVisitsAction]', err)
    return { success: false, error: 'Could not load headquarters wise visits.' }
  }
}

export type VacantDoctor = {
  id: string
  name: string
  classification: string
  specialty: string | null
  area: string | null
  committed: boolean
  visitedThisMonth: boolean
}

/**
 * Doctors of one vacant position (an offboarded rep), for the manager who covers them.
 * The position must be one the caller is allowed to see (checked with the same SQL function as the list).
 */
export async function loadVacantDoctorsAction(vacantEmployeeId: string, month: string): Promise<
  { success: true; doctors: VacantDoctor[] } | { success: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  if (!UUID.test(vacantEmployeeId) || !isMonthKey(month)) return { success: false, error: 'Invalid request.' }
  if (actor.role === 'rep') return { success: false, error: 'Access denied.' }
  try {
    const supabase = await createClient()
    const range = monthRangeIST(month)
    const allowed = await loadVacantPositions(supabase, { tenantId: actor.tenantId, viewerId: actor.employeeId, role: actor.role, startISO: range.startISO, endISO: range.endISO })
    if (!allowed.some(v => v.employeeId === vacantEmployeeId)) return { success: false, error: 'Access denied.' }

    const { data, error } = await supabase.from('doctors')
      .select('id, name, classification, specialty, area, converted_date, prescribing_status')
      .eq('tenant_id', actor.tenantId).eq('assigned_rep_id', vacantEmployeeId).eq('status', 'active')
      .order('name').limit(500)
    if (error) throw new Error(error.message)
    const ids = (data || []).map(d => d.id)
    const seen = new Set<string>()
    if (ids.length) {
      const { data: v, error: vErr } = await supabase.from('visits').select('doctor_id')
        .eq('tenant_id', actor.tenantId).in('doctor_id', ids).gte('visit_date', range.startISO).lte('visit_date', range.endISO).limit(5000)
      if (vErr) throw new Error(vErr.message)
      for (const row of v || []) seen.add(row.doctor_id)
    }
    return {
      success: true,
      doctors: (data || []).map(d => ({
        id: d.id, name: d.name, classification: d.classification || 'focus', specialty: d.specialty, area: d.area,
        committed: Boolean(d.converted_date) || d.prescribing_status === 'committed', visitedThisMonth: seen.has(d.id),
      })),
    }
  } catch (err) {
    console.error('[loadVacantDoctorsAction]', err)
    return { success: false, error: 'Could not load the doctors.' }
  }
}
