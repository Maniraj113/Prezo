import { z } from 'zod'

// Must match VisitReaction in src/types/database.ts and the values the UI sends.
const visitReactionSchema = z.enum(['interested', 'neutral', 'resistant'])

const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').nullable().optional()

/** Personal details captured during a visit (doctor engagement: wishes, behaviour) */
export const doctorPersonalUpdateSchema = z.object({
  dob: optionalDate,
  anniversary: optionalDate,
  behavior_notes: z.string().max(1000, 'Behaviour notes are too long').nullable().optional(),
})

export const logVisitSchema = z.object({
  doctor_id: z.string().uuid('Invalid doctor ID format'),
  rep_id: z.string().optional(),
  reaction: visitReactionSchema,
  products_pushed: z.array(z.string()).nullable().optional(),
  promises: z.string().nullable().optional(),
  next_action: z.string().nullable().optional(),
  personal_notes: z.string().nullable().optional(),
  follow_up_days: z.number().int().min(0).max(365),
  follow_up_time: z.string().nullable().optional(),
  visit_date: z.string().nullable().optional(),
  committed: z.boolean().optional(),
  commitment_status: z.enum(['committed', 'partially_committed', 'uncommitted']).nullable().optional(),
  committed_product_ids: z.array(z.string()).nullable().optional(),
  logged_by_role: z.enum(['rep', 'manager']).optional(),
  // Client-generated id so an offline-queued visit replayed after a lost
  // response is inserted exactly once (duplicate primary key = already saved).
  client_visit_id: z.string().uuid('Invalid client visit ID').optional(),
  // Only the personal fields the user changed in the visit form
  doctor_updates: doctorPersonalUpdateSchema.optional(),
})

export const updateVisitSchema = z.object({
  reaction: visitReactionSchema,
  products_pushed: z.array(z.string()).nullable().optional(),
  promises: z.string().nullable().optional(),
  next_action: z.string().nullable().optional(),
  personal_notes: z.string().nullable().optional(),
  visit_date: z.string(),
  committed: z.boolean().optional(),
  commitment_status: z.enum(['committed', 'partially_committed', 'uncommitted']).nullable().optional(),
  committed_product_ids: z.array(z.string()).nullable().optional(),
})
