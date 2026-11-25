// src/proxy.ts
// =============================================================================
// Next.js Proxy (formerly Middleware)
// SEC-01: In production, authentication is EXCLUSIVELY based on Supabase Auth.
// In dev/test environments, cryptographically signed HMAC dev sessions are supported.
//
// PERF: The proxy runs before EVERY navigation and RSC request, so it must stay cheap:
//   - getClaims() verifies the JWT signature (locally when the project uses
//     asymmetric signing keys, otherwise one Auth round trip) and refreshes
//     the session cookie when it is close to expiry.
//   - No employees lookup here. The dashboard layout's requireSession()
//     resolves the employee profile once per request and redirects to
//     /login?error=no_employee_record when there is none.
//   - Static PWA files (service worker, manifest, offline page, icons) are
//     excluded by the matcher.
// =============================================================================

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { DEV_AUTH_COOKIE_NAME, isDevAuthEnabled, verifyDevToken } from '@/lib/dev-auth'

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Prezo demo screens and API use a rep picker on synthetic data and do not need Supabase auth.
  if (pathname === '/prezo' || pathname.startsWith('/prezo/') || pathname.startsWith('/api/prezo')) {
    return NextResponse.next()
  }

  let supabaseResponse = NextResponse.next({ request })

  // 1. Dev Mode Signed Session Check (active only when dev auth is enabled)
  let devAuthEmployeeId: string | null = null
  if (isDevAuthEnabled()) {
    const devCookie = request.cookies.get(DEV_AUTH_COOKIE_NAME)?.value
    if (devCookie) {
      devAuthEmployeeId = await verifyDevToken(devCookie)
    }
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              maxAge: 60 * 60 * 24 * 30, // 30-day Supabase session
            })
          )
        },
      },
      cookieOptions: {
        maxAge: 60 * 60 * 24 * 30, // 30 days
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      }
    }
  )

  // Verify the Supabase Auth session (cryptographically signed JWT) and refresh cookies
  const { data: claimsData } = await supabase.auth.getClaims()
  const hasSupabaseUser = !!claimsData?.claims?.sub

  const hasAuth = hasSupabaseUser || !!devAuthEmployeeId

  // 1. Root route: a visitor who is not signed in sees the public website (served from /site, the address bar stays "/").
  // Signed-in users still go straight to their dashboard (see app/page.tsx).
  if (!hasAuth && pathname === '/') {
    return NextResponse.rewrite(new URL('/site', request.url))
  }

  // 2. Protect all routes under /dashboard
  if (!hasAuth && pathname.startsWith('/dashboard')) {
    const url = new URL('/login', request.url)
    url.searchParams.set('redirectedFrom', pathname)
    return NextResponse.redirect(url)
  }

  // 3. Redirect authenticated users away from the login page.
  // When the layout bounced the user here because session expired or no employee record exists
  // (?error=... or ?reason=... or ?redirectedFrom=...), stay on the login page (no loop).
  if (
    hasAuth &&
    pathname === '/login' &&
    !request.nextUrl.searchParams.has('error') &&
    !request.nextUrl.searchParams.has('signedOut') &&
    !request.nextUrl.searchParams.has('reason') &&
    !request.nextUrl.searchParams.has('redirectedFrom')
  ) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // If redirected with reason=session_expired, clear the stale dev auth cookie
  if (pathname === '/login' && request.nextUrl.searchParams.get('reason') === 'session_expired') {
    supabaseResponse.cookies.delete(DEV_AUTH_COOKIE_NAME)
  }

  // 3. Non-blocking API request logging for observability
  if (pathname.startsWith('/api/')) {
    supabaseResponse.headers.set('x-request-start', Date.now().toString())
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static, _next/image (build assets)
     * - favicon.ico, service-worker.js, manifest.json, offline.html (PWA shell files)
     * - static images and fonts
     */
    '/((?!_next/static|_next/image|favicon.ico|service-worker\\.js|manifest\\.json|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
}
