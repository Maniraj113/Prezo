'use client'
import { useEffect, useRef, useState } from 'react'
import { seconds } from '@/lib/prezo/live/latency'
import { LiveAgent as Agent, type LiveSnapshot } from '@/lib/prezo/live/session'
import { draftToFeedback, type VisitDraft } from '@/lib/prezo/live/tools'

const LANGS = [{ k: 'en', l: 'English' }, { k: 'ta', l: 'தமிழ்' }, { k: 'ml', l: 'മലയാളം' }, { k: 'hi', l: 'हिन्दी' }]
const IDLE: LiveSnapshot = { status: 'idle', turns: [], latencyLast: null, latencyMedian: null, turnsTimed: 0, interruptions: 0, draft: null, handOff: null, error: null, micLevel: 0 }
const STATUS: Record<LiveSnapshot['status'], string> = { idle: 'Ready', connecting: 'Connecting…', listening: 'Listening', speaking: 'Prezo is speaking', ended: 'Ended', error: 'Problem' }

/**
 * Talk to Prezo about one doctor, hands-free, in the rep's language. Prezo answers by voice, can be interrupted,
 * looks up the doctor's last visit, and puts a draft visit on screen. Nothing is saved until the rep taps Save.
 */
export function LiveAgent(p: { repId: string; repName: string; doctorId: string; doctorName: string; specialty: string; language: string }) {
  const [snap, setSnap] = useState<LiveSnapshot>(IDLE)
  const [lang, setLang] = useState(p.language)
  const agent = useRef<Agent | null>(null)
  const running = snap.status === 'connecting' || snap.status === 'listening' || snap.status === 'speaking'

  useEffect(() => () => agent.current?.stop(), [])

  function start() {
    agent.current?.stop()
    setSnap({ ...IDLE, status: 'connecting' })
    agent.current = new Agent({ repId: p.repId, repName: p.repName, doctorId: p.doctorId, doctorName: p.doctorName, specialty: p.specialty, language: lang, onChange: setSnap })
    void agent.current.start()
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
        {LANGS.map((x) => (
          <button key={x.k} type="button" disabled={running} onClick={() => setLang(x.k)} className={`chip ${lang === x.k ? 'dark' : ''}`} style={{ border: 'none', cursor: running ? 'default' : 'pointer' }}>{x.l}</button>
        ))}
      </div>

      {!running
        ? <button type="button" className="btn" style={{ width: '100%' }} onClick={start}>🎙 {snap.status === 'ended' || snap.status === 'error' ? 'Talk again' : 'Start talking'}</button>
        : <button type="button" className="btn alt" style={{ width: '100%' }} onClick={() => agent.current?.stop()}>■ Stop</button>}

      <div className="row between" style={{ margin: '10px 0 4px' }}>
        <span className={`chip ${snap.status === 'speaking' ? 'blue' : snap.status === 'listening' ? 'green' : snap.status === 'error' ? 'red' : ''}`}>{STATUS[snap.status]}</span>
        <span className="chip">Interrupted ×{snap.interruptions}</span>
      </div>
      {running && <div aria-hidden style={{ height: 6, borderRadius: 3, background: '#E2E8F0', overflow: 'hidden' }}><div style={{ height: 6, width: `${Math.round(snap.micLevel * 100)}%`, background: '#059669', transition: 'width .1s' }} /></div>}

      <div className="card" style={{ marginTop: 10 }}>
        <div className="row between">
          <span className="name">Reply time</span>
          <span style={{ fontSize: 22, fontWeight: 800 }}>{seconds(snap.latencyLast)}</span>
        </div>
        <div className="small">Typical {seconds(snap.latencyMedian)} over {snap.turnsTimed} {snap.turnsTimed === 1 ? 'turn' : 'turns'}. Measured from the end of your last word to Prezo&apos;s first sound.</div>
      </div>

      {snap.error && <div className="banner red">{snap.error}</div>}
      {snap.handOff && (
        <div className="banner" role="alert">
          <b>Over to you.</b> {snap.handOff}
          <div><button type="button" className="btn small alt" style={{ marginTop: 6 }} onClick={() => agent.current?.dismissHandOff()}>OK, I&apos;ll handle it</button></div>
        </div>
      )}

      {snap.draft && <DraftCard key={JSON.stringify(snap.draft)} draft={snap.draft} repId={p.repId} doctorId={p.doctorId} onDone={() => agent.current?.dismissDraft()} />}

      <div className="card">
        <div className="name" style={{ marginBottom: 6 }}>Conversation</div>
        {snap.turns.length === 0 && <div className="small">{running ? 'Say hello. Try: “What did the doctor promise last time?” Or tell me how the visit went. You can interrupt me any time.' : 'Use a headset. Use it when you are stopped, not while riding.'}</div>}
        {snap.turns.map((t, i) => (
          <div key={i} style={{ margin: '6px 0', fontSize: 14 }}><b>{t.role === 'rep' ? 'You' : 'Prezo'}:</b> {t.text}</div>
        ))}
        {snap.turns.some((t) => t.role === 'prezo') && <div className="small" style={{ marginTop: 6 }}>Prezo&apos;s words are AI-generated. Nothing is sent to the doctor.</div>}
      </div>
    </>
  )
}

function DraftCard({ draft, repId, doctorId, onDone }: { draft: VisitDraft; repId: string; doctorId: string; onDone: () => void }) {
  const [d, setD] = useState(draft)
  const [state, setState] = useState<'edit' | 'saving' | 'saved'>('edit')
  const [error, setError] = useState('')

  async function save() {
    setState('saving'); setError('')
    try {
      const r = await fetch('/api/prezo/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draftToFeedback(d, { repId, doctorId })) })
      const j = (await r.json().catch(() => ({}))) as { error?: string }
      if (!r.ok) throw new Error(j.error ?? `Could not save (${r.status})`)
      setState('saved')
    } catch (e) { setError((e as Error).message); setState('edit') }
  }

  if (state === 'saved') return <div className="banner green">Saved. The visit is recorded. <button type="button" className="btn small alt" style={{ marginLeft: 8 }} onClick={onDone}>Done</button></div>
  return (
    <div className="card" style={{ borderColor: '#F59E0B' }}>
      <div className="row between"><span className="name">Draft visit</span><span className="chip amber">AI-generated · check it</span></div>
      <textarea value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} rows={3} style={{ width: '100%', margin: '8px 0', font: 'inherit', fontSize: 14, padding: 8, borderRadius: 8, border: '1px solid #CBD5E1' }} />
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {(['interested', 'neutral', 'resistant'] as const).map((r) => (
          <button key={r} type="button" onClick={() => setD({ ...d, reaction: r })} className={`chip ${d.reaction === r ? 'dark' : ''}`} style={{ border: 'none', cursor: 'pointer' }}>{r}</button>
        ))}
        <button type="button" onClick={() => setD({ ...d, committed: !d.committed })} className={`chip ${d.committed ? 'green' : ''}`} style={{ border: 'none', cursor: 'pointer' }}>{d.committed ? '✓ Doctor committed' : 'Not committed'}</button>
      </div>
      {d.products.length > 0 && <div className="small" style={{ marginTop: 6 }}>Products: {d.products.join(', ')}</div>}
      {d.promise && <div className="small">Promise: {d.promise}</div>}
      {d.next_action && <div className="small">Next: {d.next_action}</div>}
      {error && <div className="banner red">{error}</div>}
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button type="button" className="btn grow" disabled={state === 'saving' || !d.note.trim()} onClick={save}>{state === 'saving' ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn alt" onClick={onDone}>Discard</button>
      </div>
    </div>
  )
}
