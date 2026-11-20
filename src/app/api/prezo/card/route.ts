import { NextResponse, type NextRequest } from 'next/server'
import { generateCards } from '@/lib/prezo/aiClient'
import { getOrCreateCard } from '@/lib/prezo/cardService'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** GET /api/prezo/card?rep=EMP-101&doctor=<uuid>&refresh=1 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const rep = await repo.getRepByCode(sp.get('rep') ?? '')
  const doctorId = sp.get('doctor') ?? ''
  if (!rep || !/^[0-9a-f-]{36}$/i.test(doctorId)) return NextResponse.json({ error: 'rep and doctor are required' }, { status: 400 })
  const date = await repo.getPlanDate(rep.id)
  if (!date) return NextResponse.json({ error: 'no plan date' }, { status: 404 })
  const r = await getOrCreateCard(rep, doctorId, date, { repo, generate: (p) => generateCards(p) }, { refresh: sp.get('refresh') === '1' })
  return NextResponse.json(r, { status: r.card ? 200 : 503 })
}
