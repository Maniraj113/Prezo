export default function PrezoLoading() {
  return (
    <div className="card">
      <div className="name">Loading Prezo…</div>
      <div className="small" style={{ marginTop: 6 }}>
        If the database was paused (scale-to-zero), waking it up takes ~20 seconds on the first visit.
      </div>
    </div>
  )
}
