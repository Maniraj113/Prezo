// Picks the research topic for the academic angle from what we know about THIS doctor.
// Priority: a concern the doctor raised, then the therapy area the rep discussed last, then a keyword in the visit notes,
// then the specialty list (rotated by date so it is not the same paper every day).
import type { DoctorContext } from '../contract.js'
import { pickTopic } from '../tools/pubmed.js'

const POPULATION: Record<string, string> = { Paediatrics: 'children', Diabetology: 'type 2 diabetes India' }

/** Therapy area -> a specific, searchable topic. */
const AREA_TOPICS: Record<string, (pop: string) => string> = {
  'vitamin d': (p) => `vitamin D supplementation ${p}`,
  calcium: (p) => `calcium intake and bone health ${p}`,
  zinc: (p) => `zinc supplementation ${p}`,
  ors: (p) => `oral rehydration therapy ${p}`,
  antidiabetic: () => 'recent trials in type 2 diabetes drug therapy India',
  neuropathy: () => 'diabetic peripheral neuropathy treatment',
}

/** Words in visit notes that point at a clinical topic. */
const NOTE_KEYWORDS: [RegExp, string][] = [
  [/\b(diarrh|ors|dehydrat)/i, 'diarrhoea and oral rehydration in children'],
  [/\b(vaccin|immuni[sz])/i, 'childhood vaccination coverage India'],
  [/\b(vitamin|rickets)/i, 'vitamin D deficiency'],
  [/\b(asthma|wheez)/i, 'paediatric asthma management'],
  [/\b(neuropath|numbness|tingling)/i, 'diabetic peripheral neuropathy'],
  [/\b(cgm|glucose monitor|sensor)/i, 'continuous glucose monitoring type 2 diabetes'],
  [/\b(hba1c|sugar control|glycaemic)/i, 'glycaemic control in type 2 diabetes India'],
]

export interface AcademicTopic { topic: string; reason: string }

export function deriveAcademicTopic(d: DoctorContext, date: string): AcademicTopic {
  const pop = POPULATION[d.specialty] ?? 'patients'
  const concern = d.open_signals.find((s) => s.type === 'concern')
  if (concern) {
    const c = concern.detail.replace(/^(concerned|worried) (about|with)\s+/i, '').slice(0, 80)
    const mentionsPatients = /\b(child|children|toddler|infant|neonat|adult|patient|elderly)/i.test(c)
    return { topic: mentionsPatients ? c : `${c} ${pop}`.trim(), reason: 'a concern the doctor raised' }
  }
  for (const prod of d.recent_products) {
    const f = prod.category ? AREA_TOPICS[prod.category.toLowerCase()] : undefined
    if (f) return { topic: f(pop), reason: `therapy area discussed last visit: ${prod.category}` }
  }
  const notes = [...d.last_notes, d.last_promise ?? ''].join(' ')
  for (const [re, topic] of NOTE_KEYWORDS) if (re.test(notes)) return { topic, reason: 'a topic in the last visit notes' }
  return { topic: pickTopic(d.specialty, d.doctor_id + date), reason: 'specialty topic, rotated daily' }
}

/** Search links the rep can open to read more on the same topic. */
export function moreLinks(topic: string, date: string) {
  const year = Number(date.slice(0, 4)) - 1
  return [
    { name: 'Google Scholar', url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}&as_ylo=${year}&scisbd=1` },
    { name: 'PubMed', url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(topic)}&sort=date` },
  ]
}
