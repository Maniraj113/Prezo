// src/app/dashboard/planner/loading.tsx — G-07: Daily Planner Skeletons
import { SkeletonList, SkeletonCard } from '@/components/ui/Skeleton'

export default function Loading() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2rem' }}>
      {/* Header Skeleton */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
        <div>
          <div style={{ width: '110px', height: '24px', background: '#E2E8F0', borderRadius: '6px', marginBottom: '6px' }} />
          <div style={{ width: '150px', height: '14px', background: '#F1F5F9', borderRadius: '4px' }} />
        </div>
        <div style={{ width: '120px', height: '40px', background: '#E2E8F0', borderRadius: '8px' }} />
      </div>

      {/* Segmented Date Picker Skeleton */}
      <div style={{ height: '40px', background: '#F1F5F9', borderRadius: '0.5rem', width: '100%' }} />

      {/* Progress Card Skeleton */}
      <SkeletonCard height={80} />

      {/* Doctor Pool Rows */}
      <SkeletonList count={6} height={64} />
    </div>
  )
}
