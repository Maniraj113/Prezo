'use client'
// src/app/dashboard/loading.tsx — Premium Skeleton Transition

export default function Loading() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', animation: 'fadeIn 0.3s ease-out' }}>
      
      {/* Header Skeleton */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <div style={{ width: '80px', height: '14px', background: 'rgba(0,0,0,0.05)', borderRadius: '4px', marginBottom: '12px' }}></div>
          <div style={{ width: '240px', height: '40px', background: 'rgba(0,0,0,0.05)', borderRadius: '8px', marginBottom: '12px' }}></div>
          <div style={{ width: '180px', height: '18px', background: 'rgba(0,0,0,0.05)', borderRadius: '4px' }}></div>
        </div>
        <div style={{ width: '140px', height: '44px', background: 'rgba(0,0,0,0.05)', borderRadius: '12px' }}></div>
      </div>

      {/* KPI Grid Skeleton */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        {[1, 2, 3, 4].map(i => (
          <div key={i} style={{ height: '140px', background: '#fff', border: '1px solid rgba(0,0,0,0.05)', borderRadius: '1.25rem', padding: '1.25rem' }}>
            <div style={{ width: '40px', height: '40px', background: 'rgba(0,0,0,0.03)', borderRadius: '10px', marginBottom: '1rem' }}></div>
            <div style={{ width: '60px', height: '24px', background: 'rgba(0,0,0,0.03)', borderRadius: '4px', marginBottom: '8px' }}></div>
            <div style={{ width: '100px', height: '12px', background: 'rgba(0,0,0,0.02)', borderRadius: '4px' }}></div>
          </div>
        ))}
      </div>

      {/* Main Content Skeleton */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.25rem' }}>
        <div style={{ height: '400px', background: '#fff', border: '1px solid rgba(0,0,0,0.05)', borderRadius: '1.5rem' }}>
           <div style={{ padding: '1.5rem', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between' }}>
             <div style={{ width: '120px', height: '20px', background: 'rgba(0,0,0,0.03)', borderRadius: '4px' }}></div>
             <div style={{ width: '60px', height: '14px', background: 'rgba(0,0,0,0.03)', borderRadius: '4px' }}></div>
           </div>
           <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
             {[1, 2, 3].map(i => (
               <div key={i} style={{ display: 'flex', gap: '1rem', padding: '1rem', background: 'rgba(0,0,0,0.01)', borderRadius: '1rem' }}>
                 <div style={{ width: '44px', height: '44px', background: 'rgba(0,0,0,0.03)', borderRadius: '12px' }}></div>
                 <div style={{ flex: 1 }}>
                   <div style={{ width: '140px', height: '16px', background: 'rgba(0,0,0,0.03)', borderRadius: '4px', marginBottom: '8px' }}></div>
                   <div style={{ width: '100px', height: '12px', background: 'rgba(0,0,0,0.02)', borderRadius: '4px' }}></div>
                 </div>
               </div>
             ))}
           </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
    </div>
  )
}
