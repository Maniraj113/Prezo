import { z } from 'zod'

export const stockistReportEntrySchema = z.object({
  product_name: z.string().min(1),
  category: z.string().default('General'),
  nrv: z.number().nonnegative(),
  sec_qty: z.number().int().nonnegative(),
  fo_qty: z.number().int().nonnegative(),
})

export const submitReportPayloadSchema = z.object({
  division: z.string().min(1, 'Division is required'),
  headquarters: z.string().min(1, 'Headquarters is required'),
  stockist_name: z.string().min(1, 'Stockist name is required'),
  month_year: z.string().regex(/^\d{4}-\d{2}$/, 'Format must be YYYY-MM'),
  entries: z.array(stockistReportEntrySchema).min(1, 'At least one product entry required'),
  notes: z.string().optional(),
  doctor_id: z.string().uuid().optional(),
  pharmacy_name: z.string().optional(),
  rep_id: z.string().uuid().optional(),
})

export const addNewStockistSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  headquarters: z.string().min(1, 'Headquarters is required'),
  division: z.string().min(1, 'Division is required'),
  contact_person: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
})
