'use client'
// src/components/doctors/DoctorProfileClient.tsx
// The Doctor 360 page (/dashboard/doctors/[id]). It is the same profile as the pop-up opened from the
// lists (DoctorDetailsModal), shown as a page: one set of tabs, edit form, dialogs and actions.

import { useRouter } from 'next/navigation'
import { DoctorDetailsModal } from './DoctorDetailsModal'
import type { Doctor, Product, RepOption, UserRole } from '@/types/database'

interface DoctorProfileClientProps {
  doctor: Doctor
  products: Product[]
  currentUserId: string
  userRole: UserRole
  repList?: RepOption[]
  committedDoctorIds?: string[]
  initialTab?: 'overview' | 'prep' | 'activity' | 'sales'
}

export function DoctorProfileClient({ doctor, products, currentUserId, userRole, repList = [], committedDoctorIds = [], initialTab }: DoctorProfileClientProps) {
  const router = useRouter()
  return (
    <DoctorDetailsModal
      layout="page"
      initialTab={initialTab}
      initialDoctor={doctor}
      products={products}
      currentUserId={currentUserId}
      userRole={userRole}
      repList={repList}
      committedDoctorIds={committedDoctorIds}
      // Close (X): back to where the user came from; after a deactivation: the doctor list
      onClose={() => { if (typeof window !== 'undefined' && window.history.length > 1) router.back(); else router.push('/dashboard/doctors') }}
      onDeactivated={() => router.push('/dashboard/doctors')}
    />
  )
}
