import Link from 'next/link'
import { TalkCardSection } from '@/components/prezo/TalkCardSection'
import { formatDoctorName } from '@/lib/doctorName'
import { ageBand } from '@/lib/prezo/contextPack'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

export default async function CardPage(props: { params: Promise<{ doctorId: string }>; searchParams: Promise<{ rep?: string; refresh?: string }> }) {
  const { doctorId } = await props.params
  const { rep: code, refresh } = await props.searchParams
  const rep = code ? await repo.getRepByCode(code) : null
  if (!rep) return <div className="banner red">Pick a rep first. <Link href="/prezo">Back</Link></div>
  const date = (await repo.getPlanDate(rep.id)) ?? new Date().toISOString().slice(0, 10)
  const facts = await repo.getDoctorFacts(doctorId, rep.id, date)
  if (!facts) return <div className="banner red">Doctor not found. <Link href={`/prezo/today?rep=${rep.emp_code}`}>Back</Link></div>
  const d = facts.doctor
  const back = `/prezo/today?rep=${rep.emp_code}`
  return (
    <>
      <Link href={back} className="small">← Today</Link>
      <Link href={`/prezo/live?rep=${rep.emp_code}&doctor=${doctorId}`} className="btn small alt" style={{ margin: '8px 0' }}>🎙 Talk to Prezo (voice)</Link>
      <h1>{formatDoctorName(d.name)}</h1>
      <p className="sub">{d.specialty} · {d.area}, {d.city}</p>
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="chip">{ageBand(d.dob, date)}</span>
        {d.workload && <span className={`chip ${d.workload === 'high' ? 'amber' : ''}`}>{d.workload} workload</span>}
        {d.best_time_window && <span className="chip">best: {d.best_time_window}</span>}
        {d.interests.map((i) => <span key={i} className="chip green">{i}</span>)}
        {facts.signals.map((s, i) => <span key={i} className="chip blue">{s.detail}</span>)}
      </div>
      <TalkCardSection rep={rep} doctorId={doctorId} date={date} backHref={back} refresh={refresh === '1'} />
    </>
  )
}
