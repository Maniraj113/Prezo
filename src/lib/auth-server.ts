// src/lib/auth-server.ts
// =============================================================================
// Server-Side Authentication & Session Resolution
// SEC-01 FIX: Removed insecure meu_amor_session_id custom cookie trust.
// SEC-08 FIX: Replaced .ilike() with exact lowercase equality for email matching.
//
// The ONLY source of truth for authentication is the Supabase Auth session,
// verified server-side via auth.getClaims() (JWT signature check). Employee identity is resolved
// from the verified auth_user_id, NEVER from a client-supplied cookie.
// =============================================================================

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Employee } from '@/types/database'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { DEV_AUTH_COOKIE_NAME, isDevAuthEnabled, verifyDevToken } from '@/lib/dev-auth'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { todayISTStr } from '@/lib/dates'

const EMPLOYEE_COLUMNS = 'id, name, role, manager_id, headquarters, phone, email, employee_id, division, status, auth_user_id, tenant_id, created_at'

/** Escapes LIKE wildcards so ilike() behaves as a case-insensitive exact match. */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

type ResolvedSession = {
  user: { id: string; email?: string | null }
  profile: Employee | null
} | null

/**
 * Resolves the authenticated user and their employee profile once per request.
 * Returns { user, profile: null } when the user is signed in but has no active
 * employee record, so requireSession() can show a precise message.
 */
const resolveSession = cache(async (): Promise<ResolvedSession> => {
  const supabase = await createClient()

  // 1. Dev Mode Signed Session Check (active only when dev auth is permitted)
  if (isDevAuthEnabled()) {
    try {
      const cookieStore = await cookies()
      const devCookie = cookieStore.get(DEV_AUTH_COOKIE_NAME)?.value
      if (devCookie) {
        const verifiedEmpId = await verifyDevToken(devCookie)
        if (verifiedEmpId) {
          // Dev/QA login has no Supabase session: read with the service role
          const { data: employee } = await createAdminClient()
            .from('employees')
            .select(EMPLOYEE_COLUMNS)
            .eq('id', verifiedEmpId)
            .eq('status', 'active')
            .maybeSingle()

          if (employee) {
            const profile = {
              ...employee,
              territory: (employee as any).headquarters || (employee as any).territory || null,
              tenant_id: employee.tenant_id || DEFAULT_TENANT_ID
            } as Employee

            return {
              user: {
                id: employee.auth_user_id || employee.id,
                email: employee.email || 'dev@prezo.example.com'
              },
              profile
            }
          }
        }
      }
    } catch (e) {
      console.warn('[getSession] Dev auth check error:', e)
    }
  }

  // 2. Production session: the JWT signature is verified with getClaims(). With asymmetric
  //    signing keys (this project uses ES256) that is a local check against the cached
  //    public key, so pages no longer wait for a round trip to Supabase Auth. Deactivated
  //    employees are still refused: the active employee record is looked up below.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const claims = claimsData?.claims
  if (claimsError || !claims?.sub) {
    return null
  }
  const user = { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null }

  return { user, profile: await resolveEmployeeForUser(supabase, user) }
})

async function resolveEmployeeForUser(supabase: Awaited<ReturnType<typeof createClient>>, user: { id: string; email?: string | null }): Promise<Employee | null> {

  // A. Primary: Match employee by auth_user_id (the linked Supabase Auth user)
  let { data: employee } = await supabase
    .from('employees')
    .select(EMPLOYEE_COLUMNS)
    .eq('auth_user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()

  // B. Fallback: case-insensitive email match. ilike() with escaped wildcards
  // (SEC-08 safe) lets Postgres find the row instead of downloading every
  // active employee; the exact comparison below stays authoritative.
  if (!employee && user.email) {
    const normalizedEmail = user.email.trim().toLowerCase()
    // Not linked yet, so row level security hides the row from the user's own
    // session: look it up with the service role (server-side only).
    const { data: employeesByEmail } = await createAdminClient()
      .from('employees')
      .select(EMPLOYEE_COLUMNS)
      .eq('status', 'active')
      // Contains-match tolerates stray whitespace in stored emails
      .ilike('email', `%${escapeLikePattern(normalizedEmail)}%`)
      .limit(20)

    const exactMatch = (employeesByEmail || []).find(
      (emp) => emp.email && emp.email.trim().toLowerCase() === normalizedEmail
    )

    if (exactMatch) {
      employee = exactMatch

      // Proactively link auth_user_id for future fast-path lookups (non-blocking)
      const adminSupabase = createAdminClient()
      adminSupabase
        .from('employees')
        .update({ auth_user_id: user.id })
        .eq('id', exactMatch.id)
        .then(({ error }) => {
          if (error) {
            console.warn('[getSession] Could not link auth_user_id:', error.message)
          }
        })
    }
  }

  if (!employee) {
    return null
  }

  return {
    ...employee,
    territory: (employee as any).headquarters || (employee as any).territory || null,
    tenant_id: employee.tenant_id || DEFAULT_TENANT_ID
  } as Employee
}

/** Verified session with an active employee profile, or null. Cached per request. */
export const getSession = cache(async () => {
  const resolved = await resolveSession()
  if (!resolved || !resolved.profile) return null
  return { user: resolved.user, profile: resolved.profile }
})

// Per-instance record of the last IST day an employee's activity was written.
// Keeps the last_active_at heartbeat to ~1 write per user per day per server
// instance instead of a write on every request.
const lastActiveWrites = new Map<string, string>()

export async function requireSession() {
  const resolved = await resolveSession()

  if (!resolved) {
    // No valid session on a protected page: the login page reports it as a lost session
    redirect('/login?reason=session_expired')
  }

  if (!resolved.profile) {
    // Signed in, but no active employee record: explain instead of looping.
    const email = resolved.user.email ? `&email=${encodeURIComponent(resolved.user.email)}` : ''
    redirect(`/login?error=no_employee_record${email}`)
  }

  const session = { user: resolved.user, profile: resolved.profile }

  // Non-blocking daily activity timestamp (avoids event_logs table bloat)
  const todayStr = todayISTStr()
  const empId = session.profile.id
  if (lastActiveWrites.get(empId) !== todayStr) {
    lastActiveWrites.set(empId, todayStr)
    ;(async () => {
      try {
        const adminSupabase = createAdminClient()
        await adminSupabase
          .from('employees')
          .update({ last_active_at: new Date().toISOString() })
          .eq('id', empId)
      } catch {
        // Non-blocking catch
      }
    })()
  }

  return session
}
