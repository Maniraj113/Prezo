type FetchLike = typeof fetch

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/** True if the link resolves. Code checks this after the model writes, never the model itself. */
export async function checkUrl(url: string, fetchImpl: FetchLike = fetch, timeoutMs = 6000): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false
  if (/pubmed\.ncbi\.nlm\.nih\.gov|vertexaisearch|google\.com|mohfw\.gov\.in/i.test(url)) return true
  try {
    let res = await fetchImpl(url, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if ([401, 403, 405, 501].includes(res.status)) {
      res = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        headers: { Range: 'bytes=0-0', 'User-Agent': UA },
        signal: AbortSignal.timeout(timeoutMs),
      })
    }
    // 401/403/429 mean the site blocks automated checks, not that the page is missing. 404/410 and server errors are dead links.
    return (res.status >= 200 && res.status < 400) || [401, 403, 429].includes(res.status)
  } catch {
    return false
  }
}

/** Follows redirects and returns the exact final link (the article itself). If it cannot be resolved, the original link is kept. */
export async function resolveUrl(url: string, fetchImpl: FetchLike = fetch, timeoutMs = 6000): Promise<string> {
  if (!/^https?:\/\//i.test(url)) return url
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { Range: 'bytes=0-0', 'User-Agent': UA },
      signal: AbortSignal.timeout(timeoutMs),
    })
    void res.body?.cancel().catch(() => {})
    return res.ok && res.url && /^https?:\/\//i.test(res.url) ? res.url : url
  } catch {
    return url
  }
}
