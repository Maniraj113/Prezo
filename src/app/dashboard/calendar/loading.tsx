// src/app/dashboard/calendar/loading.tsx
export default function Loading() {
  return (
    <div style={{ minHeight: '60vh', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem 1rem' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '1.25rem', padding: '1.5rem 2.25rem', boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.1)', border: '1px solid #E2E8F0', fontWeight: 700, color: '#475569' }}>
        Loading calendar…
      </div>
    </div>
  )
}
