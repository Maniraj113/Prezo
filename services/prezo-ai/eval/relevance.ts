// Relevance checks for a talk card. Plain code, no model. It answers one question per angle:
// "is this about THIS doctor (specialty, place, interest), or is it generic?"
// Used to measure the live service before and after a change, and as a gate in tests.
import type { Angle, DoctorContext } from '../src/contract.js'

/** Words that show an item is about a specialty. Lowercase. */
export const SPECIALTY_KEYWORDS: Record<string, string[]> = {
  Orthopaedics: ['orthop', 'fracture', 'arthroplasty', 'joint replacement', 'knee', 'hip', 'spine', 'spinal', 'trauma', 'bone', 'ligament', 'acl', 'implant', 'osteo', 'arthroscop', 'sports injur', 'musculoskeletal', 'limb', 'surgeon', 'surgery', 'surgical', 'rehabilitation', 'physiotherapy'],
  Paediatrics: ['paediatric', 'pediatric', 'child', 'children', 'infant', 'neonat', 'newborn', 'toddler', 'vaccin', 'immunis', 'immuniz', 'adolescent'],
  Diabetology: ['diabet', 'glucose', 'glyc', 'insulin', 'hba1c', 'sglt2', 'metformin', 'cgm', 'neuropathy', 'obesity'],
  Cardiology: ['cardi', 'heart', 'coronary', 'hypertension', 'blood pressure', 'angioplasty', 'stent', 'arrhythm', 'lipid', 'statin'],
  Gynaecology: ['gynae', 'gynec', 'obstet', 'pregnan', 'maternal', 'fertility', 'pcos', 'menopaus', 'antenatal', 'caesarean', 'cesarean'],
  'General Physicians': ['primary care', 'fever', 'infection', 'hypertension', 'diabet', 'antibiotic', 'respiratory'],
}

/** Topics that are health-policy noise for a specialist unless they also mention the specialty. */
export const GENERIC_POLICY = /\b(fees?|fee hike|tuition|seats?|admissions?|counselling|counseling|gst|tax(es)?|salary|stipend|strike|election|budget|nmc|neet|college(s)?|hostel|cut-?off|rank)\b/i

export type Verdict = 'relevant' | 'generic' | 'off_topic' | 'unchecked'
export interface AngleScore { type: string; verdict: Verdict; reason: string; headline: string }

const textOf = (a: Angle) => [a.headline, ...a.know, a.spark, a.source.name].filter(Boolean).join(' ').toLowerCase()
const hit = (text: string, words: string[]) => words.filter((w) => w && text.includes(w.toLowerCase()))

export interface Fixture {
  id: string
  label: string
  doctor: DoctorContext
  /** Words that mean "this is about the doctor's place": city, area, hospital. */
  placeWords: string[]
}

export function scoreAngle(a: Angle, f: Fixture): AngleScore {
  const t = textOf(a)
  const spec = hit(t, SPECIALTY_KEYWORDS[f.doctor.specialty] ?? [])
  const place = hit(t, f.placeWords)
  const base = { type: a.type, headline: a.headline ?? '' }
  switch (a.type) {
    case 'academic':
      return spec.length ? { ...base, verdict: 'relevant', reason: `about the specialty (${spec[0]})` } : { ...base, verdict: 'off_topic', reason: 'paper is not about this specialty' }
    case 'news':
      if (spec.length) return { ...base, verdict: 'relevant', reason: `specialty news (${spec[0]})` }
      if (place.length) return { ...base, verdict: 'relevant', reason: `local news (${place[0]})` }
      return { ...base, verdict: 'generic', reason: GENERIC_POLICY.test(t) ? 'generic health-policy item (not about this specialty)' : 'not about the specialty or the place' }
    case 'local':
      return place.length || spec.length ? { ...base, verdict: 'relevant', reason: `about the place (${(place[0] ?? spec[0])})` } : { ...base, verdict: 'generic', reason: 'not about this place' }
    case 'personal': {
      const interests = hit(t, f.doctor.interests)
      return interests.length ? { ...base, verdict: 'relevant', reason: `matches interest (${interests[0]})` } : { ...base, verdict: 'unchecked', reason: 'interest not confirmed in text' }
    }
    default:
      return { ...base, verdict: 'unchecked', reason: 'comes from the rep’s own notes' }
  }
}

export interface CardScore { fixture: string; angles: AngleScore[]; checked: number; relevant: number; pass: boolean; why: string }

/** A card passes when the academic and news angles (the two that must be specialist-relevant) both pass, and nothing checked is generic. */
export function scoreCard(angles: Angle[], f: Fixture): CardScore {
  const scored = angles.map((a) => scoreAngle(a, f))
  const checked = scored.filter((s) => s.verdict !== 'unchecked')
  const relevant = checked.filter((s) => s.verdict === 'relevant').length
  const must = scored.filter((s) => s.type === 'academic' || s.type === 'news')
  const failing = scored.filter((s) => s.verdict === 'generic' || s.verdict === 'off_topic')
  const pass = must.every((s) => s.verdict === 'relevant') && failing.length === 0
  return { fixture: f.id, angles: scored, checked: checked.length, relevant, pass, why: pass ? 'all checked angles are about this doctor' : failing.map((s) => `${s.type}: ${s.reason}`).join('; ') || 'a required angle is missing' }
}
