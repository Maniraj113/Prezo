'use client'
import Link from 'next/link'
import { useState } from 'react'
import { FeedbackSheet } from './FeedbackSheet'
import { ANGLE_LABEL, type Angle, type ReadTheRoom } from '@/lib/prezo/types'

type Mood = 'busy' | 'relaxed' | 'curious' | 'low'
const MOODS: { key: Mood; label: string }[] = [
  { key: 'busy', label: 'Busy' }, { key: 'relaxed', label: 'Relaxed' }, { key: 'curious', label: 'Curious' }, { key: 'low', label: 'Low mood' },
]

interface Props {
  repCode: string; doctorId: string; date: string
  card: { id: string; angles: Angle[]; room: ReadTheRoom | null; why: string | null; mode: string; source: string }
}

export function CardView({ repCode, doctorId, card }: Props) {
  const [mood, setMood] = useState<Mood | null>(null)
  const [override, setOverride] = useState<Record<number, 'quick' | 'deeper'>>({})
  const [facts, setFacts] = useState<Record<number, boolean>>({})
  const [open, setOpen] = useState(false)

  const modeOf = (i: number): 'quick' | 'deeper' => override[i] ?? (mood === 'relaxed' && i < 2 ? 'deeper' : 'quick')
  const showFacts = (i: number) => facts[i] ?? mood === 'curious'
  const dim = (i: number) => (mood === 'busy' && i > 0) || mood === 'low'

  return (
    <>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className="chip dark">{card.angles.length} angles</span>
        <span className={`chip ${card.mode === 'live' ? 'green' : 'amber'}`}>{card.mode === 'live' ? 'live content' : card.mode === 'mock' ? 'sample content' : 'saved fallback'}</span>
        <span className="chip">{card.source}</span>
        <Link className="btn small alt" href={`/prezo/card/${doctorId}?rep=${repCode}&refresh=1`} style={{ marginLeft: 'auto' }}>Regenerate</Link>
      </div>
      {card.why && <p className="small" style={{ margin: '0 0 8px' }}>{card.why}</p>}

      <h2 style={{ marginTop: 8 }}>Read the room</h2>
      <p className="small" style={{ margin: '0 0 4px' }}>You read the doctor. Tap what you see.</p>
      <div className="strip">
        {MOODS.map((m) => <button key={m.key} className={mood === m.key ? 'on' : ''} onClick={() => setMood(mood === m.key ? null : m.key)}>{m.label}</button>)}
      </div>
      {mood && card.room && <div className="banner green">{card.room[mood]}</div>}

      {card.angles.map((a, i) => (
        <div key={a.type}>
          {(i === 0 || i === 3) && <h2>{i === 0 ? 'Top picks' : 'More angles'}</h2>}
          <div className={`card angle ${a.type} ${dim(i) ? 'dim' : ''}`}>
            <div className="row between">
              <span className={`tag ${a.type}`}>{ANGLE_LABEL[a.type]}</span>
              <span className="row">
                {a.sample && <span className="chip amber">sample</span>}
                <span className="toggle" role="group" aria-label="Version">
                  <button className={modeOf(i) === 'quick' ? 'on' : ''} onClick={() => setOverride({ ...override, [i]: 'quick' })}>Quick</button>
                  <button className={modeOf(i) === 'deeper' ? 'on' : ''} onClick={() => setOverride({ ...override, [i]: 'deeper' })}>Deeper</button>
                </span>
              </span>
            </div>
            <div className="spark">{a.spark}</div>
            <div className="ver">{modeOf(i) === 'quick' ? a.quick : a.deeper}</div>
            <button className="btn small alt" onClick={() => setFacts({ ...facts, [i]: !showFacts(i) })}>{showFacts(i) ? 'Hide facts' : 'Know: facts'}</button>
            {showFacts(i) && <ul className="know">{a.know.map((k, j) => <li key={j}>{k}</li>)}</ul>}
            <div className="small" style={{ marginTop: 8 }}>
              Next time: {a.bring_next_time}
            </div>
            <div className="small" style={{ marginTop: 4 }}>
              Source: {a.source.url
                ? <a href={a.source.url} target="_blank" rel="noopener noreferrer">{a.source.name} ↗</a>
                : <span>{a.source.name}</span>}
            </div>
          </div>
        </div>
      ))}
      <p className="small">For you only. Nothing is sent to the doctor.</p>

      <div className="bar"><button className="btn" onClick={() => setOpen(true)}>After the visit</button></div>
      {open && <FeedbackSheet repCode={repCode} doctorId={doctorId} cardId={card.id} angleTypes={card.angles.map((a) => a.type)} onClose={() => setOpen(false)} />}
    </>
  )
}
