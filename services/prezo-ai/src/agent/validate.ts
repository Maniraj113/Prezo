import type { Angle } from '../contract.js'

/** Rules every card must pass before it leaves the service. Returns a list of problems (empty = valid). */
export function validateAngles(angles: Angle[]): string[] {
  const errors: string[] = []
  const types = new Set(angles.map((a) => a.type))
  if (types.size < 3) errors.push(`needs at least 3 different angle types, has ${types.size}`)
  if (types.size !== angles.length) errors.push('angle types must not repeat')
  for (const a of angles) {
    const external = a.source.kind === 'external' && !!a.source.url && /^https?:\/\//.test(a.source.url)
    if (['academic', 'local', 'news'].includes(a.type) && !external) errors.push(`${a.type}: needs a source link`)
    if (a.know.length === 0) errors.push(`${a.type}: no facts`)
  }
  return errors
}
