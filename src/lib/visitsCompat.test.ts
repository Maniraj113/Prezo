import { describe, expect, it, vi } from 'vitest'
import { isGeneratedCommittedError, retryWithoutCommitted } from './visitsCompat'

describe('visits.committed compatibility', () => {
  it('recognises the generated-column error', () => {
    expect(isGeneratedCommittedError({ message: 'cannot insert a non-DEFAULT value into column "committed"' })).toBe(true)
    expect(isGeneratedCommittedError({ message: 'duplicate key value' })).toBe(false)
    expect(isGeneratedCommittedError(null)).toBe(false)
  })

  it('retries once without the column when the database says it is generated', async () => {
    const run = vi.fn(async (withCommitted: boolean) => (withCommitted ? { error: { message: 'cannot insert a non-DEFAULT value into column "committed"' } } : { error: null }))
    const r = await retryWithoutCommitted(run)
    expect(r.error).toBeNull()
    expect(run.mock.calls.map((c) => c[0])).toEqual([true, false])
  })

  it('does not retry on other errors, and does not retry when the first write works', async () => {
    const bad = vi.fn(async () => ({ error: { message: 'permission denied' } }))
    expect((await retryWithoutCommitted(bad)).error?.message).toBe('permission denied')
    expect(bad).toHaveBeenCalledTimes(1)
    const ok = vi.fn(async () => ({ error: null }))
    await retryWithoutCommitted(ok)
    expect(ok).toHaveBeenCalledTimes(1)
  })
})
