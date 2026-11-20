'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Rebuilds the card through the AI service, then refreshes the page. Works inside any screen. */
export function RegenerateButton({ repId, doctorId, date, label = 'Regenerate', onDone }: { repId: string; doctorId: string; date: string; label?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function run() {
    setBusy(true)
    try { await fetch(`/api/prezo/card?rep_id=${repId}&doctor=${doctorId}&date=${date}&refresh=1`) } catch { /* the page shows the state */ }
    if (onDone) onDone(); else router.refresh()
    setBusy(false)
  }
  return <button className="btn small alt" onClick={run} disabled={busy}>{busy ? 'Working…' : label}</button>
}
