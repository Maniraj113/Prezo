import type { AngleType } from '../contract.js'

/** One retrieved item an angle may be built from. The model may only use evidence; it can never set a URL itself. */
export interface Evidence {
  id: string
  angle: AngleType
  kind: 'paper' | 'news' | 'official' | 'visit_note'
  title: string
  snippet: string
  source_name: string
  url?: string
  published?: string
  /** Concrete facts taken from the source: names, numbers, dates, places. */
  facts?: string[]
  topic?: string
  sample?: boolean
}

export type ToolName = 'pubmed' | 'scholar' | 'news' | 'official'

export interface ToolCall {
  tool: ToolName
  angle: AngleType
  args: Record<string, string>
}

export interface ToolRunner {
  run(call: ToolCall): Promise<Evidence[]>
}
