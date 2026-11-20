// Google sign-in for Vertex AI. No API key: it uses your Google Cloud identity, so Cloud credits pay for the calls.
// Order: GOOGLE_ACCESS_TOKEN env, then the metadata server (Cloud Run / Compute), then the local `gcloud` CLI.
import { execFile } from 'node:child_process'

type FetchLike = typeof fetch
export interface TokenDeps {
  env: NodeJS.ProcessEnv
  fetchImpl: FetchLike
  run: (cmd: string, args: string[]) => Promise<string>
  now: () => number
}

const defaultRun = (cmd: string, args: string[]) => new Promise<string>((resolve, reject) => {
  // On Windows gcloud is a .cmd file and needs a shell.
  execFile(process.platform === 'win32' ? 'gcloud.cmd' : cmd, args, { timeout: 20000, shell: process.platform === 'win32' }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))))
})

const METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'

export function createTokenProvider(over: Partial<TokenDeps> = {}): () => Promise<string> {
  const d: TokenDeps = { env: process.env, fetchImpl: fetch, run: defaultRun, now: Date.now, ...over }
  let cached: { token: string; expiresAt: number } | null = null

  return async () => {
    if (d.env.GOOGLE_ACCESS_TOKEN) return d.env.GOOGLE_ACCESS_TOKEN
    if (cached && cached.expiresAt > d.now()) return cached.token

    try {
      const r = await d.fetchImpl(METADATA, { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(1500) })
      if (r.ok) {
        const j = (await r.json()) as { access_token?: string; expires_in?: number }
        if (j.access_token) {
          cached = { token: j.access_token, expiresAt: d.now() + Math.max(60, (j.expires_in ?? 3000) - 300) * 1000 }
          return cached.token
        }
      }
    } catch { /* not on Google Cloud: try gcloud */ }

    try {
      const token = (await d.run('gcloud', ['auth', 'print-access-token'])).trim()
      if (token) { cached = { token, expiresAt: d.now() + 45 * 60 * 1000 }; return token }
    } catch { /* fall through */ }

    throw new Error('No Google credentials found. Run "gcloud auth login" (and "gcloud config set project <project>"), or set GOOGLE_ACCESS_TOKEN.')
  }
}
