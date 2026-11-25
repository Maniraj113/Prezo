'use client'
import { useState } from 'react'
import { ROLES, TEAM_SIZES } from '@/lib/prezo/siteLead'

/** Pilot request form. Posts to /api/site/pilot. Shows a clear result either way. */
export function PilotForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setState('sending'); setError('')
    try {
      const r = await fetch('/api/site/pilot', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: f.get('name'), company: f.get('company'), role: f.get('role'), team_size: f.get('team_size'),
          contact: f.get('contact'), message: f.get('message') || undefined, consent: f.get('consent') === 'on', website: f.get('website') || undefined,
        }),
      })
      const j = (await r.json().catch(() => ({}))) as { error?: string }
      if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Please try again.')
      setState('done')
    } catch (err) { setError((err as Error).message); setState('idle') }
  }

  if (state === 'done') return <div className="ps-done" role="status"><b>Thank you.</b> We have your request and will contact you about the pilot.</div>

  return (
    <form className="ps-form" onSubmit={submit} noValidate>
      <label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>
      <label>Company<input name="company" autoComplete="organization" required minLength={2} maxLength={120} /></label>
      <div className="ps-row2">
        <label>Your role<select name="role" required defaultValue="">{<option value="" disabled>Choose</option>}{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label>Team size<select name="team_size" required defaultValue="">{<option value="" disabled>Choose</option>}{TEAM_SIZES.map((r) => <option key={r}>{r}</option>)}</select></label>
      </div>
      <label>Email or phone<input name="contact" autoComplete="email" required maxLength={120} /></label>
      <label>Anything we should know? (optional)<textarea name="message" rows={3} maxLength={500} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="ps-hp" />
      <label className="ps-check"><input type="checkbox" name="consent" required /> I agree to be contacted about a Prezo pilot.</label>
      {error && <div className="ps-err" role="alert">{error}</div>}
      <button className="ps-btn ps-btn-primary" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Request a pilot'}</button>
    </form>
  )
}
