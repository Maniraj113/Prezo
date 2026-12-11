import { NextResponse } from 'next/server'
import { q } from '@/lib/prezo/db'
import { notifyNewLead } from '@/lib/prezo/leadNotify'
import { siteCorsHeaders, siteOptionsResponse } from '@/lib/prezo/siteCors'
import { makeThrottle, SiteLead } from '@/lib/prezo/siteLead'

export const dynamic = 'force-dynamic'

const allow = makeThrottle(5, 60 * 60 * 1000)

export async function OPTIONS(req: Request) {
  return siteOptionsResponse(req)
}

/** POST a pilot request from the public website. Saves to DB and fires instant notifications. */
export async function POST(req: Request) {
  const cors = siteCorsHeaders(req)
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  if (!allow(ip)) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429, headers: cors }
    )
  }

  const body = SiteLead.safeParse(await req.json().catch(() => null))
  if (!body.success) {
    return NextResponse.json(
      {
        error: 'Please check the form and try again.',
        fields: body.error.issues.map((i) => i.path.join('.')),
      },
      { status: 400, headers: cors }
    )
  }

  // Bot filled the hidden honeypot field: pretend it worked, save nothing.
  if (body.data.website) return NextResponse.json({ ok: true }, { headers: cors })

  const d = body.data
  try {
    try {
      await q(
        `INSERT INTO site_leads
          (name, company, role, team_size, contact, message, visitor_id, utm_source, utm_medium, utm_campaign, referrer, landing_page)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          d.name,
          d.company,
          d.role,
          d.team_size,
          d.contact,
          d.message || null,
          d.visitor_id || null,
          d.utm_source || null,
          d.utm_medium || null,
          d.utm_campaign || null,
          d.referrer || null,
          d.landing_page || null,
        ]
      )
    } catch (err) {
      // Fallback if 08_site_tracking.sql columns have not been applied yet.
      const code = (err as { code?: string })?.code
      if (code !== '42703') throw err
      await q(
        'INSERT INTO site_leads (name, company, role, team_size, contact, message) VALUES ($1, $2, $3, $4, $5, $6)',
        [d.name, d.company, d.role, d.team_size, d.contact, d.message || null]
      )
    }

    // Wait briefly for instant email/webhook alerts so Cloud Run delivers before freezing, without failing the request.
    await notifyNewLead(d).catch(() => {})

    return NextResponse.json({ ok: true }, { headers: cors })
  } catch {
    // Never echo database details to a visitor, and never log what they typed.
    return NextResponse.json(
      { error: 'We could not save your request just now. Please try again in a few minutes.' },
      { status: 503, headers: cors }
    )
  }
}
