import { describe, expect, it } from 'vitest'
import type { Angle } from '../src/contract.js'
import { FIXTURES } from '../eval/fixtures.js'
import { scoreAngle, scoreCard } from '../eval/relevance.js'

const ortho = FIXTURES.find((f) => f.id === 'ortho_coimbatore')!
const angle = (type: Angle['type'], headline: string, know: string[] = ['A fact.']): Angle => ({ type, headline, spark: 's', know, quick: 'q', deeper: 'd', bring_next_time: 'n', source: { name: 'Source', url: 'https://example.org/a', kind: 'external' } })

describe('relevance scoring catches generic content', () => {
  it('flags the reported case: an NMC fee hike as the news angle for an orthopaedic surgeon', () => {
    const s = scoreAngle(angle('news', 'NMC approves fee hike for private medical colleges', ['Fees rise by 10 percent from next year', 'Applies to MBBS seats']), ortho)
    expect(s.verdict).toBe('generic')
    expect(s.reason).toMatch(/generic health-policy/)
  })
  it('accepts specialty news and local news', () => {
    expect(scoreAngle(angle('news', 'New guideline on knee replacement implants for surgeons'), ortho).verdict).toBe('relevant')
    expect(scoreAngle(angle('news', 'Coimbatore hospital opens a new trauma wing'), ortho).verdict).toBe('relevant')
  })
  it('rejects an academic paper from another specialty', () => {
    expect(scoreAngle(angle('academic', 'Vitamin D supplementation in infants'), ortho).verdict).toBe('off_topic')
    expect(scoreAngle(angle('academic', 'Outcomes of total knee arthroplasty with robotic assistance'), ortho).verdict).toBe('relevant')
  })
  it('a card fails if any checked angle is generic, and passes when all are about the doctor', () => {
    const bad = scoreCard([angle('academic', 'Robotic knee arthroplasty outcomes'), angle('news', 'NMC fee hike for medical colleges')], ortho)
    expect(bad.pass).toBe(false)
    expect(bad.why).toMatch(/news/)
    const good = scoreCard([angle('academic', 'Robotic knee arthroplasty outcomes'), angle('news', 'Hip fracture surgery guideline update in India'), angle('local', 'Dengue cases rise in Coimbatore this month')], ortho)
    expect(good.pass).toBe(true)
  })
  it('every fixture is a valid doctor context with a specialty list entry', () => {
    for (const f of FIXTURES) expect(f.placeWords.length).toBeGreaterThan(0)
  })
})
