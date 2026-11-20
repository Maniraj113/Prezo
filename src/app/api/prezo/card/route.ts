import { NextResponse, type NextRequest } from 'next/server'
import { generateCards } from '@/lib/prezo/aiClient'
import { getOrCreateCard } from '@/lib/prezo/cardService'
import { authorizeRep } from '@/lib/prezo/access'
import { backfillInterests } from '@/lib/prezo/captureSignals'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** GET /api/prezo/card?rep=EMP-101 (or rep_id=<uuid>)&doctor=<uuid>[&date=YYYY-MM-DD][&refresh=1] */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const repId = sp.get('rep_id'), code = sp.get('rep')
  const rep = repId ? await repo.getRepById(repId) : code ? await repo.getRepByCode(code) : null
  const doctorId = sp.get('doctor') ?? ''
  if (!rep || !/^[0-9a-f-]{36}$/i.test(doctorId)) return NextResponse.json({ error: 'rep (or rep_id) and doctor are required' }, { status: 400 })
  const access = await authorizeRep(rep.id)
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const date = sp.get('date') || (await repo.getPlanDate(rep.id))
  if (!date) return NextResponse.json({ error: 'no plan date' }, { status: 404 })
  await backfillInterests(doctorId)
  const r = await getOrCreateCard(rep, doctorId, date, { repo, generate: (p) => generateCards(p) }, { refresh: sp.get('refresh') === '1' })
  return NextResponse.json(r, { status: r.card ? 200 : 503 })
}
