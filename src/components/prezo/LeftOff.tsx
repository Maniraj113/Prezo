'use client'
import { useEffect, useState } from 'react'
import type { LeftOff as Data } from '@/lib/prezo/repo'

const REACT: Record<string, string> = { interested: 'Interested', neutral: 'Neutral', resistant: 'Resistant' }

/** Where you left off: shown above the talk card so the rep walks in knowing the history. */
export function LeftOff({ repId, doctorId }: { repId: string; doctorId: string }) {
  const [d, setD] = useState<Data | null>(null)
  useEffect(() => {
    let live = true
    fetch(`/api/prezo/leftoff?rep_id=${repId}&doctor=${doctorId}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) setD(j) }).catch(() => {})
    return () => { live = false }
  }, [repId, doctorId])
  if (!d || !Array.isArray(d.visits) || !Array.isArray(d.sales)) return null
  const last = d.visits[0]
  if (!last && d.sales.length === 0) return <div className="banner"><b>Where you left off:</b> no earlier visits or sales for this doctor.</div>
  return (
    <div className="banner" style={{ background: '#F8FAFC', borderColor: '#CBD5E1' }}>
      <b>Where you left off</b>
      {last && (
        <p className="small" style={{ margin: '6px 0 0' }}>
          Last visit {last.date}{last.outcome === 'not_available' ? ' (doctor not available)' : last.reaction ? ` · ${REACT[last.reaction] ?? last.reaction}` : ''}
          {last.products.length > 0 && <> · pushed {last.products.join(', ')}</>}
          {last.note && <><br />Note: {last.note}</>}
          {last.next_action && <><br />Next step: {last.next_action}{last.follow_up ? ` (by ${last.follow_up})` : ''}</>}
        </p>
      )}
      {d.open_promise && <p className="small" style={{ margin: '6px 0 0' }}><b>Promised:</b> {d.open_promise}</p>}
      {d.sales.length > 0 && <p className="small" style={{ margin: '6px 0 0' }}><b>Last 90 days sales:</b> {d.sales.map((s) => `${s.product} ${s.qty} units (₹${Math.round(s.value).toLocaleString('en-IN')})`).join(' · ')}</p>}
    </div>
  )
}
