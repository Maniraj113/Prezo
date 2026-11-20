import { getSession } from '@/lib/auth-server'

/** Local development and explicit demos are open. A deployed app (production) needs a signed-in user. */
export const prezoDemoOpen = () => process.env.PREZO_DEMO_OPEN === 'true' || process.env.NODE_ENV !== 'production'

export type Access = { ok: true } | { ok: false; status: 401 | 403; message: string }

/** May the current user see and change this rep's cards? A rep: only their own. Managers and the CEO: any rep. */
export async function authorizeRep(repId: string): Promise<Access> {
  if (prezoDemoOpen()) return { ok: true }
  const s = await getSession()
  if (!s) return { ok: false, status: 401, message: 'Please sign in first.' }
  if (s.profile.role === 'rep' && s.profile.id !== repId) return { ok: false, status: 403, message: 'This card belongs to another rep.' }
  return { ok: true }
}

/** Any signed-in user (or an open demo). For features that are not tied to one rep, such as voice capture. */
export async function authorizeUser(): Promise<Access> {
  if (prezoDemoOpen()) return { ok: true }
  return (await getSession()) ? { ok: true } : { ok: false, status: 401, message: 'Please sign in first.' }
}
