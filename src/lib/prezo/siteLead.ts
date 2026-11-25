// A pilot request from the public website. Validated here so the route stays thin and the rules can be tested.
import { z } from 'zod'

export const ROLES = ['Sales head', 'Manager', 'Field rep', 'Other'] as const
export const TEAM_SIZES = ['1-9 reps', '10-50 reps', '51-200 reps', '200+ reps'] as const

const looksLikeContact = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.replace(/\D/g, '').length >= 10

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
})
export type SiteLead = z.infer<typeof SiteLead>

/** At most `max` requests per key in `windowMs`. In memory, so it is per server instance: it only slows a casual flood. */
export function makeThrottle(max: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>()
  return (key: string): boolean => {
    const t = now()
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs)
    if (recent.length >= max) { hits.set(key, recent); return false }
    recent.push(t); hits.set(key, recent)
    if (hits.size > 5000) for (const [k, v] of hits) if (v.every((x) => t - x >= windowMs)) hits.delete(k)
    return true
  }
}
