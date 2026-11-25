// Visible response latency: from the end of the rep's last word to the first sound of Prezo's reply.
export class LatencyTracker {
  private pendingSince: number | null = null
  readonly samples: number[] = []

  /** The rep stopped talking at time t (ms). */
  speechEnded(t: number) { this.pendingSince = t }
  /** The rep started talking again or interrupted: whatever was pending no longer counts. */
  cancel() { this.pendingSince = null }
  /** First reply audio arrived at time t. Returns the latency in ms, once per turn. */
  firstAudio(t: number): number | null {
    if (this.pendingSince === null) return null
    const ms = Math.max(0, Math.round(t - this.pendingSince))
    this.pendingSince = null
    this.samples.push(ms)
    return ms
  }
  get last(): number | null { return this.samples.length ? this.samples[this.samples.length - 1] : null }
  get median(): number | null {
    if (!this.samples.length) return null
    const s = [...this.samples].sort((a, b) => a - b)
    const m = s.length >> 1
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)
  }
}

export const seconds = (ms: number | null) => (ms === null ? '–' : `${(Math.round(ms / 100) / 10).toFixed(1)} s`)
