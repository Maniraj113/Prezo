// src/app/api/dev/switch-role/route.ts
// Development-only API endpoint that switches the session to a test employee.
// SEC-01 & SEC-07: Uses genuine Supabase Auth tokens, blocked in production.

import { NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { DEV_AUTH_COOKIE_NAME, isDevAuthEnabled, signDevToken } from '@/lib/dev-auth'

export async function POST(request: Request) {
  // Block in production unless QA testing is enabled
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_LOGIN !== 'true') {
    return NextResponse.json({ message: 'Not available in production' }, { status: 403 })
  }

  const body = await request.json()
  const { employeeId } = body

  if (!employeeId) {
    return NextResponse.json({ message: 'employeeId is required' }, { status: 400 })
  }

  const adminSupabase = createAdminClient()

  // Look up the employee by UUID, by role name, by employee_id (EMP-001) or by emp_code.
  const rawCode = employeeId.toString().trim()
  let code = rawCode
  if (rawCode.toLowerCase() === 'ceo' || rawCode.toLowerCase() === 'admin') code = 'EMP-001'
  else if (rawCode.toLowerCase() === 'division_manager') code = 'EMP-002'
  else if (rawCode.toLowerCase() === 'area_manager') code = 'EMP-004'
  else if (rawCode.toLowerCase() === 'rep') code = 'EMP-101'

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)
  const cols = 'id, name, role, email'
  let employee: { id: string; name: string; role: string; email: string | null } | null = null
  let lookupError: string | null = null

  if (isUuid) {
    const r = await adminSupabase.from('employees').select(cols).eq('id', code).maybeSingle()
    employee = r.data; lookupError = r.error?.message ?? null
  } else {
    // Try matching employee_id
    const r = await adminSupabase.from('employees').select(cols).ilike('employee_id', code).maybeSingle()
    if (r.data) {
      employee = r.data
    } else {
      if (r.error) lookupError = r.error.message
      // Fallback: try matching emp_code
      const r2 = await adminSupabase.from('employees').select(cols).ilike('emp_code', code).maybeSingle()
      if (r2.data) {
        employee = r2.data
        lookupError = null
      } else if (r2.error && !lookupError) {
        lookupError = r2.error.message
      }
    }
  }

  // A failed lookup (database unreachable, schema problem) is not the same as "no such employee": say which it is.
  if (!employee && lookupError) {
    return NextResponse.json(
      { message: `Could not read the employees table: ${lookupError}. Check NEXT_PUBLIC_SUPABASE_URL and that the database gateway is running.` },
      { status: 500 }
    )
  }
  if (!employee) {
    return NextResponse.json(
      { message: `No employee found with ID "${employeeId}".` },
      { status: 404 }
    )
  }

  if (isDevAuthEnabled()) {
    const devToken = await signDevToken(employee.id)
    const cookieStore = await cookies()
    cookieStore.set(DEV_AUTH_COOKIE_NAME, devToken, {
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    })
    return NextResponse.json({
      success: true,
      message: `Switched to ${employee.name} (${employee.role})`,
      employee: { id: employee.id, name: employee.name, role: employee.role },
    })
  }

  if (!employee.email) {
    return NextResponse.json(
      { message: `Employee ${employee.name} has no email configured.` },
      { status: 400 }
    )
  }

  const normalizedEmail = employee.email.trim().toLowerCase()

  // Generate verified magic link
  let linkResult = await adminSupabase.auth.admin.generateLink({
    type: 'magiclink',
    email: normalizedEmail,
  })

  if (linkResult.error || !linkResult.data?.properties?.hashed_token) {
    await adminSupabase.auth.admin.createUser({
      email: normalizedEmail,
      email_confirm: true,
    })

    linkResult = await adminSupabase.auth.admin.generateLink({
      type: 'magiclink',
      email: normalizedEmail,
    })
  }

  const hashedToken = linkResult.data?.properties?.hashed_token
  if (!hashedToken) {
    return NextResponse.json({ message: 'Could not generate auth token' }, { status: 500 })
  }

  // Set real Supabase Auth session cookies
  const supabase = await createClient()
  await supabase.auth.verifyOtp({
    token_hash: hashedToken,
    type: 'magiclink',
  })

  return NextResponse.json({
    success: true,
    message: `Switched to ${employee.name} (${employee.role})`,
    employee: { id: employee.id, name: employee.name, role: employee.role },
  })
}
