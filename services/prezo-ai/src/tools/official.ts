import type { Evidence, ToolCall } from '../agent/types.js'
import { OFFICIAL_BY_SIGNAL } from '../fixtures/index.js'

/** Official sources for a doctor's current moment (for example, a new clinic). Fixed allow-list, no network. */
export function officialTool(call: ToolCall): Evidence[] {
  const signal = call.args.signal || ''
  return (OFFICIAL_BY_SIGNAL[signal] ?? []).map((o, i) => ({
    id: `official:${signal}:${i}`,
    angle: call.angle,
    kind: 'official' as const,
    title: o.title,
    snippet: o.snippet,
    source_name: o.name,
    url: o.url,
  }))
}
