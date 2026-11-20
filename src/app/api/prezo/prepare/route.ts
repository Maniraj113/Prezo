import { NextResponse } from 'next/server'
import { z } from 'zod'
import { generateCards } from '@/lib/prezo/aiClient'
import { prepareDay } from '@/lib/prezo/cardService'
import { authorizeRep } from '@/lib/prezo/access'
import { backfillInterests } from '@/lib/prezo/captureSignals'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** Cards prepared per click. Kept small for the prototype: each card is a live web lookup. */
const MAX_PER_CLICK = 3

/**
 * POST { rep_id, doctor_ids, date }  -> prepares those doctors (the planned ones on screen), at most 3.
 * POST { rep }                       -> the old form: every doctor on the rep's plan.
 */
export async function POST(req: Request) {
  const body = z.union([
    z.object({ rep_id: z.string().uuid(), doctor_ids: z.array(z.string().uuid()).min(1).max(50), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    z.object({ rep: z.string().min(1).max(32) }),
  ]).safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'rep_id, doctor_ids and date are required' }, { status: 400 })
  const b = body.data
  const rep = 'rep_id' in b ? await repo.getRepById(b.rep_id) : await repo.getRepByCode(b.rep)
  if (!rep) return NextResponse.json({ error: 'unknown rep' }, { status: 404 })
  const access = await authorizeRep(rep.id)
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  let date: string | null, ids: string[]
  if ('rep_id' in b) { date = b.date; ids = b.doctor_ids } else {
    date = await repo.getPlanDate(rep.id)
    if (!date) return NextResponse.json({ error: 'no plan date' }, { status: 404 })
    ids = (await repo.getTodayPlan(rep.id, date)).map((p) => p.doctor_id)
  }
  await Promise.all(ids.slice(0, MAX_PER_CLICK).map((id) => backfillInterests(id)))
  try {
    const r = await prepareDay(rep, ids.slice(0, MAX_PER_CLICK), date, { repo, generate: (p) => generateCards(p) })
    return NextResponse.json(r)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
