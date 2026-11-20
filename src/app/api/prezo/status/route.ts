import { NextResponse } from 'next/server'
import { aiHealth } from '@/lib/prezo/aiClient'
import { q } from '@/lib/prezo/db'

export const dynamic = 'force-dynamic'

/** Quick health check for the Prezo demo: database and AI service. */
export async function GET() {
  const [db, ai] = await Promise.all([
    q<{ n: string }>('SELECT count(*) AS n FROM doctors').then((r) => ({ ok: true as const, doctors: Number(r[0].n) })).catch((e: Error) => ({ ok: false as const, error: e.message })),
    aiHealth(),
  ])
  return NextResponse.json({ db, ai: ai ?? { status: 'unreachable' } }, { status: db.ok && ai ? 200 : 503 })
}
