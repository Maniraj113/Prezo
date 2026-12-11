import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth-server'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'
import { q } from '@/lib/prezo/db'
import { SiteLeadUpdate } from '@/lib/prezo/siteLead'
import { getSiteTrackingData } from '@/services/siteTrackingService'

export const dynamic = 'force-dynamic'

function isAllowed(profile: { role: string; employee_id?: string | null; email?: string | null } | null): boolean {
  if (!profile) return false
  return ['admin', 'ceo'].includes(profile.role) || canAccessOpsMonitor(profile)
}

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isAllowed(session.profile)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const url = new URL(req.url)
  const days = Number(url.searchParams.get('days') || 30)
  const data = await getSiteTrackingData(days)
  return NextResponse.json(data)
}

export async function PATCH(req: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isAllowed(session.profile)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const parsed = SiteLeadUpdate.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid lead update payload' }, { status: 400 })
  }

  const { id, status, notes } = parsed.data
  try {
    const rows = await q<{ id: string }>(
      'UPDATE site_leads SET status = $2, notes = $3 WHERE id = $1 RETURNING id',
      [id, status, notes ?? null]
    )
    if (rows.length === 0) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json(
      { error: 'Could not update lead. Ensure db/alloydb/08_site_tracking.sql has been applied.' },
      { status: 500 }
    )
  }
}
