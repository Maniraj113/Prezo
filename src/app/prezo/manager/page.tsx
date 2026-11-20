import { formatDoctorName } from '@/lib/doctorName'
import { managerSummary } from '@/lib/prezo/repo'
import { ANGLE_LABEL, type AngleType } from '@/lib/prezo/types'

export const dynamic = 'force-dynamic'

export default async function ManagerPage() {
  const s = await managerSummary().catch(() => null)
  if (!s) return <div className="banner red">Database not reachable. See README: Local verification.</div>
  return (
    <>
      <h1>What is working</h1>
      <p className="sub">Which angles reps used and how doctors responded. Demo data.</p>
      <h2>Angles used</h2>
      <div className="card"><table><thead><tr><th>Angle</th><th>Used</th><th>Engaged</th><th>Rate</th></tr></thead><tbody>
        {s.angles.map((a) => <tr key={a.angle_type}><td>{ANGLE_LABEL[a.angle_type as AngleType] ?? a.angle_type}</td><td>{a.uses}</td><td>{a.engaged}</td><td>{Math.round((100 * Number(a.engaged)) / Math.max(1, Number(a.uses)))}%</td></tr>)}
      </tbody></table></div>
      <h2>Commitment rate</h2>
      <div className="card"><table><thead><tr><th>Visits</th><th>Count</th><th>Committed</th><th>%</th></tr></thead><tbody>
        {s.commit.map((c) => <tr key={c.visit_type}><td>{c.visit_type}</td><td>{c.visits}</td><td>{c.committed_visits}</td><td>{c.commit_pct}</td></tr>)}
      </tbody></table><p className="small">Built into the demo data. Not evidence. The pilot has to prove it.</p></div>
      <h2>Open signals</h2>
      <div className="card">{s.signals.length === 0 ? <span className="small">None</span> : s.signals.map((x, i) => <div key={i} style={{ padding: '6px 0' }}><span className="name">{formatDoctorName(x.name)}</span> <span className="chip blue">{x.signal_type.replace('_', ' ')}</span> <span className="small">{x.rep}</span></div>)}</div>
      <h2>Stalled doctors (3+ visits, no commitment)</h2>
      <div className="card">{s.stalled.length === 0 ? <span className="small">None</span> : s.stalled.map((x, i) => <div key={i} className="row between" style={{ padding: '6px 0' }}><span className="name grow">{formatDoctorName(x.name)}</span><span className="small">{x.visit_count} visits · {x.rep}</span></div>)}</div>
      <p className="small">Feedback taps in the last day: {s.feedbackToday}</p>
    </>
  )
}
