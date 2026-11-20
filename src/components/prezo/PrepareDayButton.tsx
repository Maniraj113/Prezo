'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function PrepareDayButton({ rep }: { rep: string }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const router = useRouter()
  async function run() {
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/prezo/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rep }) })
      const j = await r.json()
      setMsg(r.ok ? `Prepared ${j.generated} card(s).${j.failed?.length ? ` ${j.failed.length} could not be built.` : ''}` : `Could not prepare: ${j.error ?? r.status}`)
      if (r.ok) router.refresh()
    } catch { setMsg('Could not reach the app.') } finally { setBusy(false) }
  }
  return (
    <div style={{ marginBottom: 10 }}>
      <button className="btn alt" style={{ width: '100%' }} onClick={run} disabled={busy}>{busy ? 'Preparing…' : 'Prepare all cards'}</button>
      {msg && <p className="small" style={{ marginTop: 6 }}>{msg}</p>}
    </div>
  )
}
