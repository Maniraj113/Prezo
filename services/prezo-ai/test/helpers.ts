import { ContextPack, type DoctorContext } from '../src/contract.js'
import { loadConfig } from '../src/config.js'

export const mockConfig = () => loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv)

export function doctor(over: Partial<DoctorContext> = {}): DoctorContext {
  return {
    doctor_id: 'd1', specialty: 'Paediatrics', age_band: 'younger',
    locality: { area: 'T Nagar', city: 'Chennai' },
    interests: ['cricket', 'gaming'], workload: 'high', preferred_language: 'en',
    open_signals: [{ type: 'new_clinic', detail: 'Planning to open a new clinic soon' }],
    last_notes: [], recently_used_angles: [], recent_products: [],
    ...over,
  }
}

export function pack(docs: DoctorContext[] = [doctor()], language: 'en' | 'ta' | 'ml' | 'hi' = 'en', strengths = ['cricket', 'tech']) {
  return ContextPack.parse({ viewer: { rep_id: 'r1', language, strengths }, date: '2026-11-20', doctors: docs })
}
