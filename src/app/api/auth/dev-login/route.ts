// src/app/api/auth/dev-login/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { DEV_AUTH_COOKIE_NAME, isDevAuthEnabled, signDevToken } from '@/lib/dev-auth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  // SEC-07: In production, dev login is strictly forbidden unless explicitly enabled on staging/QA
  if (!isDevAuthEnabled()) {
    return NextResponse.json({ error: 'Dev login not allowed in production' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const idOrCode = searchParams.get('id') || searchParams.get('role') || 'EMP-101'

  // Dev/QA only (isDevAuthEnabled). No Supabase session yet: use the service role.
  const supabase = createAdminClient()

  let query = supabase
    .from('employees')
    .select('id, employee_id, name, role, email, auth_user_id')

  if (idOrCode === 'rep') {
    query = query.or('employee_id.eq.EMP-101,emp_code.eq.EMP-101')
  } else if (idOrCode === 'rep-beta') {
    query = query.or('employee_id.eq.EMP-104,emp_code.eq.EMP-104')
  } else if (idOrCode === 'area_manager') {
    query = query.or('employee_id.eq.EMP-004,emp_code.eq.EMP-004')
  } else if (idOrCode === 'division_manager') {
    query = query.or('employee_id.eq.EMP-002,emp_code.eq.EMP-002')
  } else if (idOrCode === 'ceo' || idOrCode === 'admin') {
    query = query.or('employee_id.eq.EMP-001,emp_code.eq.EMP-001')
  } else if (idOrCode.includes('-') && idOrCode.length > 20) {
    query = query.eq('id', idOrCode)
  } else {
    query = query.or(`employee_id.eq.${idOrCode.toUpperCase()},emp_code.eq.${idOrCode.toUpperCase()}`)
  }

  const { data: employees, error } = await query

  if (error || !employees || employees.length === 0) {
    return NextResponse.json({ error: `Employee not found: ${idOrCode}` }, { status: 404 })
  }

  const employee = employees[0]

  // Issue cryptographically signed HMAC dev session cookie
  const devToken = await signDevToken(employee.id)
  const cookieStore = await cookies()
  cookieStore.set(DEV_AUTH_COOKIE_NAME, devToken, {
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })

  const proto = request.headers.get('x-forwarded-proto') || 'https'
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000'
  const baseUrl = `${proto}://${host}`
  const redirectTo = searchParams.get('redirect') || (employee.role === 'rep' || employee.role === 'area_manager' ? '/dashboard/doctors' : '/dashboard')

  return NextResponse.redirect(new URL(redirectTo, baseUrl))
}

