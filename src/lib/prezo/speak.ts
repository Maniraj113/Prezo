// "Listen": Gemini speaks the card (same voice on every device, good Tamil and Malayalam).
// If the AI voice is slow or fails, the browser's own voice reads that part instead, so the rep always hears something.
export const SPEECH_LANG: Record<string, string> = { en: 'en-IN', ta: 'ta-IN', ml: 'ml-IN', hi: 'hi-IN' }
const SHORT: Record<string, 'en' | 'ta' | 'ml' | 'hi'> = { 'en-IN': 'en', 'ta-IN': 'ta', 'ml-IN': 'ml', 'hi-IN': 'hi' }

export const canSpeak = () => typeof window !== 'undefined' && ('speechSynthesis' in window || typeof Audio !== 'undefined')

export interface Part { text: string; lang: string }

// Audio already fetched, so a second listen is instant.
const cache = new Map<string, string>()
const AI_TIMEOUT_MS = 25000

async function fetchWav(p: Part, signal: AbortSignal): Promise<string> {
  const key = `${p.lang}|${p.text}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = await fetch('/api/prezo/speech', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ text: p.text.slice(0, 1800), language: SHORT[p.lang] }),
  })
  const j = await r.json()
  if (!r.ok || !j.wav_base64) throw new Error(j.error ?? `speech ${r.status}`)
  const url = `data:audio/wav;base64,${j.wav_base64}`
  cache.set(key, url)
  return url
}

function browserSpeak(p: Part, done: () => void): () => void {
  if (!('speechSynthesis' in window)) { done(); return () => {} }
  const synth = window.speechSynthesis
  const u = new SpeechSynthesisUtterance(p.text)
  u.lang = p.lang
  const v = synth.getVoices().find((x) => x.lang.toLowerCase() === p.lang.toLowerCase()) ?? synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(p.lang.slice(0, 2).toLowerCase()))
  if (v) u.voice = v
  u.rate = 0.95
  u.onend = done
  u.onerror = done
  synth.speak(u)
  return () => synth.cancel()
}

/** Speaks the parts one after another. Returns a function that stops it. */
export function speak(parts: Part[], onEnd?: () => void): () => void {
  let stopped = false
  let stopCurrent: () => void = () => {}
  const queue = parts.filter((p) => p.text.trim())
  const ctl = new AbortController()
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()

  // Start fetching the next part while the current one plays.
  const timeout = <T,>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('speech timeout')), AI_TIMEOUT_MS))])
  const pending = queue.map((p) => timeout(fetchWav(p, ctl.signal)).catch(() => null))

  const playAt = async (i: number) => {
    if (stopped) return
    if (i >= queue.length) { onEnd?.(); return }
    const src = await pending[i]
    if (stopped) return
    const next = () => { void playAt(i + 1) }
    if (src) {
      const a = new Audio(src)
      a.onended = next
      a.onerror = () => { stopCurrent = browserSpeak(queue[i], next) }
      stopCurrent = () => { a.pause(); a.src = '' }
      a.play().catch(() => { stopCurrent = browserSpeak(queue[i], next) })
    } else {
      stopCurrent = browserSpeak(queue[i], next)
    }
  }
  void playAt(0)
  return () => { stopped = true; ctl.abort(); stopCurrent(); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); onEnd?.() }
}

export function angleParts(a: { headline?: string; know: string[]; spark: string; quick: string }, repLang: string): Part[] {
  const lang = SPEECH_LANG[repLang] ?? SPEECH_LANG.en
  return [
    { text: [a.headline, ...a.know].filter(Boolean).join('. '), lang },
    { text: `${a.spark}. ${a.quick}`, lang },
  ]
}
