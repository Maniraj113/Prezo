import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildServer } from '../src/server.js'
import { loadConfig } from '../src/config.js'
import { Card } from '../src/contract.js'
import { doctor, pack } from './helpers.js'

process.env.NODE_ENV = 'test'

describe('HTTP API (mock mode, no token)', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = buildServer(loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv)); await app.ready() })
  afterAll(async () => { await app.close() })

  it('GET /health reports mode', async () => {
    const r = await app.inject({ method: 'GET', url: '/health' })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ status: 'ok', service: 'prezo-ai', mode: 'mock' })
  })

  it('GET /v1/schema publishes the contract as JSON Schema', async () => {
    const j = (await app.inject({ method: 'GET', url: '/v1/schema' })).json()
    expect(Object.keys(j)).toEqual(['context_pack', 'card', 'signals_request'])
    expect(j.context_pack.type).toBe('object')
  })

  it('POST /v1/cards:generate returns valid cards for several doctors', async () => {
    const docs = [doctor({ doctor_id: 'a' }), doctor({ doctor_id: 'b', specialty: 'Diabetology', age_band: 'senior', interests: ['temples'], open_signals: [] })]
    const r = await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: pack(docs) })
    expect(r.statusCode).toBe(200)
    const body = r.json()
    expect(body.failures).toEqual([])
    expect(body.cards).toHaveLength(2)
    body.cards.forEach((c: unknown) => expect(() => Card.parse(c)).not.toThrow())
    expect(body.meta.mode).toBe('mock')
  })

  it('reports a failure (not a crash) for a doctor with too little context', async () => {
    const thin = doctor({ doctor_id: 'thin', locality: {}, interests: [], age_band: 'unknown', open_signals: [] })
    const r = await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: pack([thin, doctor({ doctor_id: 'ok' })]) })
    const body = r.json()
    expect(body.cards.map((c: { doctor_id: string }) => c.doctor_id)).toEqual(['ok'])
    expect(body.failures[0]).toMatchObject({ doctor_id: 'thin' })
  })

  it('rejects an invalid context pack with 400 and does not leak internals', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: { viewer: {}, doctors: [] } })
    expect(r.statusCode).toBe(400)
    expect(r.json().error.code).toBe('invalid_context_pack')
  })

  it('POST /v1/signals:extract returns signals', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/signals:extract', payload: { note: 'Planning a new clinic. Loves cricket.' } })
    expect(r.statusCode).toBe(200)
    expect(r.json().signals.map((s: { type: string }) => s.type)).toEqual(expect.arrayContaining(['new_clinic', 'interest']))
  })
})

describe('HTTP API auth', () => {
  it('requires the bearer token when one is configured, except /health', async () => {
    const app = buildServer(loadConfig({ AI_MODE: 'mock', AI_SERVICE_TOKEN: 's3cret' } as NodeJS.ProcessEnv)); await app.ready()
    expect((await app.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200)
    expect((await app.inject({ method: 'POST', url: '/v1/signals:extract', payload: { note: 'x' } })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/v1/signals:extract', payload: { note: 'cricket' }, headers: { authorization: 'Bearer s3cret' } })).statusCode).toBe(200)
    await app.close()
  })
})
