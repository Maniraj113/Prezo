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

  // Look up the employee by employee_id or UUID
  let query = adminSupabase
    .from('employees')
    .select('id, name, role, email')

  if (employeeId.includes('-')) {
    query = query.eq('id', employeeId)
  } else {
    query = query.eq('employee_id', employeeId.toString().toUpperCase())
  }

  const { data: employee, error } = await query.maybeSingle()

  if (error || !employee) {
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
