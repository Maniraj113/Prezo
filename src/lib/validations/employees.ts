import { z } from 'zod'

export const userRoleSchema = z.enum([
  'ceo',
  'admin',
  'division_manager',
  'area_manager',
  'rep'
])

export const createEmployeeSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Invalid email address'),
  phone: z.string().nullable().optional(),
  headquarters: z.string().nullable().optional(),
  territory: z.string().nullable().optional(),
  role: userRoleSchema,
  employee_id: z.string().nullable().optional(),
  manager_id: z.string().uuid().nullable().optional(),
  manager_employee_id: z.string().nullable().optional(),
  division: z.string().min(1, 'Division is required'),
})

export const updateEmployeeSchema = createEmployeeSchema.partial()
