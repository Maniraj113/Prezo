// src/lib/__tests/db-utils.test.ts
import { describe, it, expect } from 'vitest'
import { fetchAllWithPagination } from '../db-utils'

describe('Centralized Database Pagination & Fault Tolerance (SCL-01 & SCL-02)', () => {
  it('throws an informative error when Supabase query returns an error', async () => {
    const mockFailingQuery = {
      range: () => Promise.resolve({
        data: null,
        error: { message: 'Database connection timeout', code: '57P01' }
      })
    }

    await expect(fetchAllWithPagination(mockFailingQuery as any)).rejects.toThrow(
      'Database query failed during pagination: Database connection timeout'
    )
  })

  it('paginates and aggregates records across multiple batch ranges', async () => {
    let callCount = 0
    const mockQuery = {
      range: (offset: number, limit: number) => {
        callCount++
        if (offset === 0) {
          // First batch: 1000 items
          const batch = Array.from({ length: 1000 }, (_, i) => ({ id: i }))
          return Promise.resolve({ data: batch, error: null })
        } else {
          // Second batch: 250 items (less than 1000, signals end of results)
          const batch = Array.from({ length: 250 }, (_, i) => ({ id: 1000 + i }))
          return Promise.resolve({ data: batch, error: null })
        }
      }
    }

    const results = await fetchAllWithPagination(mockQuery as any)
    expect(results.length).toBe(1250)
    expect(callCount).toBe(2)
  })

  it('handles empty query results gracefully returning an empty array', async () => {
    const mockEmptyQuery = {
      range: () => Promise.resolve({ data: [], error: null })
    }

    const results = await fetchAllWithPagination(mockEmptyQuery as any)
    expect(Array.isArray(results)).toBe(true)
    expect(results.length).toBe(0)
  })
})

describe('fetchAllWithPagination: factory form & deterministic ordering', () => {
  function makeFactory(total: number, calls: { order: string[]; ranges: [number, number][] }) {
    return () => {
      const q: any = {
        order: (col: string) => { calls.order.push(col); return q },
        range: (from: number, to: number) => {
          calls.ranges.push([from, to])
          const end = Math.min(to + 1, total)
          const data = from >= total ? [] : Array.from({ length: end - from }, (_, i) => ({ id: from + i }))
          return Promise.resolve({ data, error: null })
        },
      }
      return q
    }
  }

  it('fetches every row across concurrent waves without duplicates', async () => {
    const calls = { order: [] as string[], ranges: [] as [number, number][] }
    const rows = await fetchAllWithPagination<{ id: number }>(makeFactory(5500, calls), { concurrency: 4 })
    expect(rows.length).toBe(5500)
    expect(new Set(rows.map(r => r.id)).size).toBe(5500)
    expect(rows[0].id).toBe(0)
    expect(rows[5499].id).toBe(5499)
    // First page alone, then 2 waves of 4 pages = 9 requests (pages 7-9 short/empty end the loop)
    expect(calls.ranges.length).toBe(9)
  })

  it('makes a single request when the result fits in one page', async () => {
    const calls = { order: [] as string[], ranges: [] as [number, number][] }
    const rows = await fetchAllWithPagination<{ id: number }>(makeFactory(106, calls), { concurrency: 4 })
    expect(rows.length).toBe(106)
    expect(calls.ranges).toEqual([[0, 999]])
  })

  it('appends a unique id tie-breaker to every page query', async () => {
    const calls = { order: [] as string[], ranges: [] as [number, number][] }
    await fetchAllWithPagination(makeFactory(10, calls))
    expect(calls.order.every(c => c === 'id')).toBe(true)
    expect(calls.order.length).toBe(calls.ranges.length)
  })

  it('can skip the tie-breaker for tables without an id column', async () => {
    const calls = { order: [] as string[], ranges: [] as [number, number][] }
    await fetchAllWithPagination(makeFactory(10, calls), { tieBreaker: null })
    expect(calls.order.length).toBe(0)
  })

  it('throws when the dataset exceeds the safety cap', async () => {
    const calls = { order: [] as string[], ranges: [] as [number, number][] }
    await expect(
      fetchAllWithPagination(makeFactory(5000, calls), { maxRows: 2000 })
    ).rejects.toThrow('exceeded maximum safety cap')
  })

  it('throws when any page in a wave fails', async () => {
    let n = 0
    const factory = () => {
      const q: any = {
        order: () => q,
        range: (from: number) => {
          n++
          if (from === 2000) return Promise.resolve({ data: null, error: { message: 'boom' } })
          return Promise.resolve({ data: Array.from({ length: 1000 }, (_, i) => ({ id: from + i })), error: null })
        },
      }
      return q
    }
    await expect(fetchAllWithPagination(factory)).rejects.toThrow('boom')
    expect(n).toBeGreaterThan(0)
  })
})
