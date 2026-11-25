import { NextResponse } from 'next/server'
import { q } from '@/lib/prezo/db'
import { makeThrottle, SiteLead } from '@/lib/prezo/siteLead'

export const dynamic = 'force-dynamic'

const allow = makeThrottle(5, 60 * 60 * 1000)

/** POST a pilot request from the public website. No sign-in. Stores what the person typed, nothing else. */
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  if (!allow(ip)) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  const body = SiteLead.safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Please check the form and try again.', fields: body.error.issues.map((i) => i.path.join('.')) }, { status: 400 })
  if (body.data.website) return NextResponse.json({ ok: true }) // a bot filled the hidden field: pretend it worked, save nothing
  const d = body.data
  try {
    await q('INSERT INTO site_leads (name, company, role, team_size, contact, message) VALUES ($1, $2, $3, $4, $5, $6)', [d.name, d.company, d.role, d.team_size, d.contact, d.message || null])
    return NextResponse.json({ ok: true })
  } catch {
    // Never echo database details to a visitor, and never log what they typed.
    return NextResponse.json({ error: 'We could not save your request just now. Please try again in a few minutes.' }, { status: 503 })
  }
}
