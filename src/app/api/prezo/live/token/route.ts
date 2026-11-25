import { NextResponse } from 'next/server'
import { authorizeUser } from '@/lib/prezo/access'
import { createLiveToken } from '@/lib/prezo/aiClient'

export const dynamic = 'force-dynamic'

/** POST -> { token, model, expires_at }. A single-use token for one live voice conversation. The Gemini API key stays in the AI service. */
export async function POST() {
  const access = await authorizeUser()
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  try {
    const t = await createLiveToken()
    return NextResponse.json({ token: t.token, model: t.model, expires_at: t.expires_at })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
