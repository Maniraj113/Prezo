// Browser side of the live voice agent: mic -> Gemini Live -> speaker, with interruption, tools and a latency timer.
// Browser-only (microphone, Web Audio, WebSocket). The logic that can be unit tested lives in the neighbouring files.
import { ActivityHandling, GoogleGenAI, Modality, type LiveServerMessage, type Session } from '@google/genai'
import { base64ToPcm16, downsample, floatToPcm16, MIC_MIME, MIC_RATE, pcm16ToBase64, rms } from './audio'
import { LatencyTracker } from './latency'
import { PcmPlayer, type CtxLike } from './player'
import { buildSystemInstruction } from './prompt'
import { SpeechEndDetector } from './speechEnd'
import { runTool, TOOL_DECLARATIONS, type LastVisitSummary, type VisitDraft } from './tools'
import { applyTranscript, type Turn } from './transcript'

export type LiveStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'ended' | 'error'

export interface LiveSnapshot {
  status: LiveStatus
  turns: Turn[]
  latencyLast: number | null
  latencyMedian: number | null
  turnsTimed: number
  interruptions: number
  draft: VisitDraft | null
  handOff: string | null
  error: string | null
  micLevel: number
}

export interface LiveOptions {
  repId: string; repName: string; doctorId: string; doctorName: string; specialty: string; language: string
  onChange: (s: LiveSnapshot) => void
}

export class LiveAgent {
  private snap: LiveSnapshot = { status: 'idle', turns: [], latencyLast: null, latencyMedian: null, turnsTimed: 0, interruptions: 0, draft: null, handOff: null, error: null, micLevel: 0 }
  private session: Session | null = null
  private micCtx: AudioContext | null = null
  private outCtx: AudioContext | null = null
  private stream: MediaStream | null = null
  private player: PcmPlayer | null = null
  private readonly vad = new SpeechEndDetector()
  private readonly latency = new LatencyTracker()
  private lastEmit = 0
  private closing = false

  constructor(private readonly o: LiveOptions) {}

  get snapshot() { return this.snap }

  private set(patch: Partial<LiveSnapshot>, force = true) {
    this.snap = { ...this.snap, ...patch }
    const now = performance.now()
    if (force || now - this.lastEmit > 120) { this.lastEmit = now; this.o.onChange(this.snap) }
  }

  private fail(message: string) { this.cleanup(); this.set({ status: 'error', error: message }) }

  async start() {
    this.closing = false
    this.set({ status: 'connecting', error: null })
    try {
      // 1. A single-use token from our server. The Gemini API key never reaches the browser.
      const tr = await fetch('/api/prezo/live/token', { method: 'POST' })
      const tj = (await tr.json().catch(() => ({}))) as { token?: string; model?: string; error?: string }
      if (!tr.ok || !tj.token || !tj.model) throw new Error(tj.error ?? `Could not start voice (${tr.status}).`)

      // 2. Microphone, with the browser's own echo and noise cleaning (helps in a street or a busy corridor).
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      } catch { throw new Error('Microphone is blocked. Allow the microphone for this site, then try again.') }
      this.micCtx = new AudioContext()
      this.outCtx = new AudioContext()
      await Promise.all([this.micCtx.resume(), this.outCtx.resume()])
      this.player = new PcmPlayer(this.outCtx as unknown as CtxLike, () => { if (this.snap.status === 'speaking') this.set({ status: 'listening' }) })

      // 3. Open the conversation with Gemini Live. Barge-in is on: when the rep talks, Gemini stops and tells us to stop playing.
      const ai = new GoogleGenAI({ apiKey: tj.token, httpOptions: { apiVersion: 'v1alpha' } })
      this.session = await ai.live.connect({
        model: tj.model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: buildSystemInstruction({ repName: this.o.repName, doctorName: this.o.doctorName, specialty: this.o.specialty, language: this.o.language }),
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: { activityHandling: ActivityHandling.START_OF_ACTIVITY_INTERRUPTS },
        },
        callbacks: {
          onopen: () => {},
          onmessage: (m: LiveServerMessage) => { void this.onMessage(m) },
          onerror: (e: ErrorEvent) => { if (!this.closing) this.fail(e.message || 'The voice connection failed.') },
          onclose: () => { if (!this.closing) { this.cleanup(); this.set({ status: 'ended' }) } },
        },
      })

      // 4. Only now start sending the mic.
      await this.micCtx.audioWorklet.addModule('/prezo-mic-worklet.js')
      const src = this.micCtx.createMediaStreamSource(this.stream)
      const node = new AudioWorkletNode(this.micCtx, 'prezo-mic')
      node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onMic(e.data)
      src.connect(node)
      this.set({ status: 'listening' })
    } catch (e) { this.fail((e as Error).message || 'Could not start voice.') }
  }

  private onMic(chunk: Float32Array) {
    const t = performance.now()
    const level = rms(chunk)
    const ev = this.vad.feed(level, t)
    if (ev?.type === 'start') this.latency.cancel()
    if (ev?.type === 'end') this.latency.speechEnded(ev.at)
    this.set({ micLevel: Math.min(1, level * 8) }, false)
    if (!this.session || !this.micCtx) return
    const pcm = floatToPcm16(downsample(chunk, this.micCtx.sampleRate, MIC_RATE))
    try { this.session.sendRealtimeInput({ audio: { data: pcm16ToBase64(pcm), mimeType: MIC_MIME } }) } catch { /* connection closing */ }
  }

  private async onMessage(m: LiveServerMessage) {
    const sc = m.serverContent
    if (sc?.interrupted) {
      this.player?.interrupt()
      this.latency.cancel()
      this.set({ interruptions: this.snap.interruptions + 1, status: 'listening' })
    }
    for (const part of sc?.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data
      if (!data) continue
      const ms = this.latency.firstAudio(performance.now())
      if (ms !== null) this.set({ latencyLast: ms, latencyMedian: this.latency.median, turnsTimed: this.latency.samples.length })
      this.player?.enqueue(base64ToPcm16(data))
      if (this.snap.status !== 'speaking') this.set({ status: 'speaking' })
    }
    if (sc?.inputTranscription?.text) this.set({ turns: applyTranscript(this.snap.turns, 'rep', sc.inputTranscription.text) }, false)
    if (sc?.outputTranscription?.text) this.set({ turns: applyTranscript(this.snap.turns, 'prezo', sc.outputTranscription.text) }, false)

    const calls = m.toolCall?.functionCalls
    if (calls?.length) {
      const responses = await Promise.all(calls.map(async (c) => ({
        id: c.id, name: c.name,
        response: await runTool(c.name ?? '', c.args, {
          getLastVisit: () => this.fetchLastVisit(),
          showDraft: (d) => this.set({ draft: d }),
          handOff: (reason) => this.set({ handOff: reason }),
        }),
      })))
      try { this.session?.sendToolResponse({ functionResponses: responses }) } catch { /* connection closing */ }
    }
  }

  private async fetchLastVisit(): Promise<LastVisitSummary> {
    const r = await fetch(`/api/prezo/leftoff?rep_id=${encodeURIComponent(this.o.repId)}&doctor=${encodeURIComponent(this.o.doctorId)}`)
    if (!r.ok) throw new Error(`last visit lookup failed (${r.status})`)
    const j = (await r.json()) as { visits: LastVisitSummary['visits']; open_promise: string | null; sales: { product: string; last: string }[] }
    return { visits: j.visits.slice(0, 3), open_promise: j.open_promise, sales: j.sales.map((s) => ({ product: s.product, last: s.last })) }
  }

  dismissDraft() { this.set({ draft: null }) }
  dismissHandOff() { this.set({ handOff: null }) }

  stop() { this.closing = true; this.cleanup(); this.set({ status: 'ended', micLevel: 0 }) }

  private cleanup() {
    this.closing = true
    try { this.session?.close() } catch { /* already closed */ }
    this.session = null
    this.player?.interrupt(); this.player = null
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null
    void this.micCtx?.close().catch(() => {}); this.micCtx = null
    void this.outCtx?.close().catch(() => {}); this.outCtx = null
  }
}
