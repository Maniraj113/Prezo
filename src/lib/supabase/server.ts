// src/lib/supabase/server.ts
// Server-side Supabase client (used in Server Components, API Routes)
import { createServerClient } from '@supabase/ssr'
import type { Database } from '@/types/database'
import { cookies } from 'next/headers'
import { createClient as createJSClient } from '@supabase/supabase-js'
import { DEV_AUTH_COOKIE_NAME, isDevAuthEnabled, verifyDevToken } from '@/lib/dev-auth'

/**
 * Custom fetch wrapper:
 * 1. PostgREST adapter: rewrites /rest/v1/ -> / and strips Auth/apikey for direct AlloyDB PostgREST
 * 2. Optional DB_TIMING=1 telemetry
 */
const customDbFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const isPostgrest = url.includes('prezo-postgrest') || url.includes('postgrest')
  const newUrl = isPostgrest ? url.replace('/rest/v1/', '/') : url

  const headers = new Headers(init?.headers)
  if (isPostgrest) {
    headers.delete('Authorization')
    headers.delete('apikey')
  }

  const t0 = performance.now()
  const res = await fetch(newUrl, { ...init, headers })
  if (process.env.DB_TIMING === '1') {
    const path = newUrl.replace(/^https?:\/\/[^/]+(\/(rest\/v1)?)?\/?/, '').slice(0, 110)
    console.log(`[db] ${Math.round(performance.now() - t0)}ms ${init?.method || 'GET'} ${path} → ${res.status}`)
  }
  return res
}

export async function createClient() {
  const cookieStore = await cookies()

  // Dev/QA login (never in production: isDevAuthEnabled() is false there) has no
  // Supabase session, so row level security would return nothing. A request with
  // a valid signed dev token uses the service role instead.
  if (isDevAuthEnabled()) {
    const devToken = cookieStore.get(DEV_AUTH_COOKIE_NAME)?.value
    if (devToken && (await verifyDevToken(devToken))) {
      return createAdminClient() as unknown as ReturnType<typeof createServerClient<Database>>
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Supabase configuration is missing!', {
      hasUrl: !!supabaseUrl,
      hasKey: !!supabaseAnonKey
    })
    throw new Error('Supabase URL and Anon Key are required. Please check your environment variables.')
  }

  return createServerClient<Database>(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from a Server Component — safe to ignore
          }
        },
      },
      cookieOptions: {
        maxAge: 60 * 60 * 24 * 30, // 30 days
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
      global: { fetch: customDbFetch },
    }
  )
}

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Supabase Admin configuration is missing! SUPABASE_SERVICE_KEY is required.')
    throw new Error('Supabase URL and SUPABASE_SERVICE_KEY are required for createAdminClient.')
  }

  return createJSClient<Database>(supabaseUrl, supabaseServiceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: { fetch: customDbFetch },
  })
}

