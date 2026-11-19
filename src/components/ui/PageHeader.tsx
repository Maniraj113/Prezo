// src/components/ui/PageHeader.tsx
// G-02: Shared page header used on Home, Doctors, Planner, Visits, and Sales.
// Single font size, spacing, and position everywhere — replaces one-off header cards.

import React from 'react'

/** The one page-title style (20 px, 800). Use it for every screen's main heading. */
export const PAGE_TITLE_STYLE: React.CSSProperties = {
  fontSize: '1.25rem',
  fontWeight: 800,
  color: '#0D1117',
  lineHeight: 1.2,
  margin: 0,
  letterSpacing: '-0.01em',
}

/** The one page-subtitle style (13 px, grey). */
export const PAGE_SUBTITLE_STYLE: React.CSSProperties = {
  fontSize: '0.8125rem',
  color: '#6B7280',
  fontWeight: 500,
  margin: '0.125rem 0 0',
}

interface PageHeaderProps {
  /** Primary title shown in large bold type */
  title: string
  /** Optional muted subtitle line below the title */
  subtitle?: string
  /** Optional node(s) floated to the right of the title block */
  action?: React.ReactNode
  /** Remove bottom margin (e.g. when a filter strip follows immediately) */
  tight?: boolean
  /** Show the subtitle on the same line as the title (saves a row on mobile) */
  inline?: boolean
}

/** Subtitle style when it sits on the title line (e.g. "Doctors · 120 doctors"). */
export const PAGE_INLINE_SUBTITLE_STYLE: React.CSSProperties = {
  fontSize: '0.8125rem',
  color: '#6B7280',
  fontWeight: 600,
  margin: 0,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  minWidth: 0,
}

/** One line, cut with "…" (long names must never push or sit under the action buttons). */
const ONE_LINE: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }

// Layout (same on every phone width):
//   row 1: title (left) + action buttons (right)
//   row 2: subtitle, full width, one line
// When the title and the buttons do not fit on one row (narrow phone or a long
// title), the buttons move to their own row. Nothing ever overlaps.
export function PageHeader({ title, subtitle, action, tight = false, inline = false }: PageHeaderProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: '0.75rem',
        rowGap: '0.4rem',
        marginBottom: tight ? '0.5rem' : '1rem',
        paddingTop: '0.125rem',
        minWidth: 0,
      }}
    >
      {inline ? (
        <div style={{ minWidth: 0, flex: '1 1 auto', display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
          <h1 style={{ ...PAGE_TITLE_STYLE, flexShrink: 0 }}>{title}</h1>
          {subtitle && <span style={PAGE_INLINE_SUBTITLE_STYLE}>· {subtitle}</span>}
        </div>
      ) : (
        <h1 style={{ ...PAGE_TITLE_STYLE, ...ONE_LINE, flex: '1 1 auto' }}>
          {title}
        </h1>
      )}

      {action && (
        <div style={{ flex: '0 1 auto', maxWidth: '100%', minWidth: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          {action}
        </div>
      )}

      {subtitle && !inline && (
        <p style={{ ...PAGE_SUBTITLE_STYLE, ...ONE_LINE, flex: '0 0 100%', margin: 0 }}>
          {subtitle}
        </p>
      )}
    </div>
  )
}
