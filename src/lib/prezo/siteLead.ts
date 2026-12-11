// Pilot requests and visitor events from the standalone public website.
// Validated here so route handlers stay thin and rules can be tested cleanly.
import { z } from 'zod'

export const ROLES = ['Sales head', 'Manager', 'Field rep', 'Other'] as const
export const TEAM_SIZES = ['1-9 reps', '10-50 reps', '51-200 reps', '200+ reps'] as const
export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'pilot', 'won', 'archived'] as const
export const SITE_EVENT_TYPES = [
  'pageview',
  'section_view',
  'cta_click',
  'video_play',
  'deck_download',
  'login_click',
  'form_start',
  'form_submit',
] as const

const looksLikeContact = (v: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.replace(/\D/g, '').length >= 10

const optionalMeta = (max: number) => z.string().trim().max(max).optional()

export const SiteLead = z.object({
  name: z.string().trim().min(2).max(80),
  company: z.string().trim().min(2).max(120),
  role: z.enum(ROLES),
  team_size: z.enum(TEAM_SIZES),
  contact: z.string().trim().min(5).max(120).refine(looksLikeContact, 'Enter an email address or a phone number'),
  message: z.string().trim().max(500).optional(),
  consent: z.literal(true),
  /** Honeypot. People never see this field; bots fill it. */
  website: z.string().max(200).optional(),
  visitor_id: optionalMeta(80),
  utm_source: optionalMeta(120),
  utm_medium: optionalMeta(120),
  utm_campaign: optionalMeta(120),
  referrer: optionalMeta(300),
  landing_page: optionalMeta(300),
})
export type SiteLead = z.infer<typeof SiteLead>

export const SiteLeadUpdate = z.object({
  id: z.string().uuid(),
  status: z.enum(LEAD_STATUSES),
  notes: z.string().trim().max(1000).optional().nullable(),
})
export type SiteLeadUpdate = z.infer<typeof SiteLeadUpdate>

export const SiteEvent = z.object({
  visitor_id: z.string().trim().min(4).max(80),
  session_id: z.string().trim().min(4).max(80),
  event_type: z.enum(SITE_EVENT_TYPES),
  page_path: z.string().trim().min(1).max(200),
  section: optionalMeta(80),
  label: optionalMeta(120),
  referrer: optionalMeta(300),
  utm_source: optionalMeta(120),
  utm_medium: optionalMeta(120),
  utm_campaign: optionalMeta(120),
  utm_content: optionalMeta(120),
  utm_term: optionalMeta(120),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})
export type SiteEvent = z.infer<typeof SiteEvent>

/** At most `max` requests per key in `windowMs`. In memory per server instance: slows casual floods. */
export function makeThrottle(max: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>()
  return (key: string): boolean => {
    const t = now()
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return false
    }
    recent.push(t)
    hits.set(key, recent)
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.every((x) => t - x >= windowMs)) hits.delete(k)
    }
    return true
  }
}
