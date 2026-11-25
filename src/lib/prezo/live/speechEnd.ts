// Finds where the rep's speech starts and ends from mic loudness, so the reply latency can be timed from the END of their last word.
// The noise floor adapts, so a busy street or clinic corridor does not count as speech.
export interface SpeechEvent { type: 'start' | 'end'; /** For 'end': the time of the last loud frame (not the time we noticed). */ at: number }

export class SpeechEndDetector {
  private floor = 0.004
  private speaking = false
  private lastLoud = 0
  private loudRun = 0
  private frames = 0

  constructor(private readonly opts: { minThreshold?: number; floorMultiple?: number; hangoverMs?: number; startFrames?: number; warmupFrames?: number } = {}) {}

  get isSpeaking() { return this.speaking }
  get threshold() { return Math.max(this.opts.minThreshold ?? 0.012, this.floor * (this.opts.floorMultiple ?? 3)) }

  /** Feed one frame's loudness (RMS 0..1) and its time in ms. */
  feed(level: number, t: number): SpeechEvent | null {
    // The first frames are the room itself (street, clinic corridor): learn it fast, whatever its level, before judging speech.
    if (this.frames < (this.opts.warmupFrames ?? 10)) { this.frames++; this.floor = this.frames === 1 ? level : this.floor * 0.7 + level * 0.3; return null }
    const loud = level >= this.threshold
    if (!loud && !this.speaking) this.floor = this.floor * 0.95 + level * 0.05 // then keep learning only while nobody speaks
    if (loud) {
      this.lastLoud = t
      this.loudRun++
      if (!this.speaking && this.loudRun >= (this.opts.startFrames ?? 2)) { this.speaking = true; return { type: 'start', at: t } }
    } else {
      this.loudRun = 0
      if (this.speaking && t - this.lastLoud >= (this.opts.hangoverMs ?? 400)) { this.speaking = false; return { type: 'end', at: this.lastLoud } }
    }
    return null
  }
}
