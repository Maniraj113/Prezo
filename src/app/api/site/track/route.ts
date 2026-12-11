import { NextResponse } from 'next/server'
import { q } from '@/lib/prezo/db'
import { siteCorsHeaders, siteOptionsResponse } from '@/lib/prezo/siteCors'
import { makeThrottle, SiteEvent } from '@/lib/prezo/siteLead'

export const dynamic = 'force-dynamic'

const allow = makeThrottle(180, 60 * 60 * 1000)

export async function OPTIONS(req: Request) {
  return siteOptionsResponse(req)
}

/** POST an anonymous website visitor/funnel event from the standalone public site. */
export async function POST(req: Request) {
  const cors = siteCorsHeaders(req)
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  if (!allow(ip)) {
    return NextResponse.json({ ok: false }, { status: 429, headers: cors })
  }

  const parsed = SiteEvent.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400, headers: cors })
  }

  const d = parsed.data
  const ua = (req.headers.get('user-agent') || '').slice(0, 250) || null

  try {
    await q(
      `INSERT INTO site_events
        (visitor_id, session_id, event_type, page_path, section, label, referrer, utm_source, utm_medium, utm_campaign, utm_content, utm_term, user_agent, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)`,
      [
        d.visitor_id,
        d.session_id,
        d.event_type,
        d.page_path,
        d.section || null,
        d.label || null,
        d.referrer || null,
        d.utm_source || null,
        d.utm_medium || null,
        d.utm_campaign || null,
        d.utm_content || null,
        d.utm_term || null,
        ua,
        JSON.stringify(d.metadata || {}),
      ]
    )
    return NextResponse.json({ ok: true }, { headers: cors })
  } catch {
    // Non-blocking for public visitors; never expose DB errors.
    return NextResponse.json({ ok: false }, { status: 202, headers: cors })
  }
}
