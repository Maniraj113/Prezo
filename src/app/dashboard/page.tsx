// src/app/dashboard/page.tsx
// Home: reps / area managers / division managers get the Overview (CommandCenterClient
// + visit card); CEO / admin get the CEO Command Center.
import { createClient } from '@/lib/supabase/server'
import { requireSession } from '@/lib/auth-server'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { isMonthKey, todayISTStr } from '@/lib/dates'
import { CommandCenterClient } from '@/components/command-center/CommandCenterClient'
import { getCommandCenterData, parseHomeParams } from '@/services/commandCenterService'
import { loadCadenceOverview, loadMyCoverage, loadVacantPositions, type CadenceOverview, type VisitCounts } from '@/services/visitCadenceService'
import { VacantPositionsCard } from '@/components/visits/VacantPositionsCard'
import { monthRangeIST } from '@/lib/dates'
import type { RepPerformanceSummary } from '@/services/commandCenterService'

/** Home visit card counts = sum of the team table rows (same numbers as the table below it). */
function countsFromOverview(rows: RepPerformanceSummary[], mine?: Awaited<ReturnType<typeof loadMyCoverage>>): VisitCounts {
  // Area manager rows cover the same doctors as their reps: count each doctor once (rep rows only)
  const countRows = rows.some(r => r.role === 'rep') ? rows.filter(r => r.role === 'rep') : rows
  const sum = (f: (r: RepPerformanceSummary) => number) => countRows.reduce((n, r) => n + f(r), 0)
  return {
    visits: sum(r => r.ownVisits),
    total: sum(r => r.totalDoctors),
    twice: sum(r => r.doctorsTwice),
    once: sum(r => r.doctorsOnce),
    never: sum(r => r.doctorsNever),
    focus: {
      total: sum(r => r.focusOnlyCount),
      twice: sum(r => r.focusTwice),
      once: sum(r => r.focusOnce),
      never: sum(r => r.focusNever),
    },
    core: {
      total: sum(r => r.coreOnlyCount),
      twice: sum(r => r.coreTwice),
      once: sum(r => r.coreOnce),
      never: sum(r => r.coreNever),
    },
    nonPrescriber: {
      total: sum(r => r.nonPrescriberCount),
      twice: sum(r => r.npTwice),
      once: sum(r => r.npOnce),
      never: sum(r => r.npNever),
    },
    newlyCommitted: sum(r => r.newlyCommitted),
    focusNewlyCommitted: sum(r => r.focusNewlyCommitted),
    // The viewer's own numbers (rep: own doctors; manager: the doctors they cover, counted by THEIR visits)
    ...(mine ?? {}),
  }
}
import { VisitCadencePanel, VisitCadenceUnavailable } from '@/components/visits/VisitCadencePanel'
import { CeoCommandCenter } from '@/components/dashboard/CeoCommandCenter'
import { loadCeoCommandCenter, loadTeamPeople } from '@/services/ceoCommandCenterService'
import { TeamPeopleSection } from '@/components/dashboard/TeamPeopleSection'
import { getCadenceTargets } from '@/lib/visitCadence'

export const dynamic = 'force-dynamic'

export default async function DashboardPage(props: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const searchParams = await props.searchParams

  const { profile } = await requireSession()
  const supabase = await createClient()

  // Visit cadence card (all roles). Runs in parallel with the main dashboard
  // load; a failure (e.g. migration v22 not applied yet) hides the card only.
  // The CEO / admin Command Center does not use this card: don't load it for them.
  const usesCadenceCard = !['ceo', 'admin'].includes(profile.role)
  const cadencePromise: Promise<CadenceOverview | { unavailable: string }> = !usesCadenceCard
    ? Promise.resolve({ unavailable: 'not used on this screen' })
    : loadCadenceOverview(supabase, {
        tenantId: profile.tenant_id || DEFAULT_TENANT_ID,
        viewer: { id: profile.id, role: profile.role, division: profile.division },
        todayIST: todayISTStr(),
        month: searchParams.month,
        targets: getCadenceTargets(profile.tenant_id),
      }).catch(err => {
        const message = err instanceof Error ? err.message : String(err)
        console.error('[dashboard] visit cadence unavailable:', message)
        return { unavailable: message }
      })
  // Say why the card is missing (setup issue) instead of hiding it silently:
  // always outside production, and to admins/CEO in production.
  const showCadenceSetupHint = process.env.NODE_ENV !== 'production' || ['admin', 'ceo'].includes(profile.role)
  const renderCadence = (c: CadenceOverview | { unavailable: string }, counts?: VisitCounts, teamCounts?: VisitCounts) =>
    'unavailable' in c
      ? (showCadenceSetupHint ? <VisitCadenceUnavailable reason={c.unavailable} /> : null)
      : <VisitCadencePanel data={c} counts={counts} teamCounts={teamCounts} />

  // ── UNIFIED COMMAND CENTER & OVERVIEW & FOLLOW-UPS FOR REPS & MANAGERS ──
  // Fulfills Requirements #1-10, #14, #15, #18: Overview, Command Center, and Follow-ups merged into ONE screen
  // ── UNIFIED COMMAND CENTER & OVERVIEW & FOLLOW-UPS FOR REPS & MANAGERS ──
  // Fulfills Requirements #1-10, #14, #15, #18: Overview, Command Center, and Follow-ups merged into ONE screen
  if (['rep', 'area_manager', 'division_manager'].includes(profile.role)) {
    const tenantIdHome = profile.tenant_id || DEFAULT_TENANT_ID
    const homeMonth = isMonthKey(searchParams.month) ? searchParams.month : todayISTStr().slice(0, 7)
    const homeRange = monthRangeIST(homeMonth)
    const coverageQuery = { tenantId: tenantIdHome, viewerId: profile.id, role: profile.role, startISO: homeRange.startISO, endISO: homeRange.endISO }
    const [commandCenterData, cadence, mine, vacant, team] = await Promise.all([
      getCommandCenterData({
        params: parseHomeParams(searchParams, profile.role),
        userRole: profile.role,
        userProfileId: profile.id,
        userDivision: profile.division,
        userTenantId: profile.tenant_id
      }),
      cadencePromise,
      // The viewer's own twice / once / not met per class, and vacant positions. Optional widgets:
      // a failure hides them and keeps the page.
      loadMyCoverage(supabase, coverageQuery).catch(err => { console.error('[dashboard] my coverage unavailable:', err); return undefined }),
      profile.role === 'rep' ? Promise.resolve([]) : loadVacantPositions(supabase, coverageQuery).catch(err => { console.error('[dashboard] vacant positions unavailable:', err); return [] }),
      // "My team": the CEO-style people table for this manager's own team (managers only; optional widget)
      profile.role === 'rep' ? Promise.resolve(null) : loadTeamPeople({ tenantId: tenantIdHome, viewerId: profile.id, role: profile.role, month: homeMonth }).catch(err => { console.error('[dashboard] my team unavailable:', err); return null }),
    ])

    return (
      <CommandCenterClient
        data={commandCenterData}
        userRole={profile.role}
        userProfileId={profile.id}
        userDivision={profile.division}
        userName={profile.name}
        cadenceSlot={<>
          {renderCadence(
            cadence,
            countsFromOverview(commandCenterData.teamAll, mine),
            // "My team" tab of the visits card: the reps' own numbers (managers only, when they have reps)
            profile.role !== 'rep' && commandCenterData.teamAll.some(r => r.role === 'rep') ? countsFromOverview(commandCenterData.teamAll) : undefined,
          )}
          <VacantPositionsCard positions={vacant} month={homeMonth} />
          {team && <TeamPeopleSection people={team.people} month={team.month} monthLabel={team.monthLabel} />}
        </>}
      />
    )
  }

  // ── CEO & ADMIN: Command Center (numbers by division and role) ──
  if (profile.role === 'ceo' || profile.role === 'admin') {
    const tenantIdCc = profile.tenant_id || DEFAULT_TENANT_ID
    const today = todayISTStr()
    const month = isMonthKey(searchParams.month) ? searchParams.month : today.slice(0, 7)
    const division = searchParams.division && searchParams.division !== 'ALL' ? searchParams.division : null
    const peopleRole = (['rep', 'area_manager', 'division_manager'] as const).find(r => r === searchParams.people) ?? 'rep'
    const toInt = (v: string | undefined) => Math.max(1, parseInt(v || '1', 10) || 1)
    const data = await loadCeoCommandCenter({ tenantId: tenantIdCc, month, division, todayIST: today, commitPage: toInt(searchParams.cpage) })
    return (
      <CeoCommandCenter
        data={data}
        todayIST={today}
        displayName={profile.name || 'Partner'}
        role={profile.role}
        peopleRole={peopleRole}
        peoplePage={toInt(searchParams.ppage)}
        initialCadence={searchParams.cadence === 'weekly' ? 'weekly' : 'monthly'}
      />
    )
  }

  // Fallback for any other edge roles
  return (
    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
      No dashboard view configured for this role.
    </div>
  )
}

