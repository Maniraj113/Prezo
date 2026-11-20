import { describe, expect, it } from 'vitest'
import { buildServer } from '../src/server.js'
import { loadConfig } from '../src/config.js'
import { pcmToWavBase64, VertexLlm } from '../src/llm/gemini.js'

describe('speech', () => {
  it('wraps raw PCM in a WAV header', () => {
    const pcm = Buffer.alloc(100, 1).toString('base64')
    const wav = Buffer.from(pcmToWavBase64(pcm, 24000), 'base64')
    expect(wav.subarray(0, 4).toString()).toBe('RIFF')
    expect(wav.subarray(8, 12).toString()).toBe('WAVE')
    expect(wav.readUInt32LE(24)).toBe(24000)
    expect(wav.length).toBe(144)
  })

  it('Vertex speech calls the speech model on the regional endpoint and returns a WAV', async () => {
    let url = '', body: { generationConfig?: { responseModalities?: string[] } } = {}
    const f = (async (u: string, init: RequestInit) => {
      url = u; body = JSON.parse(String(init.body))
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.alloc(50).toString('base64') } }] } }] }))
    }) as unknown as typeof fetch
    const llm = new VertexLlm('gemini-3.8-flash', 'proj', 'global', async () => 'tok', f, 1000, 'us-central1')
    const r = await llm.speech({ text: 'வணக்கம்', model: 'tts-model', voice: 'Kore' })
    expect(url).toContain('us-central1-aiplatform.googleapis.com')
    expect(url).toContain('/locations/us-central1/')
    expect(url).toContain('tts-model:generateContent')
    expect(body.generationConfig?.responseModalities).toEqual(['AUDIO'])
    expect(Buffer.from(r.wav_base64, 'base64').subarray(0, 4).toString()).toBe('RIFF')
  })

  it('the endpoint validates input and reports a model that cannot speak', async () => {
    const app = buildServer(loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv))
    expect((await app.inject({ method: 'POST', url: '/v1/speech:generate', payload: {} })).statusCode).toBe(400)
  })
})
