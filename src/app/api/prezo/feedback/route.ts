import { NextResponse } from 'next/server'
import { authorizeRep } from '@/lib/prezo/access'
import { FeedbackBody, recordFeedback } from '@/lib/prezo/feedback'
import { getRepByCode, getRepById } from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** POST the rep's taps after a visit: angles used, doctor's reaction, how busy, optional typed note. Nothing goes to the doctor. */
export async function POST(req: Request) {
  const parsed = FeedbackBody.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'invalid feedback', issues: parsed.error.issues }, { status: 400 })
  const rep = parsed.data.rep_id ? await getRepById(parsed.data.rep_id) : parsed.data.rep ? await getRepByCode(parsed.data.rep) : null
  if (!rep) return NextResponse.json({ error: 'unknown rep' }, { status: 404 })
  const access = await authorizeRep(rep.id)
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  try {
    return NextResponse.json({ ok: true, ...(await recordFeedback(parsed.data)) })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
