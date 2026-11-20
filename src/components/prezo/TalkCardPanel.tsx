import { ageBand } from '@/lib/prezo/contextPack'
import { istToday } from '@/lib/prezo/dates'
import * as repo from '@/lib/prezo/repo'
import { TalkCardSection } from './TalkCardSection'
import '@/app/prezo/prezo.css'

/**
 * The talk card inside the EXISTING Doctor 360 page. The signed-in person is a rep (their own card) or a manager
 * (the assigned rep's card). It never breaks the page: any problem shows a small note instead.
 */
export async function TalkCardPanel({ doctorId, viewerId, viewerRole, assignedRepId }: {
  doctorId: string; viewerId: string; viewerRole: string; assignedRepId: string | null
}) {
  const wrap = (children: React.ReactNode) => (
    <section id="talk-card" className="pz pz-embed" style={{ margin: '0 0 1rem 0' }}>
      <details open className="card" style={{ padding: 0 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 800, padding: '12px 14px' }}>Talk card (AI): prepare before the visit</summary>
        <div style={{ padding: '0 14px 14px' }}>{children}</div>
      </details>
    </section>
  )
  try {
    const repId = viewerRole === 'rep' ? viewerId : assignedRepId
    if (!repId) return wrap(<p className="small">No rep is assigned to this doctor, so there is no talk card.</p>)
    const rep = await repo.getRepById(repId)
    if (!rep) return wrap(<p className="small">Talk card is not available for this rep yet.</p>)
    const date = istToday()
    const facts = await repo.getDoctorFacts(doctorId, rep.id, date)
    return wrap(
      <>
        {viewerRole !== 'rep' && <p className="small" style={{ marginTop: 0 }}>Card for the assigned rep: <b>{rep.name}</b></p>}
        {facts && (
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="chip">{ageBand(facts.doctor.dob, date)}</span>
            {facts.doctor.workload && <span className={`chip ${facts.doctor.workload === 'high' ? 'amber' : ''}`}>{facts.doctor.workload} workload</span>}
            {facts.doctor.interests.map((i) => <span key={i} className="chip green">{i}</span>)}
            {facts.signals.map((s, i) => <span key={i} className="chip blue">{s.detail}</span>)}
          </div>
        )}
        <TalkCardSection rep={rep} doctorId={doctorId} date={date} embedded />
      </>,
    )
  } catch (e) {
    return wrap(<p className="small">Talk card unavailable right now: {(e as Error).message.slice(0, 120)}</p>)
  }
}
