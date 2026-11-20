import { NextResponse } from 'next/server'
import { z } from 'zod'
import { generateCards } from '@/lib/prezo/aiClient'
import { prepareDay } from '@/lib/prezo/cardService'
import { authorizeRep } from '@/lib/prezo/access'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** POST { rep } -> prepares every card on the rep's list in one call to the AI service. */
export async function POST(req: Request) {
  const body = z.object({ rep: z.string().min(1).max(32) }).safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'rep is required' }, { status: 400 })
  const rep = await repo.getRepByCode(body.data.rep)
  if (!rep) return NextResponse.json({ error: 'unknown rep' }, { status: 404 })
  const access = await authorizeRep(rep.id)
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const date = await repo.getPlanDate(rep.id)
  if (!date) return NextResponse.json({ error: 'no plan date' }, { status: 404 })
  const plan = await repo.getTodayPlan(rep.id, date)
  try {
    const r = await prepareDay(rep, plan.map((p) => p.doctor_id), date, { repo, generate: (p) => generateCards(p) })
    return NextResponse.json(r)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
