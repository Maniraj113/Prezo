import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeUser } from '@/lib/prezo/access'
import { extractVoice } from '@/lib/prezo/aiClient'

export const dynamic = 'force-dynamic'

const Body = z.object({
  audio_base64: z.string().min(100).max(7_000_000),
  mime: z.string().default('audio/wav'),
  language: z.enum(['en', 'ta', 'ml', 'hi']).optional(),
  products: z.array(z.string().max(80)).max(80).default([]),
})

/** POST { audio_base64, mime, language?, products[] } -> the visit the AI filled in. Nothing is saved here: the rep confirms first. */
export async function POST(req: Request) {
  const access = await authorizeUser()
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Voice note is missing or too long.' }, { status: 400 })
  try {
    return NextResponse.json(await extractVoice(body.data))
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
