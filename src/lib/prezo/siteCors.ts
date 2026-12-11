import { NextResponse } from 'next/server'

/**
 * Builds CORS headers ONLY for the public website ingestion endpoints (/api/site/pilot and /api/site/track).
 * Private admin endpoints (/api/site/leads) must never use this helper.
 */
export function siteCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || ''
  const configured = (process.env.WEBSITE_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  let allowOrigin = '*'
  if (configured.length > 0) {
    allowOrigin = configured.includes(origin) ? origin : configured[0]
  } else if (origin) {
    allowOrigin = origin
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export function siteOptionsResponse(req: Request): NextResponse {
  return new NextResponse(null, { status: 204, headers: siteCorsHeaders(req) })
}
