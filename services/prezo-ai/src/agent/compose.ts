import { z } from 'zod'
import { AngleText, AngleType, type DoctorContext, type Language, type ViewerContext } from '../contract.js'
import type { Evidence } from './types.js'

export const ComposeOut = z.object({
  why: z.string().max(500).optional(),
  why_en: z.string().max(500).optional(),
  angles: z.array(z.object({
    type: AngleType,
    evidence_id: z.string(),
    headline: z.string().min(1).max(500),
    spark: z.string().min(1).max(500),
    know: z.array(z.string().min(1).max(500)).min(1).max(4),
    quick: z.string().min(1).max(500),
    deeper: z.string().min(1).max(800),
    bring_next_time: z.string().min(1).max(500),
    en: AngleText.optional(),
    relevance: z.object({ score: z.number().int().min(0).max(3), reason: z.string().max(300) }).optional(),
  })).min(1).max(5),
})
export type ComposeOut = z.infer<typeof ComposeOut>

export interface ComposeInput {
  /** Today's date (YYYY-MM-DD). */
  today: string
  /** How to approach this doctor, from the research brief. */
  persona?: string
  /** Who the doctor is, from public professional sources. */
  profile?: string
  viewer: ViewerContext
  doctor: DoctorContext
  language: Language
  guessed_interests: boolean
  /** Where the interests came from: the doctor, their public profile, or an age-band guess. */
  interest_source?: string
  wanted: z.infer<typeof AngleType>[]
  evidence: Evidence[]
  why_hint: string
  previous_errors?: string[]
}
