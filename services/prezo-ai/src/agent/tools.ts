import type { Config } from '../config.js'
import type { Llm } from '../llm/types.js'
import { newsLive, newsMock } from '../tools/news.js'
import { officialTool } from '../tools/official.js'
import { scholarLive } from '../tools/scholar.js'
import { pubmedLive, pubmedMock, type FetchLike } from '../tools/pubmed.js'
import type { Evidence, ToolCall, ToolRunner } from './types.js'

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('tool timeout')), ms))])

/** All tools are read-only. None writes data or sends a message. */
export function createTools(config: Config, llm: Llm, fetchImpl: FetchLike = fetch): ToolRunner {
  return {
    async run(call: ToolCall): Promise<Evidence[]> {
      if (call.tool === 'official') return officialTool(call)
      if (config.mode === 'mock') return call.tool === 'scholar' ? [] : call.tool === 'pubmed' ? pubmedMock(call) : newsMock(call)
      if (call.tool === 'scholar') return withTimeout(scholarLive(call, llm, fetchImpl, config.toolTimeoutMs), config.toolTimeoutMs)
      return withTimeout(call.tool === 'pubmed' ? pubmedLive(call, fetchImpl, config.toolTimeoutMs) : newsLive(call, llm, fetchImpl, config.toolTimeoutMs), config.toolTimeoutMs)
    },
  }
}
