// src/components/employees/EmployeesStats.tsx
'use client'
// One thin row of counts: Total, Reps, Managers, Executive.

interface EmployeesStatsProps {
  totalCount: number
  repCount: number
  managerCount: number
  adminCount: number
}

export function EmployeesStats({ totalCount, repCount, managerCount, adminCount }: EmployeesStatsProps) {
  const items = [
    { label: 'Total', value: totalCount, color: '#0F172A' },
    { label: 'Reps', value: repCount, color: '#059669' },
    { label: 'Managers', value: managerCount, color: '#7C3AED' },
    { label: 'Executive', value: adminCount, color: '#D97706' },
  ]
  return (
    <div role="group" aria-label="Headcount" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.625rem', marginBottom: '0.75rem' }}>
      {items.map((item, i) => (
        <div key={item.label} style={{ padding: '0.4rem 0.5rem', textAlign: 'center', borderLeft: i ? '1px solid #F1F5F9' : 'none', minWidth: 0 }}>
          <div style={{ fontSize: '1rem', fontWeight: 800, color: item.color, lineHeight: 1.1 }}>{item.value}</div>
          <div style={{ fontSize: '0.625rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{item.label}</div>
        </div>
      ))}
    </div>
  )
}
