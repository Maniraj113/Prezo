// News: local trending, interest-based, and important (health and policy) news.
// Mock mode: clearly marked demo items that show the SHAPE of a real item. Live mode: Gemini with Google Search
// grounding, asked for specific, dated facts, with citations. The exact article link is resolved from the citation.
import type { Evidence, ToolCall } from '../agent/types.js'
import type { Llm } from '../llm/types.js'
import { resolveUrl } from '../agent/sourceCheck.js'
import { GENERAL_NEWS, HEALTH_NEWS, INTEREST_NEWS } from '../fixtures/index.js'

type FetchLike = typeof fetch

const DEMO = '[Demo] '

export function newsMock(call: ToolCall): Evidence[] {
  const kind = call.args.kind || 'local_trending'
  const place = call.args.place || 'your city'
  const interest = (call.args.interest || '').toLowerCase()
  let src = GENERAL_NEWS, title: string, facts: string[], topic: string
  if (kind === 'interest' && interest === 'cricket') {
    src = INTEREST_NEWS.cricket; topic = 'cricket'
    title = `${DEMO}Team A beat Team B by 5 wickets in last night's match`
    facts = [`${DEMO}Result: Team A won by 5 wickets with 12 balls to spare`, `${DEMO}Top performer: Player X scored 87 off 64 balls`, `${DEMO}Next match: [date] at [venue]`]
  } else if (kind === 'interest') {
    src = INTEREST_NEWS[interest] ?? GENERAL_NEWS; topic = interest || 'your interest'
    title = `${DEMO}The biggest ${topic} story today: [what happened, in one line]`
    facts = [`${DEMO}What happened: [the key event, with names]`, `${DEMO}The number that matters: [score, price, date or count]`, `${DEMO}Why people are talking about it: [reason]`]
  } else if (kind === 'important') {
    src = HEALTH_NEWS; topic = 'health and policy news'
    title = `${DEMO}Important health update this week: [what changed]`
    facts = [`${DEMO}What changed: [the new rule or announcement]`, `${DEMO}Who it affects: [doctors, clinics or patients]`, `${DEMO}Effective from: [date]`]
  } else if (kind === 'local_context') {
    src = HEALTH_NEWS; topic = `local context in ${place}`
    title = `${DEMO}This month in ${place}: [seasonal or local health pattern]`
    facts = [`${DEMO}What is being seen: [illness or trend] in ${place}`, `${DEMO}Source of the update: [official body]`, `${DEMO}What clinics are advised: [advice]`]
  } else {
    topic = `news from ${place}`
    title = `${DEMO}Trending in ${place} today: [the local story]`
    facts = [`${DEMO}What happened: [event] at [place]`, `${DEMO}When: [date and time]`, `${DEMO}Why it matters locally: [reason]`]
  }
  return [{
    id: `news:sample:${kind}:${interest || place}`, angle: call.angle, kind: 'news', title,
    snippet: facts.join('; '), facts, source_name: src.name, url: src.url, topic, sample: true,
  }]
}

/** Prompts ask for SPECIFIC, dated facts, so the card carries real information and not a vague topic. */
const INTEREST_QUERY: Record<string, string> = {
  cricket: 'the result of the most recent international or IPL cricket match involving India (or the most notable match in the last 48 hours): the teams, the final score or margin, the standout performers',
  football: 'the result of the most notable football match in the last 48 hours: the teams, the score, the goalscorers',
  gaming: 'the biggest video-gaming news this week (new game releases, trailers, major updates): the title, the release date, what is new',
  tech: 'the biggest consumer technology news this week (launches, announcements): the product, the company, the key specification or price',
  travel: 'a notable travel story this week relevant to India (new routes, destinations, travel rules or events): where, what, when',
  fitness: 'a notable fitness or sport-science story this week: what was reported, by whom, the key finding',
  music: 'the biggest music news this week in India (releases, concerts, awards): the artist, the event, the date',
  movies: 'the most talked-about film release or box-office result this week in India: the film, the numbers, the cast',
  investments: 'the key stock-market or personal-finance headline in India today: the index move, the number, the reason',
  startups: 'the most notable Indian startup funding or launch story this week: the company, the amount, the investors',
  temples: 'a notable festival, temple or pilgrimage story in South India this week: the place, the event, the dates',
  heritage: 'a notable heritage or cultural story in South India this week: the place, the event, the dates',
  history: 'a notable history or archaeology story from India this week: what was found or announced, where, by whom',
}

const LINE_FORMAT = 'Return EXACTLY 3 lines and nothing else. Each line: HEADLINE || FACT; FACT; FACT || DATE. The HEADLINE states exactly what happened (names, numbers, scores). Give 3 concrete facts with names, numbers and places. DATE is YYYY-MM-DD, or "unknown". Use only what the search results say.'

const KIND_PROMPT: Record<string, (c: ToolCall) => string> = {
  local_trending: (c) => `What are the 3 most talked-about, non-controversial local stories in ${c.args.place || 'the city'} in the last 48 hours? Prefer events, culture, sport, weather, infrastructure, technology. ${LINE_FORMAT}`,
  interest: (c) => `What is ${INTEREST_QUERY[(c.args.interest || '').toLowerCase()] ?? `the most notable recent news about ${c.args.interest || 'a popular topic'} in India`}? Give 3 separate recent items. ${LINE_FORMAT}`,
  important: () => `What are the 3 most important healthcare or health-policy news items in India this week that a practising doctor would want to know? ${LINE_FORMAT}`,
  local_context: (c) => `What is the current seasonal or local public-health context in ${c.args.place || 'the city'} this month, from official sources? ${LINE_FORMAT}`,
}

const stripMarker = (l: string) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()

/** Splits the answer into lines and attaches citations using the grounding supports (byte offsets). */
export function attachCitations(
  text: string,
  chunks: { uri: string; title: string }[],
  supports: { start: number; end: number; chunkIndices: number[] }[],
): { line: string; chunks: { uri: string; title: string }[] }[] {
  const results: { line: string; chunks: { uri: string; title: string }[] }[] = []
  let offset = 0
  for (const rawLine of text.split('\n')) {
    const lineBytes = Buffer.byteLength(rawLine, 'utf8')
    const start = offset, end = offset + lineBytes
    offset = end + 1
    const line = stripMarker(rawLine)
    if (line.length < 15) continue
    const idx = new Set<number>()
    for (const s of supports) if (s.start < end && s.end > start) s.chunkIndices.forEach((i) => idx.add(i))
    let cited = [...idx].map((i) => chunks[i]).filter(Boolean)
    if (!cited.length && chunks.length > 0) cited = [chunks[0]]
    if (cited.length) results.push({ line, chunks: cited })
  }
  return results
}

/** "HEADLINE || FACT; FACT; FACT || DATE" -> parts. Falls back to the whole line as the headline. */
export function parseItemLine(line: string): { headline: string; facts: string[]; date?: string } {
  const parts = line.split('||').map((p) => p.trim())
  if (parts.length >= 2) {
    const date = parts[2] && /^\d{4}-\d{2}-\d{2}$/.test(parts[2]) ? parts[2] : undefined
    return { headline: parts[0].slice(0, 280), facts: parts[1].split(/;\s*/).map((f) => f.trim()).filter(Boolean).slice(0, 4), date }
  }
  const [head, ...rest] = line.split(/:\s+/)
  return { headline: head.slice(0, 280), facts: rest.length ? [rest.join(': ')] : [] }
}

export async function newsLive(call: ToolCall, llm: Llm, fetchImpl: FetchLike = fetch, timeoutMs = 6000): Promise<Evidence[]> {
  if (!llm.grounded) return []
  const kind = call.args.kind || 'local_trending'
  const r = await llm.grounded({
    system: 'You are a careful news researcher. Answer in English with exactly the requested line format. Be specific: names, numbers, scores, dates. Avoid politics, crime, religion disputes, accidents and disasters. If nothing suitable is found, return no lines.',
    user: `Today's date is ${call.args.date || new Date().toISOString().slice(0, 10)}. Only use items from the days just before this date.\n` + (KIND_PROMPT[kind] ?? KIND_PROMPT.local_trending)(call),
  })
  const items = attachCitations(r.text, r.chunks, r.supports).slice(0, 3)
  return Promise.all(items.map(async (x, i) => {
    const p = parseItemLine(x.line)
    // Replace Google's redirect link with the exact article link when it can be resolved.
    const final = await resolveUrl(x.chunks[0].uri, fetchImpl, timeoutMs)
    return {
      id: `news:${kind}:${i}:${x.chunks[0].uri.slice(-10)}`,
      angle: call.angle,
      kind: 'news' as const,
      title: p.headline,
      snippet: (p.facts.length ? p.facts.join('; ') : p.headline).slice(0, 600),
      facts: p.facts,
      source_name: x.chunks[0].title || 'Web',
      url: final,
      published: p.date,
      topic: call.args.interest || call.args.place,
    }
  }))
}
