// src/lib/withAuth.ts
// =============================================================================
// Universal Server Action Authorization Guard
// Addresses: SEC-03 (20 unauthenticated actions), SEC-01 (session spoofing)
//
// USAGE:
//   export const myAction = withAuth(
//     { roles: ['admin', 'ceo'], scope: 'global' },
//     async (actor, validatedInput) => { ... },
//     z.object({ doctorId: z.string().uuid() }) // optional Zod schema
//   )
//
// The guard:
//   1. Verifies the caller has a valid Supabase Auth session
//   2. Resolves the Employee profile from auth_user_id (never from client)
//   3. Checks the caller's role is in the allowed roles list
//   4. Optionally validates input with a Zod schema
//   5. Returns a typed Actor context to the handler
// =============================================================================

import { getSession } from '@/lib/auth-server'
import { UserRole, Employee } from '@/types/database'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { getErrorMessage } from '@/lib/utils'
import { ZodError } from 'zod'

/**
 * Represents the verified identity of the caller.
 * Derived exclusively from the server-verified Supabase session.
 * NEVER trust client-supplied role, rep_id, or tenant_id.
 */
export type Actor = {
  employeeId: string
  tenantId: string
  role: UserRole
  division: string
  managerId: string | null
  headquarters: string | null
  territory?: string | null
  email: string
  name: string
  profile: Employee
}

/**
 * Configuration for the withAuth guard.
 * @param roles - Allowed roles. Empty array = any authenticated user.
 * @param scope - 'own' = rep can only access own records; 'team' = manager sees their team; 'global' = CEO/admin sees all.
 */
export type AuthConfig = {
  roles?: UserRole[]
  scope?: 'own' | 'team' | 'global'
}

/**
 * Standard error response from guarded actions.
 */
export type AuthError = {
  success: false
  error: string
  code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'VALIDATION_ERROR' | 'SERVER_ERROR'
}

/**
 * Direct check for actions that retain multi-argument signatures:
 *   const auth = await requireActor({ roles: ['admin', 'ceo'] })
 *   if ('error' in auth) return { success: false, error: auth.error }
 *   const { actor } = auth
 */
export async function requireActor(config?: AuthConfig): Promise<
  | { actor: Actor; error?: never }
  | { actor?: never; error: string; code: 'UNAUTHENTICATED' | 'FORBIDDEN' }
> {
  const session = await getSession()
  if (!session) {
    return { error: 'Authentication required. Please log in.', code: 'UNAUTHENTICATED' }
  }

  const profile = session.profile
  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID
  const actor: Actor = {
    employeeId: profile.id,
    tenantId,
    role: profile.role,
    division: profile.division,
    managerId: profile.manager_id,
    headquarters: profile.headquarters || profile.territory || null,
    territory: profile.headquarters || profile.territory || null,
    email: profile.email,
    name: profile.name,
    profile,
  }

  if (config?.roles && config.roles.length > 0) {
    if (!config.roles.includes(actor.role)) {
      return {
        error: `Access denied. Role '${actor.role}' is not authorized for this operation.`,
        code: 'FORBIDDEN',
      }
    }
  }

  return { actor }
}

/**
 * Wraps a server action with authentication and authorization checks.
 *
 * @param config - Role and scope requirements
 * @param handler - The actual business logic, receives (actor, validatedInput)
 * @param schema - Optional Zod schema to validate the input
 * @returns A server action function that validates auth before executing
 */
export function withAuth<TInput, TOutput>(
  config: AuthConfig,
  handler: (actor: Actor, input: TInput) => Promise<TOutput>,
  schema?: { parse: (data: unknown) => TInput }
) {
  return async (input?: unknown): Promise<TOutput | AuthError> => {
    try {
      // Step 1: Verify the caller has a valid session
      const session = await getSession()

      if (!session) {
        return {
          success: false,
          error: 'Authentication required. Please log in.',
          code: 'UNAUTHENTICATED' as const,
        }
      }

      const profile = session.profile

      // Step 2: Build the Actor from verified session data (NEVER from client)
      const actor: Actor = {
        employeeId: profile.id,
        tenantId: profile.tenant_id || DEFAULT_TENANT_ID,
        role: profile.role,
        division: profile.division,
        managerId: profile.manager_id,
        headquarters: profile.headquarters || profile.territory || null,
        territory: profile.headquarters || profile.territory || null,
        email: profile.email,
        name: profile.name,
        profile,
      }

      // Step 3: Check role authorization
      if (config.roles && config.roles.length > 0) {
        if (!config.roles.includes(actor.role)) {
          return {
            success: false,
            error: `Access denied. Your role '${actor.role}' is not authorized for this action.`,
            code: 'FORBIDDEN' as const,
          }
        }
      }

      // Step 4: Validate input with Zod schema if provided
      let validatedInput = input as TInput
      if (schema && input !== undefined) {
        try {
          validatedInput = schema.parse(input)
        } catch (zodError) {
          // Zod 4 reports problems in .issues (the old .errors property no longer exists)
          const message = zodError instanceof ZodError
            ? zodError.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')
            : getErrorMessage(zodError, 'Invalid input')
          return {
            success: false,
            error: message,
            code: 'VALIDATION_ERROR' as const,
          }
        }
      }

      // Step 5: Execute the handler with the verified actor and validated input
      return await handler(actor, validatedInput)
    } catch (error) {
      console.error('[withAuth] Unexpected error:', getErrorMessage(error) || error)
      return {
        success: false,
        error: 'An unexpected server error occurred.',
        code: 'SERVER_ERROR' as const,
      }
    }
  }
}

/**
 * Helper: Check if the actor owns a specific resource (e.g., a doctor assigned to them).
 * Used for scope='own' enforcement within action handlers.
 */
export function assertOwnership(actor: Actor, resourceRepId: string | null): boolean {
  // Admins and CEOs have global access
  if (actor.role === 'admin' || actor.role === 'ceo') return true
  // Reps can only access their own resources
  if (actor.role === 'rep') return resourceRepId === actor.employeeId
  // For managers, ownership check should be followed by assertTeamAccess
  return true
}

/**
 * Helper: Get the team member IDs that the actor manages.
 * Used for scope='team' enforcement — managers can see their direct reports' resources.
 * Always includes the manager themselves so self-logged records remain accessible.
 */
export async function getTeamMemberIds(actor: Actor): Promise<string[]> {
  if (actor.role === 'admin' || actor.role === 'ceo') {
    // CEO/Admin have global scope — return empty to signal "no filter needed"
    return []
  }

  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()

  if (actor.role === 'area_manager') {
    // Area managers see their direct reports (reps) + self. A rep who left stays in scope
    // while doctors are still assigned to them, so the manager can cover those doctors.
    const { data } = await supabase
      .from('employees')
      .select('id')
      .eq('manager_id', actor.employeeId)
      .or('status.eq.active,role.eq.rep')

    const memberIds = (data || []).map((e) => e.id)
    if (!memberIds.includes(actor.employeeId)) {
      memberIds.push(actor.employeeId)
    }
    return memberIds
  }

  if (actor.role === 'division_manager') {
    // Division managers see direct reports (both area managers and direct reps)
    const { data: directReports } = await supabase
      .from('employees')
      .select('id, role')
      .eq('manager_id', actor.employeeId)
      .or('status.eq.active,role.eq.rep')

    const directIds = (directReports || []).map((e) => e.id)
    const amIds = (directReports || []).filter((e) => e.role === 'area_manager').map((e) => e.id)

    let secondLevelRepIds: string[] = []
    if (amIds.length > 0) {
      const { data: reps } = await supabase
        .from('employees')
        .select('id')
        .in('manager_id', amIds)
        .or('status.eq.active,role.eq.rep')
      secondLevelRepIds = (reps || []).map((e) => e.id)
    }

    const allTeamIds = Array.from(new Set([actor.employeeId, ...directIds, ...secondLevelRepIds]))
    return allTeamIds
  }

  // Reps only see their own
  return [actor.employeeId]
}

/**
 * Helper: Enforces team-level access control for actions on reps, doctors, visits, and sales.
 * - CEO / Admin: Access permitted across the entire company.
 * - Rep: Access permitted ONLY if targetRepId === actor.employeeId.
 * - Area Manager / Division Manager: Access permitted ONLY if targetRepId is within their managed team hierarchy (or self).
 * - Unassigned resources (null targetRepId): Permitted only for managers and executives.
 */
export async function assertTeamAccess(
  actor: Actor,
  targetRepId: string | null | undefined
): Promise<boolean> {
  if (actor.role === 'admin' || actor.role === 'ceo') {
    return true
  }

  // If no representative is assigned, only managers/execs can manage unassigned records
  if (!targetRepId) {
    return actor.role === 'area_manager' || actor.role === 'division_manager'
  }

  if (actor.role === 'rep') {
    return targetRepId === actor.employeeId
  }

  // Self access is always permitted
  if (targetRepId === actor.employeeId) {
    return true
  }

  // Check against managed team hierarchy
  const teamMemberIds = await getTeamMemberIds(actor)
  return teamMemberIds.includes(targetRepId)
}

/**
 * Helper: Enforces headquarters and division boundary access for sales and stockist operations.
 * - CEO / Admin: Global access across all divisions and headquarters.
 * - Division Manager: Permitted if division matches actor.division.
 * - Area Manager: Permitted if division matches actor.division AND headquarters matches self or any direct report.
 * - Rep: Permitted if division matches actor.division AND headquarters matches actor.territory (or wildcard).
 */
export async function assertHeadquartersAccess(
  actor: Actor,
  division: string,
  headquarters: string
): Promise<boolean> {
  if (actor.role === 'admin' || actor.role === 'ceo') {
    return true
  }

  // Division must strictly match for all non-global roles
  if ((division || '').trim().toLowerCase() !== (actor.division || '').trim().toLowerCase()) {
    return false
  }

  // Division Manager has access across all headquarters in their assigned division
  if (actor.role === 'division_manager') {
    return true
  }

  const cleanHq = (headquarters || '').trim().toUpperCase()

  // Medical Representative is scoped strictly to their assigned headquarters
  if (actor.role === 'rep') {
    const actorHq = (actor.headquarters || actor.territory || '').trim().toUpperCase()
    return !cleanHq || !actorHq || actorHq === cleanHq
  }

  // Area Manager is scoped to their own headquarters plus any headquarters of their direct reports
  if (actor.role === 'area_manager') {
    const actorHq = (actor.headquarters || actor.territory || '').trim().toUpperCase()
    if (cleanHq && actorHq && actorHq === cleanHq) return true

    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data: teamEmps } = await supabase
      .from('employees')
      .select('headquarters')
      .eq('manager_id', actor.employeeId)
      .eq('status', 'active')

    const teamHqs = new Set((teamEmps || []).map((e) => ((e as any).headquarters || (e as any).territory || '').trim().toUpperCase()))
    if (actorHq) teamHqs.add(actorHq)
    return !cleanHq || teamHqs.has(cleanHq)
  }

  return false
}

/**
 * Helper: Build a scope filter clause for queries based on the actor's role.
 * Returns { column, values } to use in .in() or .eq() query builders.
 * Returns null for global scope (CEO/admin — no filter needed).
 */
export async function buildScopeFilter(
  actor: Actor,
  repIdColumn: string = 'assigned_rep_id'
): Promise<{ column: string; values: string[] } | null> {
  if (actor.role === 'admin' || actor.role === 'ceo') {
    return null // Global access — no filter
  }

  if (actor.role === 'rep') {
    return { column: repIdColumn, values: [actor.employeeId] }
  }

  // Managers: get team member IDs
  const teamIds = await getTeamMemberIds(actor)
  if (teamIds.length === 0) return null // Shouldn't happen but safe fallback

  return { column: repIdColumn, values: teamIds }
}

/**
 * Division boundary for a doctor, checked AFTER the team check passed.
 * Doctors are scoped by assignment (SOP rule 7): a doctor assigned to someone in
 * the caller's team is allowed even if the doctor's division field differs
 * (e.g. imported master data). The division only guards UNASSIGNED doctors.
 */
export function doctorDivisionAllowed(
  actor: Pick<Actor, 'role' | 'division'>,
  doctor: { assigned_rep_id?: string | null; division?: string | null }
): boolean {
  if (actor.role === 'admin' || actor.role === 'ceo') return true
  if (doctor.assigned_rep_id) return true
  const docDiv = (doctor.division || '').trim().toLowerCase()
  if (!docDiv) return true
  return docDiv === (actor.division || '').trim().toLowerCase()
}
