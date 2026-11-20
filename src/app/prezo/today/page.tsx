import Link from 'next/link'
import { PrepareDayButton } from '@/components/prezo/PrepareDayButton'
import { formatDoctorName } from '@/lib/doctorName'
import { getPlanDate, getRepByCode, getTodayPlan } from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

export default async function TodayPage(props: { searchParams: Promise<{ rep?: string }> }) {
  const { rep: code } = await props.searchParams
  const rep = code ? await getRepByCode(code) : null
  if (!rep) return <div className="banner red">Pick a rep first. <Link href="/prezo">Back</Link></div>
  const date = await getPlanDate(rep.id)
  const plan = date ? await getTodayPlan(rep.id, date) : []
  const pending = plan.filter((p) => p.plan_status === 'pending').length
  return (
    <>
      <h1>{rep.name}</h1>
      <p className="sub">{date ? `Plan for ${date}` : 'No plan'} · {pending} to visit · {rep.headquarters}</p>
      {rep.status === 'on_leave' && <div className="banner">On leave. No doctors planned. A manager can reassign this list.</div>}
      {plan.length > 0 && <PrepareDayButton rep={rep.emp_code} />}
      {plan.map((p) => (
        <Link key={p.doctor_id} href={`/prezo/card/${p.doctor_id}?rep=${rep.emp_code}`} className="card link-card">
          <div className="row between">
            <span className="name grow">{formatDoctorName(p.name)}</span>
            <span className={`chip ${p.plan_status === 'completed' ? 'green' : ''}`}>{p.plan_status}</span>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <span className="small">{p.specialty} · {p.area}, {p.city}</span>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            {p.workload && <span className={`chip ${p.workload === 'high' ? 'amber' : ''}`}>{p.workload} workload</span>}
            {p.best_time_window && <span className="chip">{p.best_time_window}</span>}
            {p.open_signals > 0 && <span className="chip blue">{p.open_signals} signal{p.open_signals > 1 ? 's' : ''}</span>}
            <span className={`chip ${p.has_card ? 'green' : ''}`}>{p.has_card ? 'card ready' : 'no card yet'}</span>
          </div>
        </Link>
      ))}
    </>
  )
}
