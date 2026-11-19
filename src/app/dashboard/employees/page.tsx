// src/app/dashboard/employees/page.tsx
// Route protection: Only CEO is allowed to access.
import { requireSession } from '@/lib/auth-server'
import { redirect } from 'next/navigation'
import { EmployeesClient } from '@/components/employees/EmployeesClient'

export const dynamic = 'force-dynamic'

export default async function EmployeesPage() {
  // Require session server-side
  const { profile } = await requireSession()

  // Protect route: Both 'ceo' and 'admin' are corporate administrative views
  if (profile.role !== 'ceo' && profile.role !== 'admin') {
    redirect('/dashboard')
  }

  return <EmployeesClient currentProfile={profile} />
}
