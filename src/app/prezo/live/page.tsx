import Link from 'next/link'
import { LiveAgent } from '@/components/prezo/LiveAgent'
import { formatDoctorName } from '@/lib/doctorName'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

/** Talk to Prezo about one doctor, by voice. Pick a doctor first if none is chosen. */
export default async function LivePage(props: { searchParams: Promise<{ rep?: string; doctor?: string }> }) {
  const { rep: code, doctor } = await props.searchParams
  const rep = code ? await repo.getRepByCode(code) : null
  if (!rep) return <div className="banner red">Pick a rep first. <Link href="/prezo">Back</Link></div>
  const date = (await repo.getPlanDate(rep.id)) ?? new Date().toISOString().slice(0, 10)

  if (!doctor) {
    const plan = await repo.getTodayPlan(rep.id, date)
    return (
      <>
        <Link href={`/prezo/today?rep=${rep.emp_code}`} className="small">← Today</Link>
        <h1>Talk to Prezo</h1>
        <p className="sub">Pick the doctor you want to talk about.</p>
        {plan.map((p) => (
          <Link key={p.doctor_id} href={`/prezo/live?rep=${rep.emp_code}&doctor=${p.doctor_id}`} className="card link-card">
            <span className="name">{formatDoctorName(p.name)}</span>
            <div className="small">{p.specialty} · {p.area}, {p.city}</div>
          </Link>
        ))}
        {plan.length === 0 && <div className="banner">No doctors planned today.</div>}
      </>
    )
  }

  const facts = await repo.getDoctorFacts(doctor, rep.id, date)
  if (!facts) return <div className="banner red">Doctor not found. <Link href={`/prezo/today?rep=${rep.emp_code}`}>Back</Link></div>
  const d = facts.doctor
  return (
    <>
      <Link href={`/prezo/card/${doctor}?rep=${rep.emp_code}`} className="small">← Talk card</Link>
      <h1>{formatDoctorName(d.name)}</h1>
      <p className="sub">{d.specialty} · {d.area}, {d.city} · Live voice</p>
      <LiveAgent repId={rep.id} repName={rep.name} doctorId={doctor} doctorName={formatDoctorName(d.name)} specialty={d.specialty} language={rep.preferred_language} />
    </>
  )
}
