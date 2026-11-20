// Research brief: BEFORE searching, work out who this doctor is and what to search for.
// The model decides this from the doctor's own details (and, when it is allowed to, a Google Search of their public
// professional profile). There are no per-specialty tables: a surgeon, a paediatrician and a dermatologist all go through
// the same step and get different searches because they are different doctors.
import type { DoctorContext } from '../contract.js'
import type { Llm } from '../llm/types.js'

export interface Brief {
  /** Who the doctor is, from public professional sources. May be "unknown". */
  profile: string
  /** How to approach this doctor, for example evidence-first. */
  persona: string
  academic_query: string
  news_query: string
  local_query: string
  interest_query: string
  /** Interests the doctor's public professional profile states. Empty when none were found. Never guessed. */
  interests: string[]
  /** True when the model produced the brief; false when it is the plain fallback. */
  from_model: boolean
}

const KEYS = ['PROFILE', 'PERSONA', 'INTERESTS', 'ACADEMIC_QUERY', 'NEWS_QUERY', 'LOCAL_QUERY', 'INTEREST_QUERY'] as const

export const RESEARCH_SYSTEM = `You prepare a research brief for a medical representative who is about to meet ONE doctor in India.
Use Google Search to learn who this doctor is from public professional sources: their field and sub-specialty, the hospital or clinic, their role (for example practising surgeon, academic, journal editor), and what they work on. Use only what sources say. If you cannot find the person, say "unknown" and rely on the details given.
Also judge seniority: use the years of experience if the sources give them; otherwise estimate years in practice as roughly age_years minus 25. Let seniority shape the PERSONA (for example a senior academic wants evidence and brevity; a young doctor may like practical tips).
For INTERESTS, list only personal interests, hobbies or passions that public sources actually state about this doctor (sport, music, travel, causes, writing). If the sources state none, write "none". Never infer interests from age or profession.
Then decide what to SEARCH FOR so that every result is SPECIFICALLY relevant to this doctor and not generic.
Rules for the queries:
- ACADEMIC_QUERY: recent peer-reviewed research in this doctor's own field and sub-specialty, shaped by their concerns, what the representative discussed last, and their role.
- NEWS_QUERY: recent news from THIS doctor's own professional field (techniques, devices, guidelines, trials, conferences, institutions in their field). Not general health policy, medical-college administration or fees, unless it directly changes this doctor's practice.
- LOCAL_QUERY: something happening around the doctor's hospital, city or region that matters to their kind of practice.
- INTEREST_QUERY: a search for current news on the doctor's personal interest, or "none" if there is no interest.
Return EXACTLY these seven lines and nothing else, each as KEY: value on one line:
PROFILE: ...
PERSONA: ...
INTERESTS: comma-separated, or none
ACADEMIC_QUERY: ...
NEWS_QUERY: ...
LOCAL_QUERY: ...
INTEREST_QUERY: ...`

/** Plain strings built from the inputs. Not smart, but never wrong about who the doctor is, and not tied to any specialty. */
export function fallbackBrief(d: DoctorContext): Brief {
  const concern = d.open_signals.find((s) => s.type === 'concern')?.detail.replace(/^(concerned|worried) (about|with)\s+/i, '')
  const area = d.recent_products.find((p) => p.category)?.category
  const where = [d.institution, d.locality.area, d.locality.city].filter(Boolean).join(' ')
  return {
    profile: 'unknown', persona: 'Keep it short and factual.',
    interests: [],
    academic_query: [concern ?? area, d.specialty, 'recent clinical research India'].filter(Boolean).join(' '),
    news_query: `${d.specialty} news India this week`,
    local_query: where ? `${where} news this week` : `${d.specialty} India this month`,
    interest_query: d.interests[0] ? `${d.interests[0]} news India this week` : 'none',
    from_model: false,
  }
}

/** "cricket, travel" -> ["cricket","travel"]; "none" or unusable -> []. */
function parseInterests(raw?: string): string[] {
  if (!raw || /^\s*(none|unknown|n\/a|not found)\b/i.test(raw)) return []
  return [...new Set(raw.split(/[,;]/).map((x) => x.trim().toLowerCase().replace(/[.]+$/, '')).filter((x) => x.length > 1 && x.length <= 40))].slice(0, 5)
}

export function parseBrief(text: string, d: DoctorContext): Brief {
  const base = fallbackBrief(d)
  const get = (k: string) => new RegExp(`^\\s*[*#-]*\\s*${k}\\s*[*]*\\s*:\\s*(.+)$`, 'im').exec(text)?.[1]?.replace(/\*+/g, '').trim()
  const v = Object.fromEntries(KEYS.map((k) => [k, get(k)])) as Record<(typeof KEYS)[number], string | undefined>
  const ok = (x?: string) => !!x && x.length > 3 && x.length < 400
  if (!ok(v.ACADEMIC_QUERY) || !ok(v.NEWS_QUERY)) return base
  return {
    profile: (v.PROFILE ?? 'unknown').slice(0, 400), persona: (v.PERSONA ?? base.persona).slice(0, 200),
    interests: parseInterests(v.INTERESTS),
    academic_query: v.ACADEMIC_QUERY!, news_query: v.NEWS_QUERY!,
    local_query: ok(v.LOCAL_QUERY) ? v.LOCAL_QUERY! : base.local_query,
    interest_query: ok(v.INTEREST_QUERY) ? v.INTEREST_QUERY! : base.interest_query,
    from_model: true,
  }
}

export async function researchBrief(d: DoctorContext, date: string, llm: Llm, warnings: string[]): Promise<Brief> {
  if (!llm.grounded) return fallbackBrief(d)
  try {
    const r = await llm.grounded({ system: RESEARCH_SYSTEM, user: `Today's date is ${date}.\nDOCTOR DETAILS:\n${JSON.stringify(d)}` })
    const b = parseBrief(r.text, d)
    if (!b.from_model) warnings.push('research brief could not be read: using plain queries')
    return b
  } catch (e) {
    warnings.push(`research brief failed: ${String((e as Error).message).slice(0, 80)}`)
    return fallbackBrief(d)
  }
}

/** Search links for reading more, built from the brief's own academic query. */
export function moreLinks(topic: string, date: string) {
  const year = Number(date.slice(0, 4)) - 1
  return [
    { name: 'Google Scholar', url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}&as_ylo=${year}&scisbd=1` },
    { name: 'PubMed', url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(topic)}&sort=date` },
  ]
}
