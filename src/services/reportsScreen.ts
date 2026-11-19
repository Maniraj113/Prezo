// src/services/reportsScreen.ts
// =============================================================================
// Executive Reports.
//   Work details tab:  loaded by its own server action (workDetailsActions.ts), month by month.
//   Missing tab:       rpt_missing_details -> one row per rep (small); the doctor list of a rep is
//                      loaded only when its drill-down is opened.
// =============================================================================

import type { MissingDetailsReport } from '@/services/reportsService'
import { getDateRangeForTimeframe } from '@/services/reportsService'
import { istDayEnd, istDayStart } from '@/lib/dates'
import { callRpc } from '@/services/screenData'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- typed and untyped Supabase clients both call rpc()
type RpcClient = { rpc: (...args: any[]) => any }

export const REPORT_PAGE_SIZE = 10
export type ReportTabId = 'work_details' | 'missing_details'

export type ReportsParams = {
  division: string
  timeframe: string
  tab: ReportTabId
  mgr: string
  rep: string
  terr: string
  page: number
}

export type MissingRow = MissingDetailsReport & { repId: string; missingCount: number }

export type ReportsScreen = {
  params: ReportsParams
  total: number
  /** Missing tab: every matching rep (small) and the visible page */
  missingAll: MissingRow[]
  missingRows: MissingRow[]
  filters: { managers: string[]; reps: string[]; territories: string[] }
}

const TABS: ReportTabId[] = ['work_details', 'missing_details']

export function parseReportsParams(sp: Record<string, string | undefined>): ReportsParams {
  const cut = (v: string | undefined) => (v && v.length <= 120 ? v : 'ALL')
  return {
    division: cut(sp.division),
    timeframe: sp.timeframe && sp.timeframe.length <= 20 ? sp.timeframe : 'all',
    tab: TABS.includes(sp.tab as ReportTabId) ? (sp.tab as ReportTabId) : 'work_details',
    mgr: cut(sp.mgr),
    rep: cut(sp.rep),
    terr: cut(sp.terr),
    page: Math.max(1, parseInt(sp.page || '1', 10) || 1),
  }
}

/** Timeframe as IST timestamps (visits) and dates (sales); nulls = all time */
export function timeframeWindow(timeframe: string) {
  const { startDate, endDate } = getDateRangeForTimeframe(timeframe)
  return {
    startISO: startDate ? istDayStart(startDate) : null,
    endISO: endDate ? istDayEnd(endDate) : null,
    startDate, endDate,
  }
}

const v = (x: string) => (x && x !== 'ALL' ? x : null)
const sorted = (xs: (string | null | undefined)[]) => Array.from(new Set(xs.filter((x): x is string => Boolean(x)))).sort()

export async function loadReportsScreen(supabase: RpcClient, tenantId: string, p: ReportsParams): Promise<ReportsScreen> {
  // Work details loads itself; nothing to fetch here for that tab
  if (p.tab !== 'missing_details') {
    return { params: p, total: 0, missingAll: [], missingRows: [], filters: { managers: [], reps: [], territories: [] } }
  }
  const all = (await callRpc<MissingRow[]>(supabase, 'rpt_missing_details', { p_tenant_id: tenantId, p_division: v(p.division) })) || []

  // About one row per rep, so its manager / rep / HQ filters run here on the server
  const missingAll = all.filter(r =>
    (!v(p.mgr) || r.areaManagerName === p.mgr) && (!v(p.rep) || r.repName === p.rep) && (!v(p.terr) || r.headquarters === p.terr || r.territory === p.terr))

  return {
    params: p,
    total: missingAll.length,
    missingAll,
    missingRows: missingAll.slice((p.page - 1) * REPORT_PAGE_SIZE, p.page * REPORT_PAGE_SIZE),
    filters: {
      managers: sorted(all.map(r => r.areaManagerName)),
      reps: sorted(all.map(r => r.repName)),
      territories: sorted(all.map(r => r.headquarters || r.territory)),
    },
  }
}
