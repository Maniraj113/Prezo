// src/lib/utils.ts
// Shared utility functions used across the application.

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

// Tailwind class merging utility
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Calculate how many days ago a date was (negative = future)
export function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null
  
  const todayStr = getTodayIST()
  const today = new Date(todayStr)
  today.setHours(0, 0, 0, 0)
  
  const target = new Date(dateStr)
  target.setHours(0, 0, 0, 0)
  
  const diff = today.getTime() - target.getTime()
  return Math.round(diff / (1000 * 60 * 60 * 24))
}

// Returns a human-readable follow-up status
export type FollowUpStatus = 'overdue' | 'due_today' | 'due_soon' | 'active'

export function getFollowUpStatus(followUpDate: string | null): FollowUpStatus {
  if (!followUpDate) return 'active'
  const days = daysSince(followUpDate)
  if (days === null) return 'active'
  if (days > 0)  return 'overdue'
  if (days === 0) return 'due_today'
  // If it's in the next 7 days, it's due_soon
  if (days < 0 && days >= -7) return 'due_soon'
  return 'active'
}

// Color mapping for visit reactions
export const REACTION_COLORS = {
  interested: 'text-emerald-400',
  neutral: 'text-amber-400',
  resistant: 'text-rose-400',
}

// G-04: Format date — "Mon 2 Nov" (year added only when not current year).
// The legacy signature is preserved so all existing callers continue to work.
export function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Never'
  // DATE columns arrive as "YYYY-MM-DD" (UTC midnight). Force IST interpretation.
  const date = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00+05:30' : ''))
  const currentYear = new Date().getFullYear()
  const opts: Intl.DateTimeFormatOptions = {
    weekday: 'short',  // "Mon"
    day: 'numeric',    // "2"
    month: 'short',    // "Nov"
    timeZone: 'Asia/Kolkata',
  }
  if (date.getFullYear() !== currentYear) {
    opts.year = 'numeric'
  }
  return date.toLocaleDateString('en-IN', opts)
}

// Format time for display (e.g., "10.00am")
export function formatTime(dateStr: string | null): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  
  const hour = date.getHours() % 12 || 12
  const minute = date.getMinutes().toString().padStart(2, '0')
  const ampm = date.getHours() >= 12 ? 'pm' : 'am'
  
  return `${hour}.${minute}${ampm}`
}

// G-04: Format date and time — "22 Oct, 8:31 pm"
export function formatDateTime(dateStr: string | null): string {
  if (!dateStr) return 'Never'
  const date = new Date(dateStr)
  const datePart = date.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
  })
  const timePart = date.toLocaleTimeString('en-IN', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  }).toLowerCase()
  return `${datePart}, ${timePart}`
}


// ─────────────────────────────────────────────────────────────
// G-03: Display-only name & place formatters.
// These NEVER mutate stored data. Use only in render/display paths.
// ─────────────────────────────────────────────────────────────

/**
 * formatPersonName — title-case a stored name while preserving:
 *   • "Dr." / "Dr" prefix
 *   • Initials like "A." or "A.K."
 *   • Hyphenated names  e.g. "kumar-raj" → "Kumar-Raj"
 */
export function formatPersonName(raw: string | null | undefined): string {
  if (!raw) return ''
  const s = raw.trim()
  // Detect and preserve a leading honorific
  const honorificMatch = s.match(/^(dr\.?|mr\.?|mrs\.?|ms\.?|prof\.?)\s+/i)
  const honorific = honorificMatch ? honorificMatch[0].replace(/dr\.?\s*/i, 'Dr. ') : ''
  const rest = honorificMatch ? s.slice(honorificMatch[0].length) : s

  const titleWord = (word: string): string => {
    if (!word) return ''
    // Keep initials as-is: single letter(s) followed by a period
    if (/^[A-Za-z]\.([A-Za-z]\.)*$/.test(word)) return word.toUpperCase()
    // Hyphenated sub-words
    if (word.includes('-')) return word.split('-').map(titleWord).join('-')
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  }

  const titled = rest.split(/\s+/).map(titleWord).join(' ')
  return (honorific + titled).trim()
}

/**
 * employeeLabel — how an employee is shown in every picker and table:
 * "Mohan G · ANNA NAGAR". Headquarters replaces the employee ID so people can
 * tell two reps apart by where they work. Vacant positions show as "VACANT · HEADQUARTERS".
 */
export function employeeLabel(
  e: { name?: string | null; headquarters?: string | null; headquarter?: string | null; status?: string | null } | null | undefined
): string {
  if (!e) return ''
  const isVacant = e.status === 'inactive' || (e.name && e.name.toUpperCase() === 'VACANT')
  const hq = (e.headquarters ?? e.headquarter ?? '').trim()
  const name = isVacant ? 'VACANT' : formatPersonName(e.name)
  return hq && hq.toLowerCase() !== 'unassigned' ? `${name} · ${hq}` : name
}

/**
 * formatPlace — title-case area/city and de-duplicate when they are the same.
 * Returns "Chennai" instead of "Chennai, Chennai".
 */
export function formatPlace(area: string | null | undefined, city: string | null | undefined): string {
  const norm = (s?: string | null) => (s || '').trim().toLowerCase()
  const tcArea = area ? area.trim().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : ''
  const tcCity = city ? city.trim().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : ''

  if (!tcArea && !tcCity) return ''
  if (!tcArea) return tcCity
  if (!tcCity) return tcArea
  if (norm(area) === norm(city)) return tcCity
  return `${tcArea}, ${tcCity}`
}

// Returns relative time string (e.g., "18 days ago" or "in 3 days")
export function relativeDate(dateStr: string | null): string {
  if (!dateStr) return 'Never'
  const days = daysSince(dateStr)
  if (days === null) return 'Unknown'
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days > 1) return `${days} days ago`
  if (days === -1) return 'Tomorrow'
  return `In ${Math.abs(days)} days`
}

// Check if a date is within the next 7 days
export function isWithinNextWeek(dateStr: string | null): boolean {
  if (!dateStr) return false
  const days = daysSince(dateStr)
  return days !== null && days <= 0 && days >= -7
}

/**
 * IST Helpers for correct date mapping in India
 */
export function getISTDate(): Date {
  // Use a reliable way to get India time regardless of server/client local time
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
}

export function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export function getTomorrowIST(): string {
  const tomorrow = new Date(new Date().getTime() + 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(tomorrow);
}

export function getTimeIST(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date());
}


/** Message text from anything thrown (Error, string, Supabase error object, …). */
export function getErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
    return (err as { message: string }).message
  }
  return fallback
}
