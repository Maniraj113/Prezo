import Link from 'next/link'
import { CardView } from '@/components/prezo/CardView'
import { formatDoctorName } from '@/lib/doctorName'
import { generateCards } from '@/lib/prezo/aiClient'
import { getOrCreateCard } from '@/lib/prezo/cardService'
import { ageBand } from '@/lib/prezo/contextPack'
import * as repo from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

export default async function CardPage(props: { params: Promise<{ doctorId: string }>; searchParams: Promise<{ rep?: string; refresh?: string }> }) {
  const { doctorId } = await props.params
  const { rep: code, refresh } = await props.searchParams
  const rep = code ? await repo.getRepByCode(code) : null
  if (!rep) return <div className="banner red">Pick a rep first. <Link href="/prezo">Back</Link></div>
  const date = (await repo.getPlanDate(rep.id)) ?? new Date().toISOString().slice(0, 10)
  const result = await getOrCreateCard(rep, doctorId, date, { repo, generate: (p) => generateCards(p) }, { refresh: refresh === '1' })
  const facts = await repo.getDoctorFacts(doctorId, rep.id, date)
  if (!facts) return <div className="banner red">Doctor not found. <Link href={`/prezo/today?rep=${rep.emp_code}`}>Back</Link></div>
  const d = facts.doctor
  return (
    <>
      <Link href={`/prezo/today?rep=${rep.emp_code}`} className="small">← Today</Link>
      <h1>{formatDoctorName(d.name)}</h1>
      <p className="sub">{d.specialty} · {d.area}, {d.city}</p>
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="chip">{ageBand(d.dob, date)}</span>
        {d.workload && <span className={`chip ${d.workload === 'high' ? 'amber' : ''}`}>{d.workload} workload</span>}
        {d.best_time_window && <span className="chip">best: {d.best_time_window}</span>}
        {d.interests.map((i) => <span key={i} className="chip green">{i}</span>)}
        {facts.signals.map((s, i) => <span key={i} className="chip blue">{s.detail}</span>)}
      </div>
      {result.warning && <div className="banner">{result.warning}</div>}
      {result.card ? (
        <CardView
          repCode={rep.emp_code} doctorId={doctorId} date={date}
          card={{ id: result.card.id, angles: result.card.angles, room: result.card.read_the_room, why: result.card.why, mode: result.card.source_mode, source: result.source }}
        />
      ) : (
        <div className="banner red"><b>No card available.</b> {result.warning ?? ''} Start the AI service (see README) and try again.<br />
          <Link className="btn small" style={{ marginTop: 8 }} href={`/prezo/card/${doctorId}?rep=${rep.emp_code}&refresh=1`}>Try again</Link></div>
      )}
    </>
  )
}
