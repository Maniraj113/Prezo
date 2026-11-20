type FetchLike = typeof fetch

/** True if the link resolves. Code checks this after the model writes, never the model itself. */
export async function checkUrl(url: string, fetchImpl: FetchLike = fetch, timeoutMs = 6000): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false
  try {
    let res = await fetchImpl(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) })
    if ([403, 405, 501].includes(res.status)) {
      res = await fetchImpl(url, { method: 'GET', redirect: 'follow', headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(timeoutMs) })
    }
    return res.status >= 200 && res.status < 400
  } catch {
    return false
  }
}
