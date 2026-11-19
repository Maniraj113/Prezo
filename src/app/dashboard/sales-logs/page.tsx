// src/app/dashboard/sales-logs/page.tsx
// Merged into single Sales screen per Requirement #19
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function SalesLogsPage() {
  redirect('/dashboard/secondary-sales')
}

