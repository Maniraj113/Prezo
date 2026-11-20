import '@/app/prezo/prezo.css'
import { formatDoctorName } from '@/lib/doctorName'
import { managerSummary } from '@/lib/prezo/repo'
import { ANGLE_LABEL, type AngleType } from '@/lib/prezo/types'
import { requireSession } from '@/lib/auth-server'

export const dynamic = 'force-dynamic'

/** Managers: which talk-card angles reps use, how doctors respond, and who is stalled. Inside the dashboard shell. */
export default async function PrepInsightsPage() {
  const { profile } = await requireSession()
  if (profile.role === 'rep') return <div className="pz pz-embed"><div className="banner">This page is for managers. Your talk cards are in My Doctors, under PREP (AI).</div></div>
  const s = await managerSummary().catch(() => null)
  if (!s) return <div className="pz pz-embed"><div className="banner red">Could not read the prep results from the database.</div></div>
  return (
    <div className="pz pz-embed" style={{ padding: '1rem' }}>
      <h1>Prep results</h1>
      <p className="sub">Which talk-card angles reps use before a visit, and how doctors respond.</p>
      <h2>Angles used</h2>
      <div className="card"><table><thead><tr><th>Angle</th><th>Used</th><th>Engaged</th><th>Rate</th></tr></thead><tbody>
        {s.angles.map((a) => <tr key={a.angle_type}><td>{ANGLE_LABEL[a.angle_type as AngleType] ?? a.angle_type}</td><td>{a.uses}</td><td>{a.engaged}</td><td>{Math.round((100 * Number(a.engaged)) / Math.max(1, Number(a.uses)))}%</td></tr>)}
      </tbody></table></div>
      <h2>Commitment rate</h2>
      <div className="card"><table><thead><tr><th>Visits</th><th>Count</th><th>Committed</th><th>%</th></tr></thead><tbody>
        {s.commit.map((c) => <tr key={c.visit_type}><td>{c.visit_type}</td><td>{c.visits}</td><td>{c.committed_visits}</td><td>{c.commit_pct}</td></tr>)}
      </tbody></table></div>
      <h2>Open signals about doctors</h2>
      <div className="card">{s.signals.length === 0 ? <span className="small">None</span> : s.signals.map((x, i) => <div key={i} style={{ padding: '6px 0' }}><span className="name">{formatDoctorName(x.name)}</span> <span className="chip blue">{x.signal_type.replace('_', ' ')}</span> <span className="small">{x.rep}</span></div>)}</div>
      <h2>Stalled doctors (3+ visits, no commitment)</h2>
      <div className="card">{s.stalled.length === 0 ? <span className="small">None</span> : s.stalled.map((x, i) => <div key={i} className="row between" style={{ padding: '6px 0' }}><span className="name grow">{formatDoctorName(x.name)}</span><span className="small">{x.visit_count} visits · {x.rep}</span></div>)}</div>
      <p className="small">Feedback taps in the last day: {s.feedbackToday}</p>
    </div>
  )
}
