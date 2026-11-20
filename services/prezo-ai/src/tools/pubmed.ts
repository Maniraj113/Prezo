// PubMed via NCBI E-utilities (free, official). Live mode: real titles and abstracts with real PubMed ids.
import type { Evidence, ToolCall } from '../agent/types.js'
import { DEFAULT_TOPICS, PUBMED_TOPICS, pubmedSearchUrl } from '../fixtures/index.js'

export type FetchLike = typeof fetch

const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'

export function pickTopic(specialty: string, seed: string): string {
  const topics = PUBMED_TOPICS[specialty] ?? DEFAULT_TOPICS
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return topics[h % topics.length]
}

export function pubmedMock(call: ToolCall): Evidence[] {
  const topic = call.args.topic || DEFAULT_TOPICS[0]
  return [{
    id: `pubmed:sample:${topic}`,
    angle: call.angle,
    kind: 'paper',
    title: `[Demo] Recent paper on ${topic}: [the finding, in one line]`,
    snippet: '[Demo] Finding: [what the study found]; Study: [number of patients], [year]; Practical point: [what it means for a clinic]',
    facts: ['[Demo] Finding: [what the study found]', '[Demo] Study: [number of patients], [year], [journal]', '[Demo] Practical point: [what it means for a clinic]'],
    source_name: 'PubMed',
    url: pubmedSearchUrl(topic),
    topic,
    sample: true,
  }]
}

const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

export function parsePubmedXml(xml: string): { pmid: string; title: string; abstract: string; year?: string }[] {
  const out: { pmid: string; title: string; abstract: string; year?: string }[] = []
  for (const block of xml.split('</PubmedArticle>')) {
    const pmid = block.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1]
    const title = block.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/)?.[1]
    if (!pmid || !title) continue
    const abstract = [...block.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((m) => strip(m[1])).join(' ')
    const year = block.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/)?.[1]
    out.push({ pmid, title: strip(title), abstract, year })
  }
  return out
}

export async function pubmedLive(call: ToolCall, fetchImpl: FetchLike, timeoutMs: number): Promise<Evidence[]> {
  const topic = call.args.topic
  if (!topic) return []
  const signal = AbortSignal.timeout(timeoutMs)
  const s = await fetchImpl(`${BASE}/esearch.fcgi?db=pubmed&retmode=json&retmax=5&sort=date&term=${encodeURIComponent(topic)}`, { signal })
  if (!s.ok) throw new Error(`pubmed esearch ${s.status}`)
  const ids: string[] = ((await s.json()) as { esearchresult?: { idlist?: string[] } }).esearchresult?.idlist ?? []
  if (ids.length === 0) return []
  const f = await fetchImpl(`${BASE}/efetch.fcgi?db=pubmed&retmode=xml&rettype=abstract&id=${ids.join(',')}`, { signal })
  if (!f.ok) throw new Error(`pubmed efetch ${f.status}`)
  return parsePubmedXml(await f.text())
    .filter((p) => p.abstract.length > 40)
    .slice(0, 3)
    .map((p) => ({
      id: `pubmed:${p.pmid}`,
      angle: call.angle,
      kind: 'paper' as const,
      title: p.title,
      snippet: p.abstract.slice(0, 1200),
      source_name: 'PubMed',
      url: `https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`,
      published: p.year,
      topic,
    }))
}
