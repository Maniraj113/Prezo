// src/lib/homeSort.ts
// Default sort of the Home lists. Kept in its own file so both the server and client components can use it.

export type HomeSort = 'never_desc' | 'calls_desc' | 'name_asc' | 'sales_desc' | 'sales_asc'

/** Reps, and anyone looking at one rep's list, open on "Most visits"; everyone else on "Most not met". */
export function defaultHomeSort(role?: string | null, viewingOneRep = false): HomeSort {
  return role === 'rep' || viewingOneRep ? 'calls_desc' : 'never_desc'
}
