'use client'
// "10 per page" or "All" for a list that is normally paginated. Pair it with usePagination:
//   const [all, setAll] = useState(false)
//   usePagination(items, all ? Math.max(items.length, 1) : DEFAULT_PAGE_SIZE, [..., all])

import type React from 'react'

const BTN = (on: boolean): React.CSSProperties => ({
  height: 32, padding: '0 0.7rem', border: 'none', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700,
  background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#475569',
})

export function PageSizeToggle({ all, onChange, pageSize = 10 }: { all: boolean; onChange: (all: boolean) => void; pageSize?: number }) {
  return (
    <div role="group" aria-label="Rows shown" style={{ display: 'inline-flex', borderRadius: '0.5rem', overflow: 'hidden', border: '1px solid #E2E8F0', flexShrink: 0 }}>
      <button type="button" aria-pressed={!all} onClick={() => onChange(false)} style={BTN(!all)}>{pageSize} per page</button>
      <button type="button" aria-pressed={all} onClick={() => onChange(true)} style={BTN(all)}>Show all</button>
    </div>
  )
}
