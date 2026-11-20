import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { authorizeUser } from '@/lib/prezo/access'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'
const Id = z.string().uuid()

const Body = z.object({
  interests: z.array(z.string().trim().min(1).max(40)).max(10),
  workload: z.enum(['high', 'medium', 'low']).nullable(),
  best_time_window: z.enum(['morning', 'afternoon', 'evening', 'anytime']).nullable(),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  locality_notes: z.string().trim().max(300).nullable(),
  behavior_notes: z.string().trim().max(300).nullable(),
})

/** GET ?doctor=<uuid> -> the profile fields the AI uses. */
export async function GET(req: NextRequest) {
  const access = await authorizeUser()
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const id = Id.safeParse(req.nextUrl.searchParams.get('doctor'))
  if (!id.success) return NextResponse.json({ error: 'doctor is required' }, { status: 400 })
  const p = await repo.getDoctorProfile(id.data)
  return p ? NextResponse.json(p) : NextResponse.json({ error: 'not found' }, { status: 404 })
}

/** PUT ?doctor=<uuid> { interests, workload, best_time_window, dob, locality_notes, behavior_notes } */
export async function PUT(req: NextRequest) {
  const access = await authorizeUser()
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status })
  const id = Id.safeParse(req.nextUrl.searchParams.get('doctor'))
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!id.success || !body.success) return NextResponse.json({ error: 'invalid profile' }, { status: 400 })
  await repo.saveDoctorProfile(id.data, { ...body.data, interests: [...new Set(body.data.interests.map((i) => i.toLowerCase()))] })
  return NextResponse.json({ ok: true })
}
