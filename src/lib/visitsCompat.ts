// Some databases (including the Prezo AlloyDB) define visits.committed as a generated column worked out from
// commitment_status. Writing a value into it fails with: cannot insert a non-DEFAULT value into column "committed".
// Other databases keep it as a plain column. Try with the column first, and on that one error try again without it.
export const isGeneratedCommittedError = (e?: { message?: string } | null): boolean =>
  !!e?.message && /non-DEFAULT value into column "committed"|generated column "committed"|column "committed" can only be updated to DEFAULT/i.test(e.message)

export async function retryWithoutCommitted<T extends { error: { message?: string } | null }>(run: (withCommitted: boolean) => PromiseLike<T>): Promise<T> {
  const first = await run(true)
  if (!isGeneratedCommittedError(first.error)) return first
  return run(false)
}
