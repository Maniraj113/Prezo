// src/app/login/actions.ts
// =============================================================================
// Login Server Actions
// SEC-01 FIX: Removed setSessionCookie and setPilotSession.
// Authentication is now EXCLUSIVELY handled by Supabase Auth OTP flow.
// The only remaining action clears the legacy cookie for migration safety.
// =============================================================================
'use server'

import { cookies } from 'next/headers'
import { DEV_AUTH_COOKIE_NAME } from '@/lib/dev-auth'

/**
 * Clears the legacy meu_amor_session_id cookie and dev session cookie.
 */
export async function clearLegacyCookie() {
  const cookieStore = await cookies()
  cookieStore.delete('meu_amor_session_id')
  cookieStore.delete(DEV_AUTH_COOKIE_NAME)
  return { success: true }
}

/**
 * Backward-compatible alias for clearLegacyCookie.
 */
export async function clearSessionCookie() {
  return clearLegacyCookie()
}

/**
 * Signs out by clearing the Supabase Auth session cookies and dev cookies.
 */
export async function signOutAction() {
  const cookieStore = await cookies()
  cookieStore.delete('meu_amor_session_id')
  cookieStore.delete(DEV_AUTH_COOKIE_NAME)
  return { success: true }
}

/**
 * SEC-10 & SEC-08 FIX: Server-side employee verification for login.
 * Moves employee lookup to server side, preventing browser enumeration
 * and replacing vulnerable .ilike() SQL wildcards with exact case-insensitive match.
 */
export async function lookupEmployeeForLoginAction(input: string): Promise<{
  success: boolean
  email?: string
  name?: string
  role?: string
  id?: string
  error?: string
}> {
  const trimmed = input.trim()
  if (!trimmed) {
    return { success: false, error: 'Please enter your Employee ID or Email.' }
  }

  // Runs before sign-in, so it uses the service role on the server
  // (row level security blocks signed-out reads of employees).
  const { createAdminClient } = await import('@/lib/supabase/server')
  const supabase = createAdminClient()

  const isEmail = trimmed.includes('@')
  if (isEmail) {
    const normalizedInput = trimmed.toLowerCase()
    const { data: employees, error } = await supabase
      .from('employees')
      .select('id, email, name, role')
      .eq('status', 'active')

    if (error) {
      console.error('[lookupEmployeeForLoginAction] Query error:', error.message)
      return { success: false, error: 'Database check failed. Please try again.' }
    }

    const match = (employees || []).find(
      (e) => e.email && e.email.trim().toLowerCase() === normalizedInput
    )

    if (!match || !match.email) {
      return {
        success: false,
        error: `The email "${trimmed}" is not registered in our system. Please contact your Admin.`
      }
    }

    return {
      success: true,
      email: match.email.trim().toLowerCase(),
      name: match.name,
      role: match.role,
      id: match.id
    }
  } else {
    const upperId = trimmed.toUpperCase()
    const { data: employees, error } = await supabase
      .from('employees')
      .select('id, email, name, role')
      .eq('employee_id', upperId)
      .eq('status', 'active')
      .limit(1)

    if (error) {
      console.error('[lookupEmployeeForLoginAction] Query error:', error.message)
      return { success: false, error: 'Database check failed. Please try again.' }
    }

    const employee = employees?.[0]
    if (!employee || !employee.email) {
      return {
        success: false,
        error: `The Employee ID "${upperId}" is not registered or has no email. Please contact your Admin.`
      }
    }

    return {
      success: true,
      email: employee.email.trim().toLowerCase(),
      name: employee.name,
      role: employee.role,
      id: employee.id
    }
  }
}


