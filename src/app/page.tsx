// src/app/page.tsx
// Root redirect: sends user to /dashboard/doctors (rep/area_manager) or /dashboard (others)
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth-server'

export default async function RootPage() {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }
  if (session.profile.role === 'rep' || session.profile.role === 'area_manager') {
    redirect('/dashboard/doctors')
  } else {
    redirect('/dashboard')
  }
}

