'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { angleParts, canSpeak, speak } from '@/lib/prezo/speak'
import { FeedbackSheet } from './FeedbackSheet'
import { RegenerateButton } from './RegenerateButton'
import { ANGLE_LABEL, type Angle, type ReadTheRoom } from '@/lib/prezo/types'

type Mood = 'busy' | 'relaxed' | 'curious' | 'low'
const MOODS: { key: Mood; label: string }[] = [
  { key: 'busy', label: 'Busy' }, { key: 'relaxed', label: 'Relaxed' }, { key: 'curious', label: 'Curious' }, { key: 'low', label: 'Low mood' },
]

const LANG_NAME: Record<string, string> = { ta: 'தமிழ்', ml: 'മലയാളം', hi: 'हिन्दी', en: 'English' }

interface Props {
  repId: string; doctorId: string; date: string
  /** Inside an existing screen: the "After the visit" button is inline, not fixed to the bottom of the window. */
  embedded?: boolean
  backHref?: string
  /** Cards shown inside a pop-up or tab load themselves: after Regenerate, they reload instead of refreshing the page. */
  onRegenerated?: () => void
  /** Language of the rep's opening lines (ta, ml, hi, en). Used by Listen. */
  language?: string
  card: { id: string; angles: Angle[]; room: ReadTheRoom | null; why: string | null; mode: string; source: string }
}

export function CardView({ repId, doctorId, date, embedded, backHref, onRegenerated, language = 'en', card }: Props) {
  const [mood, setMood] = useState<Mood | null>(null)
  const [override, setOverride] = useState<Record<number, 'quick' | 'deeper'>>({})
  const [open, setOpen] = useState(false)
  // Language switch: the rep's own language (default) or English. Only offered when the card carries both.
  const canSwitch = language !== 'en' && card.angles.every((a) => !!a.en)
  const [view, setView] = useState<'rep' | 'en'>('rep')
  const showEn = canSwitch && view === 'en'
  const txt = (a: Angle) => (showEn && a.en ? { ...a, ...a.en } : a)
  // false on the server, real value in the browser: avoids a hydration mismatch
  const speechOk = useSyncExternalStore(() => () => {}, canSpeak, () => false)
  const [playing, setPlaying] = useState<number | 'all' | null>(null)
  const stopRef = useRef<() => void>(() => {})
  useEffect(() => () => stopRef.current(), [])
  const listen = (which: number | 'all') => {
    stopRef.current()
    if (playing === which) { setPlaying(null); return }
    const list = which === 'all' ? card.angles : [card.angles[which]]
    setPlaying(which)
    stopRef.current = speak(list.flatMap((a) => angleParts(txt(a), showEn ? 'en' : language)), () => setPlaying(null))
  }

  // Busy: quick. Relaxed: the top two go deeper. Curious: everything deeper, so the rep has the detail to answer questions.
  const modeOf = (i: number): 'quick' | 'deeper' => override[i] ?? (mood === 'curious' || (mood === 'relaxed' && i < 2) ? 'deeper' : 'quick')
  const dim = (i: number) => (mood === 'busy' && i > 0) || mood === 'low'
  const isDemo = card.angles.some((a) => a.sample)

  return (
    <>
      {canSwitch && (
        <div className="strip" style={{ marginBottom: 6 }} role="group" aria-label="Card language">
          <button className={view === 'rep' ? 'on' : ''} onClick={() => { stopRef.current(); setView('rep') }}>{LANG_NAME[language] ?? language}</button>
          <button className={view === 'en' ? 'on' : ''} onClick={() => { stopRef.current(); setView('en') }}>English</button>
        </div>
      )}
      <div className="row" style={{ marginBottom: 6 }}>
        <span className="chip dark">{card.angles.length} angles</span>
        <span className={`chip ${card.mode === 'live' ? 'green' : 'amber'}`}>{card.mode === 'live' ? 'live content' : card.mode === 'mock' ? 'demo content' : 'saved fallback'}</span>
        <span className="chip">{card.source}</span>
        {speechOk && <button className="btn small alt" onClick={() => listen('all')}>{playing === 'all' ? '■ Stop' : '🔊 Listen to card'}</button>}
        <span style={{ marginLeft: 'auto' }}><RegenerateButton repId={repId} doctorId={doctorId} date={date} onDone={onRegenerated} /></span>
      </div>
      {isDemo && <div className="banner"><b>Demo content.</b> It shows what each angle looks like. The real headlines, facts and links appear when the AI service runs in live mode (see the README).</div>}
      {(showEn && card.room?.why_en ? card.room.why_en : card.why) && <p className="small" style={{ margin: '0 0 8px' }}>{showEn && card.room?.why_en ? card.room.why_en : card.why}</p>}

      <h2 style={{ marginTop: 8 }}>Read the room</h2>
      <p className="small" style={{ margin: '0 0 4px' }}>You read the doctor. Tap what you see.</p>
      <div className="strip">
        {MOODS.map((m) => <button key={m.key} className={mood === m.key ? 'on' : ''} onClick={() => setMood(mood === m.key ? null : m.key)}>{m.label}</button>)}
      </div>
      {mood && card.room && <div className="banner green">{card.room[mood]}</div>}

      {card.angles.map((raw, i) => { const a = txt(raw); return (
        <div key={a.type}>
          {(i === 0 || i === 3) && <h2>{i === 0 ? 'Top picks' : 'More angles'}</h2>}
          <div className={`card angle ${a.type} ${dim(i) ? 'dim' : ''}`}>
            <div className="row between">
              <span className={`tag ${a.type}`}>{ANGLE_LABEL[a.type]}</span>
              {speechOk && <button className="btn small alt" onClick={() => listen(i)}>{playing === i ? '■ Stop' : '🔊 Listen'}</button>}
            </div>

            {/* 1. The information: what actually happened, the facts, the exact link */}
            <div className="headline">{a.headline ?? a.know[0]}</div>
            <ul className="know">{(a.headline ? a.know : a.know.slice(1)).map((k, j) => <li key={j}>{k}</li>)}</ul>
            <div className="small linkline">
              {a.source.url
                ? <>Read it: <a href={a.source.url} target="_blank" rel="noopener noreferrer">{a.source.name} ↗</a>{a.published ? <> · {a.published}</> : null}</>
                : <>Source: {a.source.name}</>}
              {a.more_links && a.more_links.length > 0 && (
                <div>More papers: {a.more_links.map((l, k) => <span key={l.name}>{k > 0 ? ' · ' : ''}<a href={l.url} target="_blank" rel="noopener noreferrer">{l.name} ↗</a></span>)}</div>
              )}
            </div>

            {/* 2. What to say, built on that information */}
            <div className="say">
              <div className="row between">
                <span className="small"><b>Open with</b></span>
                <span className="toggle" role="group" aria-label="Version">
                  <button className={modeOf(i) === 'quick' ? 'on' : ''} onClick={() => setOverride({ ...override, [i]: 'quick' })}>Quick</button>
                  <button className={modeOf(i) === 'deeper' ? 'on' : ''} onClick={() => setOverride({ ...override, [i]: 'deeper' })}>Deeper</button>
                </span>
              </div>
              <div className="spark">&ldquo;{a.spark}&rdquo;</div>
              <div className="ver">{modeOf(i) === 'quick' ? a.quick : a.deeper}</div>
              <div className="small">Next time: {a.bring_next_time}</div>
            </div>
          </div>
        </div>
      ) })}
      <p className="small">For you only. Nothing is sent to the doctor.</p>

      {embedded
        ? <div style={{ marginTop: 10 }}><button className="btn" style={{ width: '100%' }} onClick={() => setOpen(true)}>After the visit</button></div>
        : <div className="bar"><button className="btn" onClick={() => setOpen(true)}>After the visit</button></div>}
      {open && <FeedbackSheet repId={repId} doctorId={doctorId} date={date} cardId={card.id} angleTypes={card.angles.map((a) => a.type)} backHref={backHref} onClose={() => setOpen(false)} />}
    </>
  )
}
