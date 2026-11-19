import { z } from 'zod'

// Accept standard 32-hex UUIDs (with hyphens) matching PostgreSQL uuid type format (e.g. seeded Beta products a1000001-0000-0000-0000-000000000016)
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const logSalesSchema = z.object({
  doctor_id: z.string().regex(uuidRegex, 'Invalid doctor ID format'),
  rep_id: z.string().optional(),
  pharmacy_name: z.string().min(1, 'Pharmacy name is required'),
  product_id: z.string().regex(uuidRegex, 'Invalid product ID format'),
  quantity: z.number().int().positive('Quantity must be greater than 0'),
  log_date: z.string().nullable().optional(),
})

export const batchSalesItemSchema = z.object({
  product_id: z.string().regex(uuidRegex, 'Invalid product ID format'),
  quantity: z.number().int().positive('Quantity must be positive'),
})

export const logBatchSalesSchema = z.object({
  doctor_id: z.string().regex(uuidRegex, 'Invalid doctor ID format'),
  rep_id: z.string().optional(),
  pharmacy_name: z.string().min(1, 'Pharmacy name is required'),
  // Pharmacy details and the interaction at the counter (optional)
  pharmacy_area: z.string().max(120, 'Pharmacy area is too long').nullable().optional(),
  pharmacy_contact: z.string().max(60, 'Pharmacy contact is too long').nullable().optional(),
  interaction_notes: z.string().max(1000, 'Interaction notes are too long').nullable().optional(),
  log_date: z.string().nullable().optional(),
  items: z.array(batchSalesItemSchema).min(1, 'At least one product item is required'),
})

export const updateSalesLogSchema = z.object({
  id: z.string().regex(uuidRegex, 'Invalid sales record ID'),
  quantity: z.number().int().positive('Quantity must be greater than 0'),
  pharmacy_name: z.string().trim().min(1, 'Pharmacy name is required').max(160, 'Pharmacy name is too long'),
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
})
