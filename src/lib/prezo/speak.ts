// "Listen": reads text aloud with the browser's built-in voices. No cost, works offline once voices are installed.
export const SPEECH_LANG: Record<string, string> = { en: 'en-IN', ta: 'ta-IN', ml: 'ml-IN', hi: 'hi-IN' }

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export interface Part { text: string; lang: string }

/** Speaks the parts one after another. Returns a function that stops it. */
export function speak(parts: Part[], onEnd?: () => void): () => void {
  if (!canSpeak()) { onEnd?.(); return () => {} }
  const synth = window.speechSynthesis
  synth.cancel()
  let stopped = false
  const queue = parts.filter((p) => p.text.trim())
  const next = () => {
    if (stopped) return
    const p = queue.shift()
    if (!p) { onEnd?.(); return }
    const u = new SpeechSynthesisUtterance(p.text)
    u.lang = p.lang
    const v = synth.getVoices().find((x) => x.lang.toLowerCase() === p.lang.toLowerCase()) ?? synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(p.lang.slice(0, 2).toLowerCase()))
    if (v) u.voice = v
    u.rate = 0.95
    u.onend = next
    u.onerror = next
    synth.speak(u)
  }
  next()
  return () => { stopped = true; synth.cancel(); onEnd?.() }
}

export function angleParts(a: { headline?: string; know: string[]; spark: string; quick: string }, repLang: string): Part[] {
  return [
    { text: [a.headline, ...a.know].filter(Boolean).join('. '), lang: SPEECH_LANG[repLang] ?? SPEECH_LANG.en },
    { text: `${a.spark}. ${a.quick}`, lang: SPEECH_LANG[repLang] ?? SPEECH_LANG.en },
  ]
}
