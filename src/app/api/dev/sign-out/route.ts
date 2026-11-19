import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { DEV_AUTH_COOKIE_NAME } from '@/lib/dev-auth'

export async function POST() {
  const cookieStore = await cookies()
  // Clear pilot and dev session cookies
  cookieStore.delete('meu_amor_session_id')
  cookieStore.delete(DEV_AUTH_COOKIE_NAME)
  // Also sign out of Supabase Auth (Google sessions)
  const supabase = await createClient()
  await supabase.auth.signOut()
  return NextResponse.json({ success: true })
}

