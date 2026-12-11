import { q } from '@/lib/prezo/db'
import { getLeadNotificationConfig } from '@/lib/prezo/leadNotify'

export type SiteLeadRow = {
  id: string
  created_at: string
  name: string
  company: string
  role: string
  team_size: string
  contact: string
  message: string | null
  source: string
  status: string
  notes: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  referrer: string | null
  landing_page: string | null
}

export type SourceBreakdownRow = {
  source: string
  visitors: number
  pageviews: number
  leads: number
}

export type ActionBreakdownRow = {
  event_type: string
  label: string
  count: number
}

export type DailyTrafficRow = {
  day: string
  visitors: number
  pageviews: number
  leads: number
}

export type SiteTrackingDashboardData = {
  days: number
  setupNeeded: boolean
  notifications: {
    emailConfigured: boolean
    webhookConfigured: boolean
    emailTo: string | null
  }
  summary: {
    uniqueVisitors: number
    pageviews: number
    ctaClicks: number
    videoPlays: number
    deckDownloads: number
    totalLeads: number
    conversionRate: number
  }
  leads: SiteLeadRow[]
  sources: SourceBreakdownRow[]
  actions: ActionBreakdownRow[]
  daily: DailyTrafficRow[]
}

const isMissingTableOrColumn = (err: unknown): boolean => {
  const code = (err as { code?: string })?.code
  return code === '42P01' || code === '42703'
}

export async function getSiteTrackingData(days = 30): Promise<SiteTrackingDashboardData> {
  const safeDays = [1, 7, 30, 90].includes(days) ? days : 30

  const empty: SiteTrackingDashboardData = {
    days: safeDays,
    setupNeeded: false,
    notifications: getLeadNotificationConfig(),
    summary: {
      uniqueVisitors: 0,
      pageviews: 0,
      ctaClicks: 0,
      videoPlays: 0,
      deckDownloads: 0,
      totalLeads: 0,
      conversionRate: 0,
    },
    leads: [],
    sources: [],
    actions: [],
    daily: [],
  }

  let leads: SiteLeadRow[] = []
  let eventsAvailable = true

  try {
    leads = await q<SiteLeadRow>(
      `SELECT id, created_at::text, name, company, role, team_size, contact, message, source,
              COALESCE(status, 'new') AS status, notes, utm_source, utm_medium, utm_campaign, referrer, landing_page
       FROM site_leads
       ORDER BY created_at DESC
       LIMIT 200`
    )
  } catch (err) {
    if (isMissingTableOrColumn(err)) {
      // Try legacy 07_site_leads schema before flagging setupNeeded
      try {
        const basic = await q<Omit<SiteLeadRow, 'status' | 'notes' | 'utm_source' | 'utm_medium' | 'utm_campaign' | 'referrer' | 'landing_page'>>(
          `SELECT id, created_at::text, name, company, role, team_size, contact, message, source
           FROM site_leads
           ORDER BY created_at DESC
           LIMIT 200`
        )
        leads = basic.map((r) => ({
          ...r,
          status: 'new',
          notes: null,
          utm_source: null,
          utm_medium: null,
          utm_campaign: null,
          referrer: null,
          landing_page: null,
        }))
        empty.setupNeeded = true
      } catch {
        return { ...empty, setupNeeded: true }
      }
    } else {
      throw err
    }
  }

  let summaryRows: Array<{
    unique_visitors: string
    pageviews: string
    cta_clicks: string
    video_plays: string
    deck_downloads: string
  }> = []
  let sourceRows: Array<{ source: string; visitors: string; pageviews: string }> = []
  let actionRows: Array<{ event_type: string; label: string; count: string }> = []
  let dailyRows: Array<{ day: string; visitors: string; pageviews: string }> = []

  try {
    ;[summaryRows, sourceRows, actionRows, dailyRows] = await Promise.all([
      q<{
        unique_visitors: string
        pageviews: string
        cta_clicks: string
        video_plays: string
        deck_downloads: string
      }>(
        `SELECT
           COUNT(DISTINCT visitor_id)::text AS unique_visitors,
           COUNT(*) FILTER (WHERE event_type = 'pageview')::text AS pageviews,
           COUNT(*) FILTER (WHERE event_type IN ('cta_click', 'login_click'))::text AS cta_clicks,
           COUNT(*) FILTER (WHERE event_type = 'video_play')::text AS video_plays,
           COUNT(*) FILTER (WHERE event_type = 'deck_download')::text AS deck_downloads
         FROM site_events
         WHERE created_at >= now() - make_interval(days => $1)`,
        [safeDays]
      ),
      q<{ source: string; visitors: string; pageviews: string }>(
        `SELECT
           COALESCE(NULLIF(utm_source, ''), NULLIF(referrer, ''), 'direct') AS source,
           COUNT(DISTINCT visitor_id)::text AS visitors,
           COUNT(*) FILTER (WHERE event_type = 'pageview')::text AS pageviews
         FROM site_events
         WHERE created_at >= now() - make_interval(days => $1)
         GROUP BY 1
         ORDER BY COUNT(DISTINCT visitor_id) DESC
         LIMIT 10`,
        [safeDays]
      ),
      q<{ event_type: string; label: string; count: string }>(
        `SELECT
           event_type,
           COALESCE(NULLIF(label, ''), NULLIF(section, ''), event_type) AS label,
           COUNT(*)::text AS count
         FROM site_events
         WHERE created_at >= now() - make_interval(days => $1)
           AND event_type <> 'pageview'
         GROUP BY 1, 2
         ORDER BY COUNT(*) DESC
         LIMIT 12`,
        [safeDays]
      ),
      q<{ day: string; visitors: string; pageviews: string }>(
        `SELECT
           to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
           COUNT(DISTINCT visitor_id)::text AS visitors,
           COUNT(*) FILTER (WHERE event_type = 'pageview')::text AS pageviews
         FROM site_events
         WHERE created_at >= now() - make_interval(days => $1)
         GROUP BY 1
         ORDER BY 1 DESC
         LIMIT 14`,
        [safeDays]
      ),
    ])
  } catch (err) {
    if (isMissingTableOrColumn(err)) {
      eventsAvailable = false
    } else {
      throw err
    }
  }

  const s = summaryRows[0]
  const uniqueVisitors = Number(s?.unique_visitors || 0)
  const pageviews = Number(s?.pageviews || 0)
  const cutoff = Date.now() - safeDays * 24 * 60 * 60 * 1000
  const recentLeads = leads.filter((l) => new Date(l.created_at).getTime() >= cutoff)

  const leadsBySource = new Map<string, number>()
  const leadsByDay = new Map<string, number>()
  for (const lead of recentLeads) {
    const src = lead.utm_source || lead.referrer || 'direct'
    leadsBySource.set(src, (leadsBySource.get(src) || 0) + 1)
    const day = lead.created_at.slice(0, 10)
    leadsByDay.set(day, (leadsByDay.get(day) || 0) + 1)
  }

  const sources: SourceBreakdownRow[] = sourceRows.map((r) => ({
    source: r.source,
    visitors: Number(r.visitors || 0),
    pageviews: Number(r.pageviews || 0),
    leads: leadsBySource.get(r.source) || 0,
  }))

  const daily: DailyTrafficRow[] = dailyRows.map((r) => ({
    day: r.day,
    visitors: Number(r.visitors || 0),
    pageviews: Number(r.pageviews || 0),
    leads: leadsByDay.get(r.day) || 0,
  }))

  return {
    days: safeDays,
    setupNeeded: empty.setupNeeded || !eventsAvailable,
    notifications: empty.notifications,
    summary: {
      uniqueVisitors,
      pageviews,
      ctaClicks: Number(s?.cta_clicks || 0),
      videoPlays: Number(s?.video_plays || 0),
      deckDownloads: Number(s?.deck_downloads || 0),
      totalLeads: leads.length,
      conversionRate: uniqueVisitors > 0 ? Number(((recentLeads.length / uniqueVisitors) * 100).toFixed(1)) : 0,
    },
    leads,
    sources,
    actions: actionRows.map((a) => ({
      event_type: a.event_type,
      label: a.label,
      count: Number(a.count || 0),
    })),
    daily,
  }
}
