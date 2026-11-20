// News: local trending, interest-based, and important (health and policy) news.
// Mock mode: sample items. Live mode: Gemini with Google Search grounding, citations required.
import type { Evidence, ToolCall } from '../agent/types.js'
import type { Llm } from '../llm/types.js'
import { GENERAL_NEWS, HEALTH_NEWS, INTEREST_NEWS } from '../fixtures/index.js'

export function newsMock(call: ToolCall): Evidence[] {
  const kind = call.args.kind || 'local_trending'
  const place = call.args.place || 'your city'
  const interest = (call.args.interest || '').toLowerCase()
  let name = GENERAL_NEWS.name, url = GENERAL_NEWS.url, title = `Sample: today's trending local news for ${place}`, topic = `news from ${place}`
  if (kind === 'interest' && INTEREST_NEWS[interest]) {
    name = INTEREST_NEWS[interest].name; url = INTEREST_NEWS[interest].url
    title = `Sample: today's ${interest} news`; topic = `${interest} news`
  } else if (kind === 'important') {
    name = HEALTH_NEWS.name; url = HEALTH_NEWS.url
    title = 'Sample: important health and policy news this week'; topic = 'health and policy news'
  } else if (kind === 'local_context') {
    name = HEALTH_NEWS.name; url = HEALTH_NEWS.url
    title = `Sample: official local context for ${place}`; topic = `local context in ${place}`
  }
  return [{
    id: `news:sample:${kind}:${interest || place}`,
    angle: call.angle,
    kind: 'news',
    title,
    snippet: 'Sample item. In live mode this is a current headline found with Google Search grounding, with its citation.',
    source_name: name,
    url,
    topic,
    sample: true,
  }]
}

const KIND_PROMPT: Record<string, (c: ToolCall) => string> = {
  local_trending: (c) => `What are the 3 most talked-about, non-controversial local stories in ${c.args.place || 'the city'} in the last 48 hours? Prefer events, culture, sport, weather, infrastructure, technology.`,
  interest: (c) => `What are the 3 most notable recent ${c.args.interest || 'general interest'} news items today${c.args.place ? ` (prefer India, relevant to ${c.args.place})` : ''}?`,
  important: () => 'What are the 3 most important healthcare or health-policy news items in India this week that a practising doctor would want to know?',
  local_context: (c) => `What is the current seasonal or local public-health context in ${c.args.place || 'the city'} this month, from official sources?`,
}

/** Splits the answer into bullet lines and attaches citations using the grounding supports (byte offsets). */
export function attachCitations(
  text: string,
  chunks: { uri: string; title: string }[],
  supports: { start: number; end: number; chunkIndices: number[] }[],
): { line: string; chunks: { uri: string; title: string }[] }[] {
  const buf = Buffer.from(text, 'utf8')
  const results: { line: string; chunks: { uri: string; title: string }[] }[] = []
  let offset = 0
  for (const rawLine of text.split('\n')) {
    const lineBytes = Buffer.byteLength(rawLine, 'utf8')
    const start = offset, end = offset + lineBytes
    offset = end + 1
    const line = rawLine.replace(/^[\s\-*\d.]+/, '').trim()
    if (line.length < 15) continue
    const idx = new Set<number>()
    for (const s of supports) if (s.start < end && s.end > start) s.chunkIndices.forEach((i) => idx.add(i))
    const cited = [...idx].map((i) => chunks[i]).filter(Boolean)
    if (cited.length) results.push({ line, chunks: cited })
  }
  void buf
  return results
}

export async function newsLive(call: ToolCall, llm: Llm): Promise<Evidence[]> {
  if (!llm.grounded) return []
  const kind = call.args.kind || 'local_trending'
  const prompt = (KIND_PROMPT[kind] ?? KIND_PROMPT.local_trending)(call)
  const r = await llm.grounded({
    system: 'You are a careful news researcher. Answer in English as a short bullet list, one line per item: "headline: one-sentence summary". Use only what the search results say. Avoid politics, crime, religion disputes, accidents and disasters. If nothing suitable is found, say so.',
    user: prompt,
  })
  return attachCitations(r.text, r.chunks, r.supports).slice(0, 3).map((x, i) => ({
    id: `news:${kind}:${i}:${x.chunks[0].uri.slice(-12)}`,
    angle: call.angle,
    kind: 'news' as const,
    title: x.line.split(':')[0].slice(0, 140),
    snippet: x.line.slice(0, 400),
    source_name: x.chunks[0].title || 'Web',
    url: x.chunks[0].uri,
    topic: call.args.interest || call.args.place,
  }))
}
