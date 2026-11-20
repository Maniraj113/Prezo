'use client'
import '@/app/prezo/prezo.css'
import { LeftOff } from './LeftOff'
import { DoctorProfileEditor } from './DoctorProfileEditor'
import { useCallback, useEffect, useState } from 'react'
import { CardView } from './CardView'
import type { Angle, ReadTheRoom } from '@/lib/prezo/types'

interface ApiCard { id: string; angles: Angle[]; read_the_room: ReadTheRoom | null; why: string | null; source_mode: string; spark_language?: string }
interface ApiResult { card: ApiCard | null; source: string; warning?: string; error?: string }

const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/**
 * The talk card, loaded by the browser. Used inside the existing screens (the Doctor 360 "Prep (AI)" tab,
 * Today's prep) where the page itself should not wait for the AI.
 */
const inflight = new Map<string, Promise<{ status: number; json: ApiResult }>>()

export function TalkCardClient({ repId, doctorId }: { repId: string | null; doctorId: string }) {
  const [date] = useState(istToday)
  const [phase, setPhase] = useState<'loading' | 'done' | 'error'>('loading')
  const [res, setRes] = useState<ApiResult | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async (refresh: boolean) => {
    if (!repId) return
    setPhase('loading'); setError('')
    try {
      // One request per card at a time (React dev mode runs effects twice).
      const url = `/api/prezo/card?rep_id=${repId}&doctor=${doctorId}&date=${date}${refresh ? '&refresh=1' : ''}`
      let p = inflight.get(url)
      if (!p) {
        p = fetch(url, { cache: 'no-store' }).then(async (r) => ({ status: r.status, json: (await r.json()) as ApiResult })).finally(() => inflight.delete(url))
        inflight.set(url, p)
      }
      const { status, json: j } = await p
      if (status === 401 || status === 403) { setError(j.error ?? 'Please sign in again.'); setPhase('error'); return }
      setRes(j); setPhase('done')
    } catch { setError('Could not reach the app. Check your connection and try again.'); setPhase('error') }
  }, [repId, doctorId, date])

  // Loading on mount is the point of this component: it fetches its own data.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(false) }, [load])

  return (
    <div className="pz pz-embed">
      <DoctorProfileEditor doctorId={doctorId} onSaved={() => load(true)} />
      {!repId ? <p className="small">No rep is assigned to this doctor, so there is no talk card.</p>
        : phase === 'loading' ? <div className="banner green"><b>Preparing the card…</b> The first time can take up to a minute while the AI reads today&apos;s news and papers.</div>
        : phase === 'error' ? <div className="banner red">{error} <div style={{ marginTop: 8 }}><button className="btn small alt" onClick={() => load(false)}>Try again</button></div></div>
        : res?.card ? (
          <>
            <LeftOff repId={repId} doctorId={doctorId} />
            {res.warning && <div className="banner">{res.warning}</div>}
            <CardView
              repId={repId} doctorId={doctorId} date={date} embedded language={res.card.spark_language} onRegenerated={() => load(true)}
              card={{ id: res.card.id, angles: res.card.angles, room: res.card.read_the_room, why: res.card.why, mode: res.card.source_mode, source: res.source }}
            />
          </>
        ) : (
          <div className="banner red"><b>No card available.</b> {res?.warning ?? ''} <div style={{ marginTop: 8 }}><button className="btn small alt" onClick={() => load(true)}>Try again</button></div></div>
        )}
    </div>
  )
}
