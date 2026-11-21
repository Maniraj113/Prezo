import type { Config } from '../config.js'
import type { Llm } from '../llm/types.js'
import { newsLive, newsMock } from '../tools/news.js'
import { officialTool } from '../tools/official.js'
import { scholarLive } from '../tools/scholar.js'
import { pubmedLive, pubmedMock, type FetchLike } from '../tools/pubmed.js'
import type { Evidence, ToolCall, ToolRunner } from './types.js'

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('tool timeout')), ms))])

/**
 * Searches that do not depend on one particular doctor are shared: every paediatrician in Chennai on the same day
 * reuses one "paediatrics news this week" search, and every cricket fan reuses one cricket search. This is what keeps
 * the cost of a card close to the cost of writing it. The cache lives in memory and expires (SEARCH_CACHE_MINUTES).
 */
export function cacheKey(call: ToolCall): string | null {
  if (call.tool === 'official') return null
  const a = call.args
  switch (call.tool === 'news' ? a.kind : call.tool) {
    case 'specialist': return `news|specialist|${a.query}|${a.date}`
    case 'interest': return `news|interest|${a.interest}|${a.query ?? ''}|${a.date}`
    case 'local_trending': return `news|local_trending|${a.place}|${a.date}`
    case 'local_context': return `news|local_context|${a.query ?? ''}|${a.place}|${a.date}`
    case 'pubmed': return `pubmed|${a.topic}`
    case 'scholar': return `scholar|${a.topic}|${a.date}`
    default: return null
  }
}

/** All tools are read-only. None writes data or sends a message. */
export function createTools(config: Config, llm: Llm, fetchImpl: FetchLike = fetch): ToolRunner {
  const cache = new Map<string, { at: number; value: Promise<Evidence[]> }>()
  const ttl = config.searchCacheMinutes * 60_000

  const run = async (call: ToolCall): Promise<Evidence[]> => {
    if (call.tool === 'official') return officialTool(call)
    if (config.mode === 'mock') return call.tool === 'scholar' ? [] : call.tool === 'pubmed' ? pubmedMock(call) : newsMock(call)
    if (call.tool === 'scholar') return withTimeout(scholarLive(call, llm, fetchImpl, config.toolTimeoutMs), config.toolTimeoutMs)
    return withTimeout(call.tool === 'pubmed' ? pubmedLive(call, fetchImpl, config.toolTimeoutMs) : newsLive(call, llm, fetchImpl, config.toolTimeoutMs), config.toolTimeoutMs)
  }

  return {
    async run(call: ToolCall): Promise<Evidence[]> {
      const key = config.mode === 'live' && ttl > 0 ? cacheKey(call) : null
      if (!key) return run(call)
      const hit = cache.get(key)
      let value: Promise<Evidence[]>
      if (hit && Date.now() - hit.at < ttl) value = hit.value
      else {
        value = run(call)
        cache.set(key, { at: Date.now(), value })
        value.catch(() => cache.delete(key)) // never keep a failed search
      }
      const items = await value
      // Evidence is tagged with the angle that asked for it; give each caller its own copy.
      return items.map((e) => ({ ...e, angle: call.angle }))
    },
  }
}
