// src/app/dashboard/reports/loading.tsx
export default function ReportsLoading() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '3rem' }}>
      <div style={{
        height: '80px',
        borderRadius: '1.25rem',
        background: '#fff',
        border: '1px solid rgba(0,0,0,0.06)'
      }} />
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '1rem'
      }}>
        {[1, 2, 3, 4].map(i => (
          <div key={i} style={{ height: '100px', background: '#fff', borderRadius: '1rem' }} />
        ))}
      </div>
      <div style={{ height: '400px', background: '#fff', borderRadius: '1.25rem' }} />
    </div>
  )
}
