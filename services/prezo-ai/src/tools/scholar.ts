// Google Scholar-style discovery. Google Scholar has no official API and blocks scraping, so we do NOT scrape it.
// We ask Gemini with Google Search grounding for recent papers on the topic, and take the real article links from the citations.
import type { Evidence, ToolCall } from '../agent/types.js'
import type { Llm } from '../llm/types.js'
import { attachCitations, parseItemLine } from './news.js'
import { resolveUrl } from '../agent/sourceCheck.js'

export async function scholarLive(call: ToolCall, llm: Llm, fetchImpl: typeof fetch, timeoutMs: number): Promise<Evidence[]> {
  const topic = call.args.topic
  if (!topic || !llm.grounded) return []
  const r = await llm.grounded({
    system: 'You are a careful medical literature researcher. Use only what the search results say. If nothing suitable is found, return no lines.',
    user: `Today's date is ${call.args.date || new Date().toISOString().slice(0, 10)}. Find 3 recent peer-reviewed papers (published in the last 18 months, newest first) on: ${topic}. Prefer papers indexed in Google Scholar from reputable journals, and include Indian studies when they exist. ` +
      'Return EXACTLY 3 lines and nothing else. Each line: PAPER TITLE (JOURNAL, YEAR) || FINDING; FINDING; FINDING || DATE. ' +
      'Findings are concrete: study type, number of patients, the main result with numbers, and one practical point. DATE is YYYY-MM-DD, or "unknown".',
  })
  const items = attachCitations(r.text, r.chunks, r.supports).slice(0, 3)
  return Promise.all(items.map(async (x, i) => {
    const p = parseItemLine(x.line)
    const url = await resolveUrl(x.chunks[0].uri, fetchImpl, timeoutMs)
    return {
      id: `scholar:${i}:${x.chunks[0].uri.slice(-10)}`, angle: call.angle, kind: 'paper' as const,
      title: p.headline, snippet: (p.facts.length ? p.facts.join('; ') : p.headline).slice(0, 600), facts: p.facts,
      source_name: x.chunks[0].title || 'Journal', url, published: p.date, topic,
    }
  }))
}
