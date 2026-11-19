'use client'
// src/components/ui/Pagination.tsx
// =============================================================================
// Shared bounded-pagination footer + hook.
// Implements the "Modal & Popup Bounded Pagination Invariant" (AGENTS.md):
//   - max 10 records per page by default
//   - "Showing X to Y of Z <label>" range summary
//   - Previous / Next buttons with disabled states at the boundaries
// Callers reset to page 1 whenever their search/filter inputs change by
// passing those values in `resetKeys`.
// =============================================================================

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export const DEFAULT_PAGE_SIZE = 10

export type PaginationState<T> = {
  page: number
  setPage: (page: number | ((prev: number) => number)) => void
  totalPages: number
  pageItems: T[]
  total: number
  pageSize: number
}

/** Pure range math, exported for tests. */
export function getPageRange(page: number, pageSize: number, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const end = Math.min(safePage * pageSize, total)
  return { totalPages, safePage, start, end }
}

/**
 * Client-side pagination over an in-memory list.
 * The page resets to 1 whenever any value in `resetKeys` changes
 * (e.g. the search text or a filter), and is clamped when the list shrinks.
 */
export function usePagination<T>(
  items: T[],
  pageSize: number = DEFAULT_PAGE_SIZE,
  resetKeys: unknown[] = []
): PaginationState<T> {
  const [state, setState] = useState<{ page: number; keys: string }>({ page: 1, keys: '' })
  const keySignature = JSON.stringify(resetKeys)

  // Reset to page 1 when filters change (derived during render, no effect needed)
  const rawPage = state.keys === keySignature ? state.page : 1
  const { totalPages, safePage } = getPageRange(rawPage, pageSize, items.length)

  const pageItems = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize]
  )

  const setPage = (next: number | ((prev: number) => number)) => {
    setState(prev => {
      const current = prev.keys === keySignature ? prev.page : 1
      const value = typeof next === 'function' ? next(current) : next
      return { page: Math.min(Math.max(1, value), totalPages), keys: keySignature }
    })
  }

  return { page: safePage, setPage, totalPages, pageItems, total: items.length, pageSize }
}

type PaginationProps = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  /** Plural noun shown in the summary, e.g. "Stockists". Defaults to "Records". */
  label?: string
  className?: string
  /** Hide the "Showing X to Y of Z" text when the screen already shows it elsewhere. */
  showSummary?: boolean
}

/** "Showing X to Y of Z" summary with Previous / Next buttons. */
export function Pagination({ page, pageSize, total, onPageChange, label = 'Records', className, showSummary = true }: PaginationProps) {
  const { totalPages, safePage, start, end } = getPageRange(page, pageSize, total)
  const atStart = safePage <= 1
  const atEnd = safePage >= totalPages

  return (
    <nav className={`pager${className ? ` ${className}` : ''}`} aria-label={`${label} pagination`}>
      {showSummary && (
        <div className="pager__summary">
          Showing {start} to {end} of {total} {label}
        </div>
      )}
      <div className="pager__controls">
        <button
          type="button"
          className="pager__btn"
          disabled={atStart}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} /> Previous
        </button>
        <span className="pager__page">Page {safePage} of {totalPages}</span>
        <button
          type="button"
          className="pager__btn"
          disabled={atEnd}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Next page"
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  )
}
