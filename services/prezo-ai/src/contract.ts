// The public contract of the Prezo AI service. Hosts depend on this JSON shape only, never on service code.
// Facts about doctors go in as a "context pack" (no names, phones or addresses). Cards come out.
import { z } from 'zod'

export const Language = z.enum(['en', 'ta', 'ml', 'hi'])
export type Language = z.infer<typeof Language>

export const AngleType = z.enum(['academic', 'personal', 'local', 'news', 'moment'])
export type AngleType = z.infer<typeof AngleType>
export const ANGLE_TYPES = AngleType.options

export const AgeBand = z.enum(['younger', 'mid', 'senior', 'unknown'])
export type AgeBand = z.infer<typeof AgeBand>

export const Workload = z.enum(['high', 'medium', 'low'])
export type Workload = z.infer<typeof Workload>

export const SignalIn = z.object({ type: z.string().max(40), detail: z.string().max(300) })

export const DoctorContext = z.object({
  doctor_id: z.string().min(1).max(64),
  /** Public professional name, only when the host chooses to share it. Lets the AI research who the doctor is. */
  doctor_name: z.string().max(100).optional(),
  /** Hospital or clinic the doctor works at. */
  institution: z.string().max(120).optional(),
  specialty: z.string().min(1).max(60),
  age_band: AgeBand.default('unknown'),
  /** Approximate age in years, from the date of birth. Years in practice is roughly age minus 25. */
  age_years: z.number().int().min(20).max(100).optional(),
  locality: z.object({
    area: z.string().max(80).optional(),
    city: z.string().max(80).optional(),
    notes: z.string().max(300).optional(),
  }).default({}),
  interests: z.array(z.string().max(40)).max(10).default([]),
  workload: Workload.optional(),
  best_time: z.string().max(20).optional(),
  preferred_language: Language.default('en'),
  open_signals: z.array(SignalIn).max(10).default([]),
  last_notes: z.array(z.string().max(500)).max(5).default([]),
  recently_used_angles: z.array(AngleType).default([]),
  /** Therapy areas of the products the rep discussed on recent visits (for example "Vitamin D", "ORS"). Used to pick a relevant paper topic. */
  recent_products: z.array(z.object({ name: z.string().max(80), category: z.string().max(60).optional() })).max(8).default([]),
  /** What the doctor promised last time, if anything. */
  last_promise: z.string().max(300).optional(),
  /** How the doctor likes to be approached (for example prefers short visits). */
  behavior_notes: z.string().max(300).optional(),
})
export type DoctorContext = z.infer<typeof DoctorContext>

export const ViewerContext = z.object({
  rep_id: z.string().min(1).max(64),
  language: Language.default('en'),
  strengths: z.array(z.string().max(40)).max(12).default([]),
})
export type ViewerContext = z.infer<typeof ViewerContext>

export const AngleStat = z.object({ uses: z.number().int().min(0), engaged: z.number().int().min(0) })
export type AngleStat = z.infer<typeof AngleStat>

export const ContextPack = z.object({
  viewer: ViewerContext,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  doctors: z.array(DoctorContext).min(1).max(20),
  /** Optional learning-loop input supplied by the host: how often each angle type was used and engaged. */
  angle_stats: z.record(z.string(), AngleStat).optional(),
})
export type ContextPack = z.infer<typeof ContextPack>

export const Source = z.object({
  name: z.string().min(1),
  url: z.string().url().optional(),
  kind: z.enum(['external', 'visit_note']).default('external'),
})
export type Source = z.infer<typeof Source>

/** The same card text in English. Present when the rep's language is not English, so the rep can switch. */
export const AngleText = z.object({
  headline: z.string().min(1).max(500),
  spark: z.string().min(1).max(500),
  know: z.array(z.string().min(1).max(500)).min(1).max(4),
  quick: z.string().min(1).max(500),
  deeper: z.string().min(1).max(800),
  bring_next_time: z.string().min(1).max(500),
})
export type AngleText = z.infer<typeof AngleText>

export const Angle = z.object({
  /** The writer's own rating of how specifically this angle relates to this doctor: 0 unrelated to 3 directly about their field, place or interest. */
  relevance: z.object({ score: z.number().int().min(0).max(3), reason: z.string().max(300) }).optional(),
  /** Extra places to read more, for example a Google Scholar or PubMed search for the same topic. */
  more_links: z.array(z.object({ name: z.string().max(60), url: z.string().url() })).max(3).optional(),
  /** English version of the text fields (only when the card language is not English). */
  en: AngleText.optional(),
  type: AngleType,
  /** The actual item in one line: what happened, or the paper's title. Never a question. */
  headline: z.string().min(1).max(500),
  /** The line the rep says to open the conversation. It mentions the specific item. */
  spark: z.string().min(1).max(500),
  know: z.array(z.string().min(1).max(500)).min(1).max(4),
  quick: z.string().min(1).max(500),
  deeper: z.string().min(1).max(800),
  bring_next_time: z.string().min(1).max(500),
  source: Source,
  sample: z.boolean().optional(),
  published: z.string().optional(),
})
export type Angle = z.infer<typeof Angle>

export const ReadTheRoom = z.object({
  busy: z.string(), relaxed: z.string(), curious: z.string(), low: z.string(),
})
export type ReadTheRoom = z.infer<typeof ReadTheRoom>

export const CardMeta = z.object({
  mode: z.enum(['mock', 'live']),
  model: z.string(),
  prompt_version: z.string(),
  tool_calls: z.number().int(),
  warnings: z.array(z.string()),
})

export const Card = z.object({
  doctor_id: z.string(),
  card_date: z.string(),
  spark_language: Language,
  angles: z.array(Angle).min(3).max(5),
  read_the_room: ReadTheRoom,
  why: z.string(),
  /** English version of `why`, when the card language is not English. */
  why_en: z.string().optional(),
  meta: CardMeta,
})
export type Card = z.infer<typeof Card>

export const GenerateResponse = z.object({
  cards: z.array(Card),
  failures: z.array(z.object({ doctor_id: z.string(), reason: z.string() })),
  meta: z.object({ mode: z.enum(['mock', 'live']), model: z.string(), duration_ms: z.number() }),
})
export type GenerateResponse = z.infer<typeof GenerateResponse>

export const SIGNAL_TYPES = ['new_clinic', 'expansion', 'conference', 'birthday', 'family_event', 'interest', 'concern', 'other'] as const
export const SignalType = z.enum(SIGNAL_TYPES)

export const SignalsRequest = z.object({
  note: z.string().min(1).max(2000),
  language: Language.optional(),
  doctor: z.object({ specialty: z.string().max(60).optional(), age_band: AgeBand.optional() }).optional(),
})
export type SignalsRequest = z.infer<typeof SignalsRequest>

export const SignalOut = z.object({
  type: SignalType,
  detail: z.string().max(300),
  confidence: z.number().min(0).max(1),
})
export type SignalOut = z.infer<typeof SignalOut>

export const SignalsResponse = z.object({
  signals: z.array(SignalOut),
  meta: z.object({ mode: z.enum(['mock', 'live']), model: z.string() }),
})
export type SignalsResponse = z.infer<typeof SignalsResponse>

// ---- Voice log: the rep speaks the visit; the model returns a filled-in visit for the rep to confirm ----
export const VoiceRequest = z.object({
  audio_base64: z.string().min(100).max(7_000_000),
  mime: z.enum(['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/aac', 'audio/ogg', 'audio/flac']).default('audio/wav'),
  language: Language.optional(),
  /** Product names the rep can pick from, so the model uses exact names. */
  products: z.array(z.string().max(80)).max(80).default([]),
})
export type VoiceRequest = z.infer<typeof VoiceRequest>

export const VoiceOut = z.object({
  transcript: z.string().max(4000),
  /** One or two sentences, English, no names or phone numbers. */
  note: z.string().max(600),
  products_pushed: z.array(z.string().max(80)).max(10).default([]),
  response: z.enum(['interested', 'neutral', 'resistant']).nullable().default(null),
  promise: z.string().max(300).nullable().default(null),
  next_action: z.string().max(300).nullable().default(null),
  follow_up_days: z.number().int().min(0).max(120).nullable().default(null),
  signals: z.array(SignalOut).max(8).default([]),
})
export type VoiceOut = z.infer<typeof VoiceOut>

export const VoiceResponse = VoiceOut.extend({ meta: z.object({ mode: z.enum(['mock', 'live']), model: z.string() }) })
export type VoiceResponse = z.infer<typeof VoiceResponse>

// ---- Speech: text in, a playable WAV out ----
export const SpeechRequest = z.object({
  text: z.string().min(1).max(1800),
  language: Language.optional(),
})
export type SpeechRequest = z.infer<typeof SpeechRequest>

// ---- Relevance judge: an independent check of a finished card (used by the evaluation) ----
export const JudgeRequest = z.object({
  doctor: DoctorContext,
  items: z.array(z.object({ type: z.string().max(20), headline: z.string().max(500), facts: z.array(z.string().max(500)).max(6).default([]) })).min(1).max(8),
})
export type JudgeRequest = z.infer<typeof JudgeRequest>
export const JudgeOut = z.object({
  verdicts: z.array(z.object({ type: z.string().max(20), score: z.number().int().min(0).max(3), reason: z.string().max(240) })),
})
export type JudgeOut = z.infer<typeof JudgeOut>

// ---- Live voice: a short-lived, single-use token so the rep's browser can talk to Gemini Live directly. The API key never leaves this service. ----
export const LiveTokenResponse = z.object({
  /** Looks like "auth_tokens/...". The browser uses it in place of an API key, once, for one conversation. */
  token: z.string().min(1),
  model: z.string().min(1),
  /** When the conversation must end (ISO time). */
  expires_at: z.string(),
  /** The token must be used to start a conversation before this time (ISO time). */
  start_by: z.string(),
  meta: z.object({ mode: z.enum(['mock', 'live']), model: z.string() }),
})
export type LiveTokenResponse = z.infer<typeof LiveTokenResponse>
