import { z } from 'zod'
import { doctorNameBody } from '@/lib/doctorName'

const NAME_TOO_SHORT = 'Doctor name must be at least 2 characters'

export const updateDoctorSchema = z.object({
  name: z.string().refine(v => doctorNameBody(v).length >= 2, NAME_TOO_SHORT).optional(),
  assigned_rep_id: z.string().uuid().nullable().optional(),
  dob: z.string().nullable().optional(),
  anniversary: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  specialty: z.string().nullable().optional(),
  clinic_name: z.string().nullable().optional(),
  clinic_address: z.string().max(300).nullable().optional(),
  registration_no: z.string().max(40).nullable().optional(),
  area: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  behavior_notes: z.string().nullable().optional(),
  follow_up_date: z.string().nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  planned_by_role: z.string().nullable().optional(),
  converted_date: z.string().nullable().optional(),
  classification: z.enum(['focus', 'core', 'non_prescriber']).nullable().optional(),
})

export const onboardDoctorSchema = z.object({
  name: z.string().refine(v => doctorNameBody(v).length >= 2, NAME_TOO_SHORT),
  specialty: z.string().nullable().optional(),
  clinic_name: z.string().nullable().optional(),
  clinic_address: z.string().max(300).nullable().optional(),
  registration_no: z.string().max(40).nullable().optional(),
  area: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  interests: z.array(z.string()).optional(),
  behavior_notes: z.string().nullable().optional(),
  assigned_rep_id: z.string().uuid().nullable().optional(),
  dob: z.string().nullable().optional(),
  anniversary: z.string().nullable().optional(),
  division: z.string().min(1, 'Division is required'),
  converted_date: z.string().nullable().optional(),
  classification: z.enum(['focus', 'core', 'non_prescriber']).nullable().optional(),
})
