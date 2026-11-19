import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'


export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  
  // 1. Determine origin safely and prevent any HTTP/HTTPS redirect loops on Cloud Run
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || requestUrl.host
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1')
  const protocol = isLocal ? 'http' : 'https'
  const origin = `${protocol}://${host}`

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=no_code`)
  }

  // 2. Create the target redirect response first
  const redirectUrl = `${origin}/dashboard`
  const response = NextResponse.redirect(redirectUrl, {
    status: 302,
  })

  const cookieStore = await cookies()

  // 3. Initialize Supabase client bound directly to the response cookie helper
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              // Write to Next.js cookie store for request context
              cookieStore.set(name, value, options)
              // AND directly append to the response headers for the client
              response.cookies.set(name, value, options)
            })
          } catch (e) {
            console.error('[Auth Callback] Failed to set cookie on redirect response:', e)
          }
        },
      },
      cookieOptions: {
        maxAge: 60 * 60 * 24 * 30, // 30 days
        path: '/',
        sameSite: 'lax',
        secure: !isLocal,
      }
    }
  )

  // 4. Exchange OAuth code for session
  const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

  if (exchangeError || !data?.user) {
    console.error('[Auth Callback] Failed to exchange code:', exchangeError?.message)
    return NextResponse.redirect(`${origin}/login?error=auth_failed`)
  }

  const user = data.user
  const userEmail = user.email

  if (!userEmail) {
    return NextResponse.redirect(`${origin}/login?error=no_email`)
  }

  // Employee lookups use the service role: on a first login the user is signed in
  // but not yet linked to an employee, so row level security would hide the row.
  const adminSupabase = createAdminClient()

  // Check if an employee record already has this auth_user_id linked
  const { data: existingEmployee } = await adminSupabase
    .from('employees')
    .select('id, email, name, role, auth_user_id')
    .eq('auth_user_id', user.id)
    .maybeSingle()

  if (existingEmployee) {
    console.log(`[Auth Callback] Returning user: ${existingEmployee.name} (${existingEmployee.role})`)
    return response
  }

  // First-time login: find matching employee record by exact lowercase email (SEC-08 fix)
  const normalizedUserEmail = userEmail.trim().toLowerCase()
  const { data: activeEmployees } = await adminSupabase
    .from('employees')
    .select('id, email, name, role, auth_user_id')
    .eq('status', 'active')

  const employeeByEmail = (activeEmployees || []).find(
    (emp) => emp.email && emp.email.trim().toLowerCase() === normalizedUserEmail
  ) || null


  if (!employeeByEmail) {
    console.warn(`[Auth Callback] No employee record for email: ${userEmail}`)
    return NextResponse.redirect(
      `${origin}/login?error=no_employee_record&email=${encodeURIComponent(userEmail)}`
    )
  }

  // Link the auth_user_id to the employee record (one-time setup using Admin SDK to bypass RLS)
  const { error: updateError } = await adminSupabase
    .from('employees')
    .update({ auth_user_id: user.id })
    .eq('id', employeeByEmail.id)

  if (updateError) {
    console.error(`[Auth Callback] Failed to link auth_user_id:`, updateError.message)
  } else {
    console.log(`[Auth Callback] First login — linked ${employeeByEmail.name} to auth user ${user.id}`)
  }

  return response
}
