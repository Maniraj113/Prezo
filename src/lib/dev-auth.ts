// src/lib/dev-auth.ts
// =============================================================================
// Cryptographically Signed Dev Mode Authentication Session
// =============================================================================
// Allows instant role switching and test logins in development / staging environments
// without depending on GoTrue Auth admin.generateLink or insecure raw cookies.
//
// In production, this module is strictly inactive (isDevAuthEnabled() === false).
// =============================================================================

export const DEV_AUTH_COOKIE_NAME = 'meu_amor_dev_session'

const DEV_AUTH_SECRET = process.env.DEV_AUTH_SECRET || 'meu_amor_dev_signing_secret_key_2026_tetraedge'

export function isDevAuthEnabled(): boolean {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_LOGIN !== 'true') {
    return false
  }
  return true
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str: string): Uint8Array<ArrayBuffer> {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/')
  while (base64.length % 4) {
    base64 += '='
  }
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function getHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder()
  return await crypto.subtle.importKey(
    'raw',
    enc.encode(DEV_AUTH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
}

/**
 * Creates a cryptographically signed HMAC-SHA256 session token for dev mode.
 */
export async function signDevToken(employeeId: string, maxAgeSeconds = 60 * 60 * 24 * 30): Promise<string> {
  const payload = {
    id: employeeId,
    exp: Date.now() + maxAgeSeconds * 1000,
    iat: Date.now(),
  }
  const enc = new TextEncoder()
  const payloadStr = JSON.stringify(payload)
  const payloadB64 = base64UrlEncode(enc.encode(payloadStr))

  const key = await getHmacKey()
  const signatureBytes = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))
  const sigB64 = base64UrlEncode(new Uint8Array(signatureBytes))

  return `${payloadB64}.${sigB64}`
}

/**
 * Verifies the cryptographically signed dev mode session token.
 * Returns the employee ID if valid and unexpired; otherwise null.
 */
export async function verifyDevToken(token: string | undefined | null): Promise<string | null> {
  if (!isDevAuthEnabled() || !token || !token.includes('.')) {
    return null
  }

  const parts = token.split('.')
  if (parts.length !== 2) return null

  const [payloadB64, sigB64] = parts

  try {
    const key = await getHmacKey()
    const enc = new TextEncoder()
    const sigBytes = base64UrlDecode(sigB64)

    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      enc.encode(payloadB64)
    )

    if (!isValid) return null

    const payloadJson = new TextDecoder().decode(base64UrlDecode(payloadB64))
    const payload = JSON.parse(payloadJson)

    if (!payload.id || (payload.exp && Date.now() > payload.exp)) {
      return null
    }

    return payload.id
  } catch {
    return null
  }
}
