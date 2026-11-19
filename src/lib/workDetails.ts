// src/lib/workDetails.ts
// Work details report: for each person and each day of a month, what they did (visits, leave, meeting …),
// and the month totals. Pure functions, so the rules are tested and the screen and the CSV agree.
//
// One status per day, by priority:
//   leave      the person marked a type that is not a working day (Leave)
//   field      at least one visit that day
//   activity   marked Meeting, Training, Admin work, Other (and no visits)
//   no_update  a working day with no visit and nothing marked
//   off        a non-working day (weekend) with nothing to show
import { addDays, endOfMonth } from '@/lib/dates'
import { isoWeekday } from '@/lib/workActivities'

export type DayStatus = 'leave' | 'field' | 'activity' | 'no_update' | 'off'

export type ActivityMark = { code: string; label: string; color: string; note: string | null; countsAsWorkingDay: boolean }

export type DayRow = {
  date: string
  status: DayStatus
  visits: number
  /** Marked type, if any (shown next to the visits when both exist) */
  mark: ActivityMark | null
}

export type PersonSummary = {
  /** Scheduled working days from the 1st up to today (or the whole month if it is over) */
  workingDays: number
  fieldDays: number
  visits: number
  leaveDays: number
  meetingDays: number
  otherDays: number
  noUpdateDays: number
}

/** Every calendar day of `month` up to `todayIST` (the whole month when it is already over). */
export function monthDaysUpTo(month: string, todayIST: string): string[] {
  const first = `${month}-01`
  const last = endOfMonth(month)
  const stop = todayIST < last ? todayIST : last
  const out: string[] = []
  for (let d = first; d <= stop; d = addDays(d, 1)) out.push(d)
  return out
}

export function buildPersonDays(opts: {
  month: string
  todayIST: string
  workingWeekdays: number[]
  visitsByDay: Record<string, number>
  marksByDay: Record<string, ActivityMark>
}): DayRow[] {
  return monthDaysUpTo(opts.month, opts.todayIST).map(date => {
    const visits = opts.visitsByDay[date] ?? 0
    const mark = opts.marksByDay[date] ?? null
    const working = opts.workingWeekdays.includes(isoWeekday(date))
    let status: DayStatus
    if (mark && !mark.countsAsWorkingDay) status = 'leave'
    else if (visits > 0) status = 'field'
    else if (mark) status = 'activity'
    else status = working ? 'no_update' : 'off'
    return { date, status, visits, mark }
  })
}

export function summariseDays(days: DayRow[], workingWeekdays: number[]): PersonSummary {
  let fieldDays = 0, visits = 0, leaveDays = 0, meetingDays = 0, otherDays = 0, noUpdateDays = 0, workingDays = 0
  for (const d of days) {
    if (workingWeekdays.includes(isoWeekday(d.date))) workingDays++
    visits += d.visits
    if (d.status === 'field') fieldDays++
    else if (d.status === 'leave') leaveDays++
    else if (d.status === 'no_update') noUpdateDays++
    else if (d.status === 'activity') { if (d.mark?.code === 'meeting') meetingDays++; else otherDays++ }
  }
  return { workingDays, fieldDays, visits, leaveDays, meetingDays, otherDays, noUpdateDays }
}

export function addSummaries(list: PersonSummary[]): PersonSummary {
  return list.reduce((a, s) => ({
    workingDays: a.workingDays + s.workingDays, fieldDays: a.fieldDays + s.fieldDays, visits: a.visits + s.visits,
    leaveDays: a.leaveDays + s.leaveDays, meetingDays: a.meetingDays + s.meetingDays, otherDays: a.otherDays + s.otherDays,
    noUpdateDays: a.noUpdateDays + s.noUpdateDays,
  }), { workingDays: 0, fieldDays: 0, visits: 0, leaveDays: 0, meetingDays: 0, otherDays: 0, noUpdateDays: 0 })
}

export const STATUS_TEXT: Record<DayStatus, string> = {
  leave: 'Leave', field: 'Field work', activity: 'Marked', no_update: 'No update', off: 'Off',
}

/** What to show for one day: "Field work", "Meeting", "Leave", "No update", "Off". */
export function dayLabel(d: DayRow): string {
  if (d.status === 'activity' || d.status === 'leave') return d.mark?.label ?? STATUS_TEXT[d.status]
  return STATUS_TEXT[d.status]
}

const csvCell = (v: string | number | null) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** One row per person per day, for Excel. */
export function toDayByDayCsv(rows: { name: string; headquarters: string; role: string; days: DayRow[] }[]): string {
  const head = ['Name', 'Headquarters', 'Role', 'Date', 'Status', 'Visits', 'Marked as', 'Note']
  const lines = [head.join(',')]
  for (const r of rows) {
    for (const d of r.days) {
      lines.push([r.name, r.headquarters, r.role, d.date, STATUS_TEXT[d.status], d.visits, d.mark?.label ?? '', d.mark?.note ?? ''].map(csvCell).join(','))
    }
  }
  return lines.join('\n')
}
