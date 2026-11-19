// src/components/ui/controlStyles.ts
// One size for every filter field, search box and header action button, so
// Home, Doctors, Visits, Planner, Sales and Employees match.
import type React from 'react'

/** Text inputs, selects and search boxes: 40 px tall, 13 px text. */
export const FIELD_STYLE: React.CSSProperties = {
  height: 40,
  borderRadius: '0.5rem',
  border: '1px solid #E2E8F0',
  background: '#FFFFFF',
  fontSize: '0.8125rem',
  fontWeight: 500,
  color: '#0F172A',
  padding: '0 0.75rem',
  outline: 'none',
  minWidth: 0,
  width: '100%',
  boxSizing: 'border-box',
}

/** Small uppercase label above a field. */
export const FIELD_LABEL_STYLE: React.CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 700,
  color: '#475569',
  display: 'flex',
  alignItems: 'center',
  gap: '0.25rem',
  marginBottom: '0.3rem',
}

/** Secondary header action (Export, Onboard...): same box as a field. */
export const ACTION_BUTTON_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  height: 40,
  padding: '0 0.9rem',
  borderRadius: '0.5rem',
  border: '1px solid #E2E8F0',
  background: '#FFFFFF',
  color: '#0F172A',
  fontSize: '0.8125rem',
  fontWeight: 700,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  boxSizing: 'border-box',
}
