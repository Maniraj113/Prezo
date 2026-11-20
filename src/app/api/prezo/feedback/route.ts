import { NextResponse } from 'next/server'
import { FeedbackBody, recordFeedback } from '@/lib/prezo/feedback'

export const dynamic = 'force-dynamic'

/** POST the rep's taps after a visit: angles used, doctor's reaction, how busy, optional typed note. Nothing goes to the doctor. */
export async function POST(req: Request) {
  const parsed = FeedbackBody.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'invalid feedback', issues: parsed.error.issues }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await recordFeedback(parsed.data)) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
