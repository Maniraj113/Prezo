import { describe, expect, it } from 'vitest'
import { FeedbackBody } from '../feedback'
import { base64ToPcm16, downsample, floatToPcm16, pcm16ToBase64, pcm16ToFloat, rms } from './audio'
import { LatencyTracker, seconds } from './latency'
import { PcmPlayer, type CtxLike } from './player'
import { buildSystemInstruction } from './prompt'
import { SpeechEndDetector } from './speechEnd'
import { draftToFeedback, runTool, VisitDraft, type ToolDeps } from './tools'
import { applyTranscript } from './transcript'

describe('audio helpers', () => {
  it('round-trips PCM through base64 and keeps the shape of the wave', () => {
    const f = Float32Array.from([0, 0.5, -0.5, 1, -1, 2, -2])
    const back = pcm16ToFloat(base64ToPcm16(pcm16ToBase64(floatToPcm16(f))))
    expect(back.length).toBe(f.length)
    expect(back[1]).toBeCloseTo(0.5, 2)
    expect(back[2]).toBeCloseTo(-0.5, 2)
    expect(back[5]).toBeCloseTo(1, 2) // louder than full scale is clipped, not wrapped
    expect(back[6]).toBeCloseTo(-1, 2)
  })
  it('downsamples 48 kHz to 16 kHz and leaves lower rates alone', () => {
    expect(downsample(new Float32Array(4800).fill(0.3), 48000, 16000).length).toBe(1600)
    expect(downsample(new Float32Array(4800).fill(0.3), 48000, 16000)[0]).toBeCloseTo(0.3)
    const x = new Float32Array(10)
    expect(downsample(x, 16000, 16000)).toBe(x)
  })
  it('measures loudness', () => { expect(rms(new Float32Array(100).fill(0.5))).toBeCloseTo(0.5); expect(rms(new Float32Array(0))).toBe(0) })
})

describe('speech end detection', () => {
  const run = (levels: number[], d = new SpeechEndDetector({ hangoverMs: 300 })) => {
    const ev: { type: string; at: number }[] = []
    levels.forEach((l, i) => { const e = d.feed(l, i * 30); if (e) ev.push(e) })
    return ev
  }
  const quiet = (n: number, v = 0.003) => Array(n).fill(v)
  const talk = (n: number, v = 0.1) => Array(n).fill(v)

  it('reports the start, then the end at the LAST loud frame, not when silence was noticed', () => {
    const ev = run([...quiet(12), ...talk(10), ...quiet(20)])
    expect(ev.map((e) => e.type)).toEqual(['start', 'end'])
    expect(ev[1].at).toBe((12 + 9) * 30)
  })
  it('does not call a steady noisy room speech, and still hears speech over it', () => {
    const noisy = 0.03
    const ev = run([...quiet(12, noisy), ...quiet(40, noisy), ...talk(10, 0.2), ...quiet(20, noisy)])
    expect(ev.map((e) => e.type)).toEqual(['start', 'end'])
  })
  it('ignores a single click', () => { expect(run([...quiet(12), 0.2, ...quiet(30)])).toEqual([]) })
})

describe('latency', () => {
  it('times from end of speech to first reply audio, once per turn', () => {
    const l = new LatencyTracker()
    expect(l.firstAudio(100)).toBeNull()
    l.speechEnded(1000); expect(l.firstAudio(1850)).toBe(850); expect(l.firstAudio(1900)).toBeNull()
    l.speechEnded(5000); expect(l.firstAudio(6150)).toBe(1150)
    l.speechEnded(9000); l.firstAudio(9400)
    expect(l.median).toBe(850); expect(l.last).toBe(400)
  })
  it('drops a pending turn when the rep talks again', () => {
    const l = new LatencyTracker(); l.speechEnded(0); l.cancel()
    expect(l.firstAudio(500)).toBeNull(); expect(l.median).toBeNull()
  })
  it('formats seconds', () => { expect(seconds(850)).toBe('0.9 s'); expect(seconds(null)).toBe('–') })
})

class FakeCtx implements CtxLike {
  currentTime = 1; destination = {}
  started: { at: number; stopped: boolean; end: () => void }[] = []
  createBuffer(_c: number, length: number, rate: number) { return { getChannelData: () => new Float32Array(length), duration: length / rate } }
  createBufferSource() {
    const rec = { at: -1, stopped: false, end: () => {} }
    const src = { buffer: null as unknown, onended: null as (() => void) | null, connect() {}, start: (w: number) => { rec.at = w }, stop: () => { rec.stopped = true } }
    rec.end = () => src.onended?.()
    this.started.push(rec)
    return src
  }
}

describe('player', () => {
  it('queues pieces back to back with no gap', () => {
    const c = new FakeCtx(); const p = new PcmPlayer(c)
    p.enqueue(new Int16Array(2400)); p.enqueue(new Int16Array(2400)) // 0.1 s each at 24 kHz
    expect(c.started[0].at).toBeCloseTo(1); expect(c.started[1].at).toBeCloseTo(1.1)
    expect(p.playing).toBe(true)
  })
  it('stops everything at once when the rep interrupts, and starts fresh afterwards', () => {
    const c = new FakeCtx(); let idle = 0; const p = new PcmPlayer(c, () => idle++)
    p.enqueue(new Int16Array(2400)); p.enqueue(new Int16Array(2400))
    expect(p.interrupt()).toBe(2)
    expect(c.started.every((s) => s.stopped)).toBe(true)
    expect(p.playing).toBe(false); expect(idle).toBe(1)
    c.currentTime = 2; p.enqueue(new Int16Array(2400)); expect(c.started[2].at).toBeCloseTo(2)
    expect(p.interrupt()).toBe(1)
  })
  it('reports idle when the last piece finishes', () => {
    const c = new FakeCtx(); let idle = 0; const p = new PcmPlayer(c, () => idle++)
    p.enqueue(new Int16Array(2400)); c.started[0].end(); expect(idle).toBe(1); expect(p.playing).toBe(false)
  })
})

describe('transcript', () => {
  it('joins pieces from the same speaker and starts a new line when the speaker changes', () => {
    let t = applyTranscript([], 'rep', ' नमस्ते')
    t = applyTranscript(t, 'rep', ' doctor'); t = applyTranscript(t, 'prezo', 'Hello'); t = applyTranscript(t, 'prezo', '!')
    expect(t).toEqual([{ role: 'rep', text: 'नमस्ते doctor' }, { role: 'prezo', text: 'Hello!' }])
    expect(applyTranscript(t, 'rep', '')).toBe(t)
  })
})

function deps(over: Partial<ToolDeps> = {}) {
  const calls = { draft: [] as VisitDraft[], handoff: [] as string[] }
  const d: ToolDeps = {
    getLastVisit: async () => ({ visits: [], open_promise: 'Send CME invite', sales: [] }),
    showDraft: (x) => calls.draft.push(x), handOff: (r) => calls.handoff.push(r), ...over,
  }
  return { d, calls }
}

describe('live tools', () => {
  it('looks up the last visit from the app, not from the model', async () => {
    const { d } = deps(); const r = await runTool('get_last_visit', {}, d)
    expect(r.open_promise).toBe('Send CME invite')
  })
  it('shows a draft on screen and tells the model it is NOT saved', async () => {
    const { d, calls } = deps()
    const r = await runTool('draft_visit', { note: 'Doctor asked for the Vitamin D data.', reaction: 'interested', products: ['D3 60K'], promise: 'Send the paper' }, d)
    expect(calls.draft).toHaveLength(1); expect(calls.draft[0].committed).toBe(false)
    expect(r.saved).toBe(false); expect(String(r.instruction)).toMatch(/Do not say it is saved/)
  })
  it('refuses a bad draft without showing anything', async () => {
    const { d, calls } = deps(); const r = await runTool('draft_visit', { note: '', reaction: 'happy' }, d)
    expect(calls.draft).toHaveLength(0); expect(r.error).toBeTruthy()
  })
  it('hands off to the rep with a reason', async () => {
    const { d, calls } = deps(); await runTool('hand_off_to_rep', { reason: 'Doctor asked for a discount' }, d)
    expect(calls.handoff).toEqual(['Doctor asked for a discount'])
    expect((await runTool('hand_off_to_rep', {}, d)).error).toBeTruthy()
  })
  it('tells the model when a tool fails, and about unknown tools', async () => {
    const { d } = deps({ getLastVisit: async () => { throw new Error('db down') } })
    expect(String((await runTool('get_last_visit', {}, d)).error)).toMatch(/db down/)
    expect((await runTool('delete_everything', {}, d)).error).toMatch(/Unknown tool/)
  })
  it('turns a confirmed draft into exactly what the app already saves, and it passes the app\'s own validation', () => {
    const draft = VisitDraft.parse({ note: 'Asked for data.', reaction: 'resistant', products: ['ORS'], next_action: 'Call Friday', committed: false })
    const fb = draftToFeedback(draft, { repId: '11111111-1111-4111-8111-111111111111', doctorId: '22222222-2222-4222-8222-222222222222' })
    expect(fb.reaction).toBe('not_interested'); expect(fb.note).toContain('Next: Call Friday'); expect(fb.note).toContain('Products: ORS')
    expect(FeedbackBody.safeParse(fb).success).toBe(true)
    expect(draftToFeedback({ ...draft, reaction: 'interested' }, { repId: 'a', doctorId: 'b' }).reaction).toBe('engaged')
  })
})

describe('system instruction', () => {
  it('sets the language, the grounding rule and the rep-confirms rule', () => {
    const s = buildSystemInstruction({ repName: 'Karthik S', doctorName: 'Dr. Priya', specialty: 'Paediatrics', language: 'ta' })
    expect(s).toContain('Speak Tamil'); expect(s).toContain('get_last_visit'); expect(s).toContain('tap Save'); expect(s).toContain('hand_off_to_rep')
    expect(s).toContain('Never invent')
  })
})
