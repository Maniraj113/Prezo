/** Today's date (YYYY-MM-DD) in Indian time. The existing app works in IST. */
export function istToday(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}
