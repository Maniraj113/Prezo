import Link from 'next/link'
import { listReps } from '@/lib/prezo/repo'

export const dynamic = 'force-dynamic'

export default async function PrezoHome() {
  let reps: Awaited<ReturnType<typeof listReps>> = []
  let error = ''
  try { reps = await listReps() } catch (e) { error = (e as Error).message }
  return (
    <>
      <h1>Who are you?</h1>
      <p className="sub">Pick a rep. Demo only: no login.</p>
      {error && (
        <div className="banner red">
          <b>Database is waking up or unreachable.</b> If the database was paused (scale-to-zero), it takes ~20 seconds to wake.
          <div className="small" style={{ marginTop: 4 }}>{error}</div>
          <div style={{ marginTop: 8 }}>
            <Link href="/prezo" className="btn small">Retry now</Link>
          </div>
        </div>
      )}
      {reps.map((r) => (
        <Link key={r.id} href={`/prezo/today?rep=${r.emp_code}`} className="card link-card">
          <div className="row between">
            <span className="name">{r.name}</span>
            {r.status === 'on_leave' ? <span className="chip amber">On leave</span> : <span className="chip">{r.headquarters}</span>}
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            {r.strengths.map((s) => <span key={s} className="chip green">{s}</span>)}
            <span className="small">{r.languages.join(' / ')}</span>
          </div>
        </Link>
      ))}
      <Link href="/prezo/manager" className="btn alt" style={{ width: '100%', marginTop: 8 }}>Manager view</Link>
    </>
  )
}
