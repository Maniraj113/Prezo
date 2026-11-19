// src/lib/supabase/client.ts
// Browser-side Supabase client (used in Client Components)
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

let supabase: ReturnType<typeof createBrowserClient<Database>> | null = null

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
