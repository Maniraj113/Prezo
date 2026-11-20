import { NextResponse, type NextRequest } from 'next/server'
import { authorizeRep } from '@/lib/prezo/access'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** GET /api/prezo/leftoff?rep_id=<uuid>&doctor=<uuid> -> last visits, open promise, recent sales. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const repId = sp.get('rep_id') ?? '', doctorId = sp.get('doctor') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(repId) || !/^[0-9a-f-]{36}$/i.test(doctorId)) return NextResponse.json({ error: 'rep_id and doctor are required' }, { status: 400 })
  const access = await authorizeRep(repId)
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  return NextResponse.json(await repo.getLeftOff(doctorId))
}
