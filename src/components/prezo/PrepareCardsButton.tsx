'use client'
import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { istToday } from '@/lib/prezo/dates'

/** "Prepare cards" for the planned doctors on screen (first 3 for now), so the PREP tab opens instantly. */
export function PrepareCardsButton({ repId, doctorIds }: { repId: string; doctorIds: string[] }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  async function run() {
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/prezo/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rep_id: repId, doctor_ids: doctorIds, date: istToday() }) })
      const j = await r.json()
      setMsg(r.ok ? `${j.generated} card(s) ready${j.failed?.length ? `, ${j.failed.length} failed` : ''}. Open Prep on a doctor.` : `Could not prepare: ${j.error ?? r.status}`)
    } catch { setMsg('Could not reach the app.') } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
      <button type="button" onClick={run} disabled={busy || doctorIds.length === 0}
        title="Prepare the AI talk cards for your first 3 planned doctors"
        style={{ height: 30, padding: '0 0.6rem', borderRadius: '0.45rem', background: '#F59E0B', color: '#0F172A', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: busy ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', whiteSpace: 'nowrap' }}>
        <Sparkles size={13} />{busy ? 'Preparing… (up to a minute)' : 'Prepare cards'}
      </button>
      {msg && <span style={{ fontSize: '0.7rem', color: '#475569' }}>{msg}</span>}
    </div>
  )
}
