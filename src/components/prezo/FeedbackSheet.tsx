'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { VoiceFill } from './VoiceFill'
import { ANGLE_LABEL, type AngleType } from '@/lib/prezo/types'

type Pick<T extends string> = T | null
interface Result { ok?: boolean; signals?: { type: string; detail: string }[]; warning?: string; error?: string }

function Opts<T extends string>({ items, value, onPick, multi }: { items: { key: T; label: string }[]; value: T | T[] | null; onPick: (k: T) => void; multi?: boolean }) {
  const on = (k: T) => (multi ? (value as T[]).includes(k) : value === k)
  return <div className="opts">{items.map((i) => <button key={i.key} type="button" className={on(i.key) ? 'on' : ''} onClick={() => onPick(i.key)}>{i.label}</button>)}</div>
}

export function FeedbackSheet({ repId, doctorId, date, cardId, angleTypes, backHref, onClose }: { repId: string; doctorId: string; date: string; cardId: string; angleTypes: AngleType[]; backHref?: string; onClose: () => void }) {
  const router = useRouter()
  const [used, setUsed] = useState<AngleType[]>([])
  const [reaction, setReaction] = useState<Pick<'engaged' | 'neutral' | 'not_interested'>>(null)
  const [busy, setBusy] = useState<Pick<'busy' | 'normal' | 'quiet'>>(null)
  const [confident, setConfident] = useState<boolean | null>(null)
  const [committed, setCommitted] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [res, setRes] = useState<Result | null>(null)

  async function save() {
    if (!reaction) return
    setSaving(true)
    try {
      const r = await fetch('/api/prezo/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rep_id: repId, date, doctor_id: doctorId, card_id: cardId, angles_used: used, reaction, clinic_busy: busy, committed, confident, note: note.trim() || null }),
      })
      setRes(await r.json())
    } catch { setRes({ error: 'Could not reach the app.' }) } finally { setSaving(false) }
  }

  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-in" onClick={(e) => e.stopPropagation()}>
        {res?.ok ? (
          <>
            <h1>Saved</h1>
            {res.signals && res.signals.length > 0 && (
              <div className="banner green"><b>New facts about this doctor</b><div className="row" style={{ marginTop: 6 }}>{res.signals.map((s, i) => <span key={i} className="chip blue">{s.detail}</span>)}</div>
                <p className="small" style={{ margin: '6px 0 0' }}>They will shape the next card.</p></div>
            )}
            {res.warning && <div className="banner">{res.warning}</div>}
            {backHref
              ? <Link className="btn" style={{ width: '100%' }} href={backHref}>Back to today</Link>
              : <button className="btn" style={{ width: '100%' }} onClick={() => { onClose(); router.refresh() }}>Done</button>}
          </>
        ) : (
          <>
            <h1>After the visit</h1>
            <h2>Which angles did you use?</h2>
            <Opts multi items={angleTypes.map((t) => ({ key: t, label: ANGLE_LABEL[t] }))} value={used} onPick={(k) => setUsed(used.includes(k) ? used.filter((x) => x !== k) : [...used, k])} />
            <h2>How did the doctor respond?</h2>
            <Opts items={[{ key: 'engaged', label: 'Engaged' }, { key: 'neutral', label: 'Neutral' }, { key: 'not_interested', label: 'Not interested' }]} value={reaction} onPick={setReaction} />
            <h2>How busy was the clinic?</h2>
            <Opts items={[{ key: 'busy', label: 'Busy' }, { key: 'normal', label: 'Normal' }, { key: 'quiet', label: 'Quiet' }]} value={busy} onPick={setBusy} />
            <h2>Did this make you more confident?</h2>
            <div className="opts">
              <button type="button" className={confident === true ? 'on' : ''} onClick={() => setConfident(true)}>Yes</button>
              <button type="button" className={confident === false ? 'on' : ''} onClick={() => setConfident(false)}>No</button>
            </div>
            <VoiceFill productNames={[]} onResult={(v) => {
              setNote([v.note, v.promise ? `Promised: ${v.promise}` : '', v.next_action ? `Next: ${v.next_action}` : ''].filter(Boolean).join(' '))
              if (v.response === 'interested') setReaction('engaged'); else if (v.response === 'neutral') setReaction('neutral'); else if (v.response === 'resistant') setReaction('not_interested')
            }} />
            <h2>Short note (optional)</h2>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Planning a new clinic. Likes cricket." maxLength={1000} />
            <label className="row" style={{ margin: '10px 0' }}><input type="checkbox" checked={committed} onChange={(e) => setCommitted(e.target.checked)} /> Doctor committed to prescribe</label>
            {res?.error && <div className="banner red">{res.error}</div>}
            <div className="row">
              <button className="btn alt" type="button" onClick={onClose}>Cancel</button>
              <button className="btn grow" type="button" onClick={save} disabled={!reaction || saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
