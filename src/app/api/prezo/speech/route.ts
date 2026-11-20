import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeUser } from '@/lib/prezo/access'
import { extractSpeech } from '@/lib/prezo/aiClient'

export const dynamic = 'force-dynamic'

const Body = z.object({ text: z.string().min(1).max(1800), language: z.enum(['en', 'ta', 'ml', 'hi']).optional() })

/** POST { text, language } -> { wav_base64 }. The AI service speaks it with Gemini. */
export async function POST(req: Request) {
  const access = await authorizeUser()
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'text is required (max 1800 characters)' }, { status: 400 })
  try { return NextResponse.json(await extractSpeech(body.data)) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }) }
}
