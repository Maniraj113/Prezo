'use client'
// src/components/visits/WorkActivityParts.tsx
// My days pieces used by the calendar screen: the "Mark day" sheet and the status card for the chosen day.

import { useState, useTransition } from 'react'
import { X } from 'lucide-react'
import { Pagination, usePagination } from '@/components/ui/Pagination'
import { saveWorkActivityLogsAction, deleteWorkActivityLogAction, type WorkActivityLogView } from '@/app/dashboard/calendar/workActivityActions'
import type { WorkActivityType } from '@/lib/workActivities'
import { formatDayText } from '@/lib/dates'
import { listWorkingDates } from '@/lib/workActivities'

const CARD: React.CSSProperties = { background: '#FFFFFF', borderRadius: '0.875rem', border: '1.5px solid #E2E8F0', boxShadow: '0 2px 6px rgba(0,0,0,0.03)', minWidth: 0 }
const label: React.CSSProperties = { display: 'block', fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }
const input: React.CSSProperties = { width: '100%', minWidth: 0, boxSizing: 'border-box', height: 40, borderRadius: '0.5rem', border: '1px solid #CBD5E1', padding: '0 0.6rem', fontSize: '0.875rem', fontWeight: 600, color: '#0F172A', background: '#FFFFFF' }

export const dayLabel = (day: string) => formatDayText(day)

/** Colour chip for a day type */
export function ActivityChip({ text, color }: { text: string; color: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.15rem 0.55rem', borderRadius: 999, fontSize: '0.6875rem', fontWeight: 800, color: '#0F172A', background: `${color}88`, border: `1px solid ${color}`, whiteSpace: 'nowrap' }}>{text}</span>
  )
}

/** Bottom sheet to record a day type for one day or a range. `target` null = the signed-in person. */
export function MarkActivitySheet({ types, defaultDay, target, loadError, onClose, onSaved }: {
  types: WorkActivityType[]
  defaultDay: string
  target: { id: string; name: string } | null
  /** Day types could not be loaded: shown instead of an empty form */
  loadError?: string | null
  onClose: () => void
  onSaved: () => void
}) {
  const [activityTypeId, setActivityTypeId] = useState(types[0]?.id ?? '')
  const [from, setFrom] = useState(defaultDay)
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, startSave] = useTransition()
  const chosen = types.find(t => t.id === activityTypeId)

  const save = () => {
    setError(null)
    if (chosen?.requiresNote && !note.trim()) { setError(`Add a short note for ${chosen.label}`); return }
    startSave(async () => {
      const res = await saveWorkActivityLogsAction({ employeeId: target?.id ?? null, activityTypeId, from, to: to || null, note })
      if (res.success) onSaved(); else setError(res.error)
    })
  }

  const lastDay = to || from
  const workingDates = listWorkingDates(from, lastDay < from ? from : lastDay)
  const summary = workingDates.length === 0
    ? 'No working day in this range'
    : `${from === lastDay || workingDates.length === 1 ? dayLabel(workingDates[0]) : `${dayLabel(workingDates[0])} to ${dayLabel(workingDates[workingDates.length - 1])}`} · ${workingDates.length} working ${workingDates.length === 1 ? 'day' : 'days'}`

  return (
    <div role="dialog" aria-modal="true" aria-label="Mark day" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#FFFFFF', width: '100%', maxWidth: 460, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', boxShadow: '0 20px 50px rgba(15,23,42,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div>
            <div style={{ fontSize: '1.125rem', fontWeight: 900, color: '#0F172A' }}>{target ? `Mark a day for ${target.name}` : 'Mark my day'}</div>
            <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2 }}>Visits you log already count as field work.</div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ border: 0, background: '#F1F5F9', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#475569', flexShrink: 0 }}><X size={16} /></button>
        </div>

        <div>
          <span style={label}>What</span>
          <div role="group" aria-label="Day type" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {types.map(t => {
              const on = activityTypeId === t.id
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => setActivityTypeId(t.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0.5rem 0.9rem', borderRadius: 10, fontSize: '0.875rem', fontWeight: 800, cursor: 'pointer', border: `1.5px solid ${on ? '#0F172A' : '#E2E8F0'}`, background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#0F172A' }}>
                  <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: t.color, border: on ? '1px solid #FFFFFF' : '1px solid rgba(15,23,42,0.15)' }} />
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <span style={label}>When</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <div style={{ minWidth: 0 }}><span style={{ ...label, fontWeight: 700, textTransform: 'none', fontSize: '0.6875rem' }}>From</span><input aria-label="From" type="date" value={from} onChange={e => { setFrom(e.target.value); if (to && to < e.target.value) setTo('') }} style={input} /></div>
            <div style={{ minWidth: 0 }}><span style={{ ...label, fontWeight: 700, textTransform: 'none', fontSize: '0.6875rem' }}>To (leave empty for one day)</span><input aria-label="To" type="date" value={to} min={from} onChange={e => setTo(e.target.value)} style={input} /></div>
          </div>
          <div style={{ marginTop: 8, fontSize: '0.75rem', fontWeight: 700, color: workingDates.length === 0 ? '#B91C1C' : '#15803D', background: workingDates.length === 0 ? '#FEF2F2' : '#F0FDF4', borderRadius: 8, padding: '0.4rem 0.6rem' }}>{summary}</div>
        </div>

        <div>
          <span style={label}>{chosen?.requiresNote ? 'Note (needed)' : 'Note (optional)'}</span>
          <input aria-label="Note" type="text" maxLength={200} value={note} onChange={e => setNote(e.target.value)} placeholder="Short note" style={input} />
        </div>

        {loadError && <div role="alert" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B91C1C', background: '#FEF2F2', borderRadius: 8, padding: '0.5rem 0.6rem' }}>Could not load day types: {loadError}</div>}
        {error && <div role="alert" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B91C1C', background: '#FEF2F2', borderRadius: 8, padding: '0.5rem 0.6rem' }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, height: 44, borderRadius: '0.625rem', border: '1.5px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontWeight: 800, fontSize: '0.9375rem', cursor: 'pointer' }}>Cancel</button>
          <button type="button" disabled={saving || !activityTypeId || Boolean(loadError) || workingDates.length === 0} onClick={save}
            style={{ flex: 2, height: 44, borderRadius: '0.625rem', border: 0, background: '#EA580C', color: '#FFFFFF', fontWeight: 900, fontSize: '0.9375rem', cursor: saving ? 'default' : 'pointer', opacity: saving || loadError || workingDates.length === 0 ? 0.55 : 1 }}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * What is marked on the chosen day.
 * One person: their entry, with Delete. A team or division: everyone away or in a meeting that day, with a filter by type,
 * a name search, 10 per page and the details (reason, meeting topic and place) under each name.
 */
export function DayActivityCard({ day, entries, singlePerson, onMark, markLabel, extraMark, onChanged }: {
  day: string
  entries: WorkActivityLogView[]
  singlePerson: boolean
  onMark: () => void
  markLabel: string
  /** A manager looking at one other person gets a second button to mark that person's day */
  extraMark?: { label: string; onClick: () => void } | null
  onChanged: () => void
}) {
  const dayEntries = entries.filter(e => e.activityDate === day)
  const [typeFilter, setTypeFilter] = useState('')
  const [q, setQ] = useState('')
  const counts = new Map<string, { id: string; text: string; color: string; n: number }>()
  for (const e of dayEntries) {
    const c = counts.get(e.activityTypeId)
    if (c) c.n++; else counts.set(e.activityTypeId, { id: e.activityTypeId, text: e.activityLabel, color: e.color, n: 1 })
  }
  const shown = dayEntries.filter(e => (!typeFilter || e.activityTypeId === typeFilter) && (!q.trim() || `${e.who} ${e.note ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
  const pager = usePagination(shown, 10, [day, singlePerson, typeFilter, q])
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, startBusy] = useTransition()

  const remove = (id: string) => startBusy(async () => {
    setError(null)
    const res = await deleteWorkActivityLogAction(id)
    setConfirmId(null)
    if (res.success) onChanged(); else setError(res.error)
  })

  const btn: React.CSSProperties = { padding: '0.4rem 0.8rem', borderRadius: 8, fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A' }
  const primary: React.CSSProperties = { ...btn, background: '#EA580C', borderColor: '#EA580C', color: '#FFFFFF' }
  const filterPill = (on: boolean): React.CSSProperties => ({ ...btn, padding: '0.3rem 0.65rem', background: on ? '#0F172A' : '#FFFFFF', color: on ? '#FFFFFF' : '#0F172A', borderColor: on ? '#0F172A' : '#E2E8F0' })

  return (
    <section style={{ ...CARD, padding: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-label="Day status">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A' }}>{singlePerson ? 'Leave and meetings' : 'Away or in a meeting'}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{dayLabel(day)}{!singlePerson && dayEntries.length > 0 ? ` · ${dayEntries.length} ${dayEntries.length === 1 ? 'person' : 'people'}` : ''}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" onClick={onMark} style={primary}>{markLabel}</button>
          {extraMark && <button type="button" onClick={extraMark.onClick} style={btn}>{extraMark.label}</button>}
        </div>
      </div>

      {!singlePerson && counts.size > 1 && (
        <div role="group" aria-label="Filter by type" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" aria-pressed={!typeFilter} onClick={() => setTypeFilter('')} style={filterPill(!typeFilter)}>All {dayEntries.length}</button>
          {Array.from(counts.values()).map(c => (
            <button key={c.id} type="button" aria-pressed={typeFilter === c.id} onClick={() => setTypeFilter(typeFilter === c.id ? '' : c.id)} style={filterPill(typeFilter === c.id)}>
              <span aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: c.color, marginRight: 5, border: '1px solid rgba(15,23,42,0.2)' }} />{c.text} {c.n}
            </button>
          ))}
        </div>
      )}
      {!singlePerson && dayEntries.length > 10 && (
        <input aria-label="Search people" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or details…" style={{ ...input, height: 36 }} />
      )}

      {dayEntries.length === 0 ? (
        <div style={{ fontSize: '0.8125rem', color: '#64748B', border: '1.5px dashed #E2E8F0', borderRadius: 10, padding: '0.7rem', textAlign: 'center' }}>{singlePerson ? 'Nothing marked for this day.' : 'Nobody is away or in a meeting this day.'}</div>
      ) : shown.length === 0 ? (
        <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>No one matches.</div>
      ) : (
        pager.pageItems.map(e => (
          <div key={e.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.55rem 0.6rem', borderRadius: 10, background: '#F8FAFC', borderLeft: `4px solid ${e.color}` }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              {!singlePerson && <span style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.who}</span>}
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#0F172A' }}>{e.activityLabel}</span>
              {e.note && <span style={{ display: 'block', fontSize: '0.75rem', color: '#475569', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{e.note}</span>}
            </span>
            {e.canDelete && (confirmId === e.id ? (
              <span style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                <button type="button" disabled={busy} onClick={() => remove(e.id)} style={{ ...btn, background: '#B91C1C', borderColor: '#B91C1C', color: '#FFFFFF' }}>Confirm delete</button>
                <button type="button" onClick={() => setConfirmId(null)} style={btn}>Keep</button>
              </span>
            ) : (
              <button type="button" aria-label={`Delete ${e.activityLabel} on ${dayLabel(e.activityDate)}`} onClick={() => setConfirmId(e.id)} style={{ ...btn, flexShrink: 0 }}>Delete</button>
            ))}
          </div>
        ))
      )}
      {shown.length > pager.pageSize && (
        <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="People" />
      )}
      {error && <div role="alert" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#B91C1C' }}>{error}</div>}
    </section>
  )
}
