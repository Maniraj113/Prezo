'use client'
import { useEffect, useRef, useState } from 'react'
import { blobToWavBase64 } from '@/lib/prezo/wav'
import type { VoiceVisit } from '@/lib/prezo/aiClient'

const MAX_SECONDS = 90

/**
 * "Speak your visit": the rep talks in Tamil, Malayalam, Hindi or English. The AI fills in the visit.
 * Nothing is saved here. The parent form shows the filled-in fields and the rep checks them, then saves.
 */
export function VoiceFill({ productNames, language, onResult }: { productNames: string[]; language?: string; onResult: (v: VoiceVisit) => void }) {
  const [state, setState] = useState<'idle' | 'recording' | 'working'>('idle')
  const [secs, setSecs] = useState(0)
  const [error, setError] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()) }, [])

  async function start() {
    setError('')
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) { setError('This browser cannot record audio. Type the note instead.'); return }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
    catch { setError('Microphone is blocked. Allow the microphone for this site, then try again.'); return }
    chunks.current = []
    const r = new MediaRecorder(stream)
    rec.current = r
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
    r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); void process(new Blob(chunks.current, { type: r.mimeType || 'audio/webm' })) }
    r.start()
    setSecs(0); setState('recording')
    timer.current = setInterval(() => setSecs((s) => { if (s + 1 >= MAX_SECONDS) stop(); return s + 1 }), 1000)
  }

  function stop() {
    if (timer.current) { clearInterval(timer.current); timer.current = null }
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }

  async function process(blob: Blob) {
    setState('working')
    try {
      if (blob.size < 2000) throw new Error('Nothing was recorded. Hold the phone closer and try again.')
      const audio_base64 = await blobToWavBase64(blob)
      const r = await fetch('/api/prezo/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio_base64, mime: 'audio/wav', language, products: productNames.slice(0, 80) }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? `Voice service error ${r.status}`)
      onResult(j as VoiceVisit)
    } catch (e) { setError((e as Error).message) } finally { setState('idle') }
  }

  return (
    <div style={{ margin: '4px 0 8px' }}>
      {state === 'idle' && <button type="button" onClick={start} style={btn('#0F172A', '#fff')}>🎙 Speak your visit (Tamil, Malayalam, Hindi or English)</button>}
      {state === 'recording' && <button type="button" onClick={stop} style={btn('#DC2626', '#fff')}>■ Stop · {secs}s · tap when done</button>}
      {state === 'working' && <button type="button" disabled style={btn('#E2E8F0', '#475569')}>Listening to your note… a few seconds</button>}
      {error && <p style={{ color: '#B91C1C', fontSize: 12, margin: '6px 0 0' }}>{error}</p>}
    </div>
  )
}

const btn = (bg: string, fg: string): React.CSSProperties => ({ width: '100%', padding: '0.6rem 0.8rem', borderRadius: 8, border: 'none', background: bg, color: fg, fontSize: 13, fontWeight: 700, cursor: 'pointer' })
