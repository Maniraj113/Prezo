'use client'
import { useEffect, useState } from 'react'
import type { DoctorProfile } from '@/lib/prezo/repo'

/** The facts the AI uses to make the card specific. Fill them in, save, then press Regenerate. */
export function DoctorProfileEditor({ doctorId, onSaved }: { doctorId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [p, setP] = useState<DoctorProfile | null>(null)
  const [interests, setInterests] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!open || p) return
    fetch(`/api/prezo/doctor-profile?doctor=${doctorId}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j: DoctorProfile | null) => {
      if (j) { setP(j); setInterests((j.interests ?? []).join(', ')) }
    }).catch(() => {})
  }, [open, p, doctorId])

  async function save() {
    if (!p) return
    setMsg('Saving…')
    const body = { ...p, interests: interests.split(',').map((x) => x.trim()).filter(Boolean) }
    const r = await fetch(`/api/prezo/doctor-profile?doctor=${doctorId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (r.ok) { setMsg('Saved. Rebuilding the card…'); onSaved() } else setMsg('Could not save.')
  }

  const field = { width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 13 } as const
  return (
    <div className="banner" style={{ background: '#FFFBEB', borderColor: '#FCD34D' }}>
      <button type="button" className="btn small alt" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Doctor profile for the AI (fill this for better cards)'}</button>
      {open && !p && <p className="small">Loading…</p>}
      {open && p && (
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <label className="small">Interests (comma separated, e.g. cricket, temples, gaming)<input style={field} value={interests} onChange={(e) => setInterests(e.target.value)} /></label>
          <label className="small">Date of birth (sets the age band)<input type="date" style={field} value={p.dob ?? ''} onChange={(e) => setP({ ...p, dob: e.target.value || null })} /></label>
          <label className="small">Workload<select style={field} value={p.workload ?? ''} onChange={(e) => setP({ ...p, workload: (e.target.value || null) as DoctorProfile['workload'] })}><option value="">Not set</option><option value="high">High (usually busy)</option><option value="medium">Medium</option><option value="low">Low (quiet clinic)</option></select></label>
          <label className="small">Best time to meet<select style={field} value={p.best_time_window ?? ''} onChange={(e) => setP({ ...p, best_time_window: (e.target.value || null) as DoctorProfile['best_time_window'] })}><option value="">Not set</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="anytime">Anytime</option></select></label>
          <label className="small">About the clinic area (e.g. near a school, heavy footfall)<input style={field} value={p.locality_notes ?? ''} onChange={(e) => setP({ ...p, locality_notes: e.target.value || null })} /></label>
          <label className="small">How the doctor behaves (e.g. prefers short visits, asks for data)<input style={field} value={p.behavior_notes ?? ''} onChange={(e) => setP({ ...p, behavior_notes: e.target.value || null })} /></label>
          <div className="row"><button type="button" className="btn small" onClick={save}>Save and rebuild card</button><span className="small">{msg}</span></div>
        </div>
      )}
    </div>
  )
}
