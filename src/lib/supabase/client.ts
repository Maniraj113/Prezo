// src/lib/supabase/client.ts
// Browser-side Supabase client (used in Client Components)
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

let supabase: ReturnType<typeof createBrowserClient<Database>> | null = null

const customDbFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const isPostgrest = url.includes('prezo-postgrest') || url.includes('postgrest')
  const newUrl = isPostgrest ? url.replace('/rest/v1/', '/') : url

  const headers = new Headers(init?.headers)
  if (isPostgrest) {
    headers.delete('Authorization')
    headers.delete('apikey')
  }

  return fetch(newUrl, { ...init, headers })
}

export function createClient() {
  if (supabase) return supabase

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and Anon Key are required for the browser client.')
  }

  supabase = createBrowserClient<Database>(
    supabaseUrl,
    supabaseAnonKey,
    {
      global: { fetch: customDbFetch },
      cookieOptions: {
        maxAge: 60 * 60 * 24 * 30, // 30 days
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      }
    }
  )

  return supabase
}
