// src/app/signup/actions.ts
// Signup runs before the user has a session, so the employee check happens on
// the server with the service role. The browser never reads the employees table
// (row level security blocks signed-out access to it).
'use server'

import { createAdminClient } from '@/lib/supabase/server'

export async function lookupEmployeeForSignupAction(employeeId: string): Promise<{
  success: boolean
  name?: string
  error?: string
}> {
  const code = (employeeId || '').trim().toUpperCase()
  if (!code) {
    return { success: false, error: 'Please enter your Employee ID.' }
  }

  const admin = createAdminClient()
  const { data: employee, error } = await admin
    .from('employees')
    .select('name')
    .eq('employee_id', code)
    .eq('status', 'active')
    .maybeSingle()

  if (error) {
    console.error('[lookupEmployeeForSignupAction] Query error:', error.message)
    return { success: false, error: 'Database check failed. Please try again.' }
  }
  if (!employee) {
    return { success: false, error: 'Employee ID not found. Please contact your manager.' }
  }

  // Only the display name leaves the server
  return { success: true, name: employee.name }
}
