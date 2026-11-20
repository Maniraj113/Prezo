import { describe, expect, it } from 'vitest'
import { deriveAcademicTopic, moreLinks } from '../src/agent/topic.js'
import { makeDefaultPlan } from '../src/agent/agent.js'
import { doctor } from './helpers.js'

describe('academic topic comes from this doctor, not a fixed list', () => {
  it('uses a concern the doctor raised first', () => {
    const t = deriveAcademicTopic(doctor({ open_signals: [{ type: 'concern', detail: 'Worried about recurring diarrhoea in toddlers' }] }), '2026-11-20')
    expect(t.topic.toLowerCase()).toContain('diarrhoea')
    expect(t.reason).toMatch(/concern/)
  })
  it('uses the therapy area the rep discussed last', () => {
    const t = deriveAcademicTopic(doctor({ open_signals: [], recent_products: [{ name: 'Vitaboost D3 Drops', category: 'Vitamin D' }] }), '2026-11-20')
    expect(t.topic).toBe('vitamin D supplementation children')
    expect(t.reason).toMatch(/Vitamin D/)
  })
  it('uses a keyword from the last visit notes', () => {
    const t = deriveAcademicTopic(doctor({ open_signals: [], last_notes: ['Many children with wheezing this month'] }), '2026-11-20')
    expect(t.topic).toMatch(/asthma/i)
  })
  it('differs between doctors with different histories', () => {
    const a = deriveAcademicTopic(doctor({ open_signals: [], recent_products: [{ name: 'Rehydra Sachet', category: 'ORS' }] }), '2026-11-20').topic
    const b = deriveAcademicTopic(doctor({ open_signals: [], recent_products: [{ name: 'Calcigrow Syrup', category: 'Calcium' }] }), '2026-11-20').topic
    expect(a).not.toBe(b)
  })
  it('falls back to the specialty list only when nothing else is known', () => {
    expect(deriveAcademicTopic(doctor({ open_signals: [] }), '2026-11-20').reason).toMatch(/specialty/)
  })
  it('plans both PubMed and Google Scholar discovery for the academic angle with that topic', () => {
    const d = doctor({ open_signals: [], recent_products: [{ name: 'Vitaboost D3 Drops', category: 'Vitamin D' }] })
    const plan = makeDefaultPlan(['academic'], d, '2026-11-20', [])
    expect(plan.map((c) => c.tool).sort()).toEqual(['pubmed', 'scholar'])
    expect(plan.every((c) => c.args.topic === 'vitamin D supplementation children')).toBe(true)
  })
  it('gives Google Scholar and PubMed search links for the same topic', () => {
    const l = moreLinks('vitamin D supplementation children', '2026-11-20')
    expect(l[0].url).toContain('scholar.google.com/scholar?q=vitamin%20D%20supplementation%20children')
    expect(l[0].url).toContain('as_ylo=2025')
    expect(l[1].url).toContain('pubmed.ncbi.nlm.nih.gov')
  })
})
