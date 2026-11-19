'use client'
// src/components/doctors/DoctorName.tsx
// The two small pieces every doctor list shares, so a rule is written once:
//   <DoctorName>  the doctor's name in the standard format (Dr. ARUN KUMAR I), ORANGE when committed (house rule), dark otherwise.
//   <ClassPill>   Focus / Core / Non-prescriber with the same colours everywhere.

import Link from 'next/link'
import type React from 'react'
import { formatDoctorName } from '@/lib/doctorName'
import { isCommittedDoctor } from '@/lib/doctorCommitment'
import { getClassificationBadge } from '@/lib/doctorReasonChips'

export const COMMITTED_COLOR = '#EA580C'
export const NAME_COLOR = '#0F172A'

export function DoctorName({
  name, classification, convertedDate, status, committed, href, dot = false, style,
}: {
  name: string | null | undefined
  classification?: string | null
  convertedDate?: string | null
  /** prescribing_status of the doctor */
  status?: string | null
  /** Use when the caller already knows (a server-computed flag); a non-prescriber is still never committed */
  committed?: boolean
  href?: string
  /** Small orange dot after a committed name (used in dense tables) */
  dot?: boolean
  style?: React.CSSProperties
}) {
  const notPrescriber = (classification || '').toLowerCase() === 'non_prescriber'
  const isCommitted = committed !== undefined
    ? committed && !notPrescriber
    : isCommittedDoctor({ classification, converted_date: convertedDate, prescribing_status: status })
  const box: React.CSSProperties = {
    color: isCommitted ? COMMITTED_COLOR : NAME_COLOR, fontWeight: 700,
    display: 'inline-flex', alignItems: 'center', gap: '0.3rem', minWidth: 0, maxWidth: '100%',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: 'none', ...style,
  }
  const text = (
    <>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{formatDoctorName(name)}</span>
      {dot && isCommitted && <span style={{ width: 6, height: 6, borderRadius: '50%', background: COMMITTED_COLOR, flexShrink: 0 }} />}
    </>
  )
  return href ? <Link href={href} style={box}>{text}</Link> : <span style={box}>{text}</span>
}

/** Focus / Core / Non-prescriber as a small pill. `short` writes "Non-presc". */
export function ClassPill({ classification, short = false, style }: { classification?: string | null; short?: boolean; style?: React.CSSProperties }) {
  const b = getClassificationBadge(classification)
  const label = short && b.letter === 'N' ? 'Non-presc' : b.label
  return (
    <span style={{ flexShrink: 0, fontSize: '0.625rem', fontWeight: 800, color: b.color, background: b.bg, border: `1px solid ${b.border}`, borderRadius: 999, padding: '1px 8px', whiteSpace: 'nowrap', ...style }}>
      {label}
    </span>
  )
}

/** The colour of a class (headings, ring labels): Focus blue, Core purple, Non-prescriber grey. */
export const classColor = (classification?: string | null): string => getClassificationBadge(classification).color
