// Today's prep: the rep's doctors for today, each with the AI talk card. Lives inside the normal app shell.
import Link from 'next/link'
import { PrepList, type PrepRow } from '@/components/prezo/PrepList'
import { requireSession } from '@/lib/auth-server'
import { formatDoctorName } from '@/lib/doctorName'
import { istToday } from '@/lib/prezo/dates'
import * as repo from '@/lib/prezo/repo'
import '@/app/prezo/prezo.css'

export const dynamic = 'force-dynamic'

const wrap = (children: React.ReactNode) => (
  <div className="pz pz-embed" style={{ maxWidth: 760, margin: '0 auto', padding: '1rem' }}>{children}</div>
)

export default async function PrepPage() {
  const { profile } = await requireSession()
  if (profile.role !== 'rep') {
    return wrap(
      <>
        <h1>Today&apos;s prep</h1>
        <div className="banner">Talk cards are prepared for each rep&apos;s own doctors. Open any doctor in <Link href="/dashboard/doctors">My Doctors</Link>, then choose <b>Prep (AI)</b>, to see the assigned rep&apos;s card.</div>
      </>,
    )
  }
  try {
    const date = istToday()
    let rows = await repo.getTodayPlan(profile.id, date)
    let note = ''
    if (rows.length === 0) {
      rows = await repo.getAssignedDoctors(profile.id, date)
      note = 'No doctors are planned for today, so these are your doctors. Plan your day in the Daily Planner.'
    }
    const list: PrepRow[] = rows.map((r) => ({
      doctorId: r.doctor_id, name: formatDoctorName(r.name), subtitle: [r.specialty, r.area, r.city].filter(Boolean).join(' · '),
      workload: r.workload, signals: r.open_signals, status: r.plan_status,
    }))
    return wrap(
      <>
        <h1>Today&apos;s prep</h1>
        <p className="sub">{date} · {list.length} doctor{list.length === 1 ? '' : 's'}. Open a card to read the headline, the facts and the link before you go in. For you only: nothing is sent to the doctor.</p>
        {note && <div className="banner">{note} <Link href="/dashboard/planner">Open Daily Planner</Link></div>}
        {list.length === 0 ? <div className="banner">You have no doctors assigned yet.</div> : <PrepList repId={profile.id} rows={list} />}
      </>,
    )
  } catch (e) {
    return wrap(<><h1>Today&apos;s prep</h1><div className="banner red">Prep is not available right now: {(e as Error).message.slice(0, 140)}</div></>)
  }
}
