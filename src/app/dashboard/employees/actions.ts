'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import type { Database, Employee, UserRole } from '@/types/database'
import { trackEventServer, logApiMetricServer } from '@/lib/analytics-server'
import { requireActor } from '@/lib/withAuth'
import { createEmployeeSchema, updateEmployeeSchema } from '@/lib/validations/employees'
import { formatZodError } from '@/lib/validations'

export async function getEmployeesAction() {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error, data: [] }
  }
  const { actor } = auth

  const supabase = await createClient()
  // Lean projection law: explicit columns, no blob fields
  let query = supabase
    .from('employees')
    .select('id, employee_id, name, email, phone, role, headquarters, division, manager_id, manager_employee_id, status, created_at')
    .order('name')

  if (actor.tenantId) {
    query = query.eq('tenant_id', actor.tenantId)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching employees:', error)
    logApiMetricServer('/api/employees/list', 'GET', 500, 120, null, null, error.message).catch(() => {})
    return { success: false, error: error.message, data: [] }
  }
  return { success: true, data: (data || []).map(e => ({ ...e, territory: (e as any).headquarters })) as Employee[] }
}

export async function createEmployeeAction(rawInput: {
  name: string
  email: string
  phone: string | null
  headquarters?: string | null
  territory?: string | null
  role: UserRole
  employee_id: string | null
  manager_id: string | null
  manager_employee_id: string | null
  division: string
}) {
  // SEC-03: Restrict employee creation exclusively to CEO and Admin
  const auth = await requireActor({ roles: ['admin', 'ceo'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  // Validate input with Zod
  const parseResult = createEmployeeSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const supabase = await createClient()
  const hq = data.headquarters || data.territory || null
  const payload = {
    name: data.name,
    email: data.email.trim().toLowerCase(),
    phone: data.phone || null,
    headquarters: hq,
    role: data.role,
    employee_id: data.employee_id || null,
    manager_id: data.manager_id || null,
    manager_employee_id: data.manager_employee_id || null,
    division: data.division,
    tenant_id: actor.tenantId,
    id: crypto.randomUUID(),
    auth_user_id: null
  }

  const { error } = await supabase
    .from('employees')
    .insert([payload])

  if (error) {
    console.error('Error creating employee:', error)
    logApiMetricServer('/api/employees/create', 'POST', 500, 150, null, null, error.message).catch(() => {})
    return { success: false, error: error.message }
  }

  trackEventServer('Created Employee Account', payload.id, data.role, { name: data.name, division: data.division }, '/dashboard/employees').catch(() => {})
  logApiMetricServer('/api/employees/create', 'POST', 200, 100, payload.id, data.role).catch(() => {})

  revalidatePath('/dashboard/employees')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function updateEmployeeAction(id: string, rawInput: {
  name: string
  email: string
  phone: string | null
  headquarters?: string | null
  territory?: string | null
  role: UserRole
  employee_id: string | null
  manager_id: string | null
  manager_employee_id: string | null
  division: string
}) {
  // SEC-03: Restrict employee modification exclusively to CEO and Admin
  const auth = await requireActor({ roles: ['admin', 'ceo'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  // Validate input with Zod
  const parseResult = updateEmployeeSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const updatePayload: Database['public']['Tables']['employees']['Update'] = { ...data }
  if (data.email) {
    updatePayload.email = data.email.trim().toLowerCase()
  }
  if (data.headquarters !== undefined || data.territory !== undefined) {
    updatePayload.headquarters = data.headquarters !== undefined ? data.headquarters : data.territory
    delete updatePayload.territory
  }

  const supabase = await createClient()

  let updateQuery = supabase
    .from('employees')
    .update(updatePayload)
    .eq('id', id)

  if (actor.tenantId) {
    updateQuery = updateQuery.eq('tenant_id', actor.tenantId)
  }

  const { error } = await updateQuery

  if (error) {
    console.error('Error updating employee:', error)
    logApiMetricServer('/api/employees/update', 'POST', 500, 140, id, data.role, error.message).catch(() => {})
    return { success: false, error: error.message }
  }

  trackEventServer('Updated Employee Profile', id, data.role, { name: data.name, division: data.division }, '/dashboard/employees').catch(() => {})
  logApiMetricServer('/api/employees/update', 'POST', 200, 95, id, data.role).catch(() => {})

  revalidatePath('/dashboard/employees')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function toggleEmployeeStatusAction(employeeId: string, targetStatus: 'active' | 'inactive') {
  const auth = await requireActor({ roles: ['admin', 'ceo'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const callerRole = actor.role
  const supabase = await createClient()

  let empQuery = supabase
    .from('employees')
    .select('id, name, auth_user_id')
    .eq('id', employeeId)

  if (actor.tenantId) {
    empQuery = empQuery.eq('tenant_id', actor.tenantId)
  }

  const { data: employee } = await empQuery.single()

  if (!employee) return { success: false, error: 'Employee record not found.' }

  let statusUpdateQuery = supabase
    .from('employees')
    .update({ status: targetStatus })
    .eq('id', employeeId)

  if (actor.tenantId) {
    statusUpdateQuery = statusUpdateQuery.eq('tenant_id', actor.tenantId)
  }

  const { error: updateError } = await statusUpdateQuery

  if (updateError) {
    console.error('Error toggling employee status:', updateError)
    logApiMetricServer('/api/employees/toggle-status', 'POST', 500, 160, employeeId, callerRole, updateError.message).catch(() => {})
    return { success: false, error: updateError.message }
  }

  if (employee.auth_user_id) {
    try {
      const { createAdminClient } = await import('@/lib/supabase/server')
      const adminSupabase = createAdminClient()
      if (adminSupabase?.auth?.admin) {
        if (targetStatus === 'inactive') {
          await adminSupabase.auth.admin.updateUserById(employee.auth_user_id, {
            ban_duration: '876000h'
          })
        } else {
          await adminSupabase.auth.admin.updateUserById(employee.auth_user_id, {
            ban_duration: '0h'
          })
        }
      }
    } catch (authErr) {
      console.warn('Auth admin ban update skipped or failed:', authErr)
    }
  }

  trackEventServer(targetStatus === 'inactive' ? 'Offboarded Employee' : 'Re-onboarded Employee', employeeId, callerRole, { name: employee.name }, '/dashboard/employees').catch(() => {})
  logApiMetricServer('/api/employees/toggle-status', 'POST', 200, 110, employeeId, callerRole).catch(() => {})

  revalidatePath('/dashboard/employees')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')

  return { success: true }
}
