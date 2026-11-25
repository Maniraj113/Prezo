// Plays Gemini's reply audio without gaps, and can cut it off the instant the rep interrupts.
import { OUT_RATE, pcm16ToFloat } from './audio'

interface SourceLike { buffer: unknown; connect(n: unknown): void; start(when: number): void; stop(): void; onended: (() => void) | null }
export interface CtxLike {
  currentTime: number; destination: unknown
  createBuffer(channels: number, length: number, rate: number): { getChannelData(c: number): Float32Array; duration: number }
  createBufferSource(): SourceLike
}

export class PcmPlayer {
  private nextAt = 0
  private active = new Set<SourceLike>()
  constructor(private readonly ctx: CtxLike, private readonly onIdle: () => void = () => {}) {}

  get playing() { return this.active.size > 0 }

  enqueue(pcm: Int16Array) {
    if (!pcm.length) return
    const f = pcm16ToFloat(pcm)
    const buf = this.ctx.createBuffer(1, f.length, OUT_RATE)
    buf.getChannelData(0).set(f)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this.ctx.destination)
    this.nextAt = Math.max(this.nextAt, this.ctx.currentTime)
    src.start(this.nextAt)
    this.nextAt += buf.duration
    this.active.add(src)
    src.onended = () => { this.active.delete(src); if (!this.active.size) this.onIdle() }
  }

  /** The rep spoke over Prezo: stop everything queued, now. Returns how many pieces were cut. */
  interrupt(): number {
    const n = this.active.size
    for (const s of this.active) { s.onended = null; try { s.stop() } catch { /* already stopped */ } }
    this.active.clear()
    this.nextAt = 0
    if (n) this.onIdle()
    return n
  }
}
