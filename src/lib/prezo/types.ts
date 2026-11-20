// Host-side types. They mirror the JSON contract of the Prezo AI service (services/prezo-ai/src/contract.ts)
// but share no code with it, so the service can be plugged into any host.
export type Language = 'en' | 'ta' | 'ml' | 'hi'
export type AngleType = 'academic' | 'personal' | 'local' | 'news' | 'moment'
export const ANGLE_TYPES: AngleType[] = ['academic', 'personal', 'local', 'news', 'moment']
export const ANGLE_LABEL: Record<AngleType, string> = {
  academic: 'Academic', personal: 'Personal', local: 'Local', news: 'News', moment: 'Their moment',
}

export interface Source { name: string; url?: string; kind: 'external' | 'visit_note' }

export interface Angle {
  type: AngleType
  /** The actual story or paper in one line. Older saved cards may not have it. */
  headline?: string
  spark: string
  know: string[]
  quick: string
  deeper: string
  bring_next_time: string
  source: Source
  sample?: boolean
  published?: string
  /** Search the same topic on Google Scholar and PubMed. */
  more_links?: { name: string; url: string }[]
  /** The same text in English, when the card language is not English. */
  en?: { headline: string; spark: string; know: string[]; quick: string; deeper: string; bring_next_time: string }
}

export interface ReadTheRoom { busy: string; relaxed: string; curious: string; low: string; /** English copy of the card summary (stored here to avoid a new column). */ why_en?: string }

export interface ServiceCard {
  doctor_id: string
  card_date: string
  spark_language: Language
  angles: Angle[]
  read_the_room: ReadTheRoom
  why: string
  why_en?: string
  meta: { mode: 'mock' | 'live'; model: string; prompt_version: string; tool_calls: number; warnings: string[] }
}

export interface StoredCard {
  id: string
  doctor_id: string
  rep_id: string
  card_date: string
  spark_language: Language
  angles: Angle[]
  read_the_room: ReadTheRoom | null
  why: string | null
  source_mode: 'live' | 'mock' | 'fallback'
  is_fallback: boolean
}

export interface ContextPack {
  viewer: { rep_id: string; language: Language; strengths: string[] }
  date: string
  doctors: DoctorContextOut[]
  angle_stats?: Record<string, { uses: number; engaged: number }>
}

export interface DoctorContextOut {
  doctor_id: string
  specialty: string
  age_band: 'younger' | 'mid' | 'senior' | 'unknown'
  locality: { area?: string; city?: string; notes?: string }
  interests: string[]
  workload?: 'high' | 'medium' | 'low'
  best_time?: string
  preferred_language: Language
  open_signals: { type: string; detail: string }[]
  last_notes: string[]
  recently_used_angles: AngleType[]
  doctor_name?: string
  institution?: string
  age_years?: number
  recent_products?: { name: string; category?: string }[]
  last_promise?: string
  behavior_notes?: string
}

export interface SignalOut { type: string; detail: string; confidence: number }

export interface RepRow {
  id: string; emp_code: string; name: string; status: string
  headquarters: string | null; division: string | null
  preferred_language: Language; languages: string[]; strengths: string[]
}

export interface PlanRow {
  doctor_id: string; name: string; specialty: string; area: string | null; city: string | null
  workload: 'high' | 'medium' | 'low' | null; best_time_window: string | null
  commitment_status: string; plan_status: string; sort_order: number
  has_card: boolean; open_signals: number
}

export interface DoctorRow {
  id: string; name: string; specialty: string; area: string | null; city: string | null
  dob: string | null; interests: string[]; workload: 'high' | 'medium' | 'low' | null
  best_time_window: string | null; preferred_language: Language; locality_notes: string | null; behavior_notes?: string | null
  clinic_name?: string | null
  commitment_status: string
}
