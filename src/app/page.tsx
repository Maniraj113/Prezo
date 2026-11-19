// src/app/page.tsx
// Root redirect: sends user to /dashboard/doctors (rep/area_manager) or /dashboard (others)
import { redirect } from 'next/navigation'
import { requireSession } from '@/lib/auth-server'

export default async function RootPage() {
  const { profile } = await requireSession()
  if (profile.role === 'rep' || profile.role === 'area_manager') {
    redirect('/dashboard/doctors')
  } else {
    redirect('/dashboard')
  }
}

