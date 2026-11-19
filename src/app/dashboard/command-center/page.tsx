// src/app/dashboard/command-center/page.tsx
// Rep drill-down (from the CEO Command Center) and the doctor pool for managers.
// Filters live in the URL; the database returns only the visible page.
import { requireSession } from '@/lib/auth-server'
import { getCommandCenterData, parseHomeParams } from '@/services/commandCenterService'
import { CommandCenterClient } from '@/components/command-center/CommandCenterClient'

export const dynamic = 'force-dynamic'

export default async function CommandCenterPage(props: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const searchParams = await props.searchParams
  const { profile } = await requireSession()
  const focusRepId = searchParams.rep && /^[0-9a-f-]{36}$/i.test(searchParams.rep) ? searchParams.rep : undefined
  const params = parseHomeParams(searchParams, profile.role, Boolean(focusRepId))

  const data = await getCommandCenterData({
    params,
    userRole: profile.role,
    userProfileId: profile.id,
    userDivision: profile.division,
    userTenantId: profile.tenant_id,
    focusRepId,
  })
  // CEO Home division filter, kept for "Back to Overview"
  const division = searchParams.division
  const backHref = focusRepId
    ? `/dashboard?month=${encodeURIComponent(data.selectedMonth)}${division ? `&division=${encodeURIComponent(division)}` : ''}`
    : undefined

  return (
    <CommandCenterClient
      data={data}
      userRole={profile.role}
      userProfileId={profile.id}
      userDivision={profile.division}
      userName={profile.name}
      basePath="/dashboard/command-center"
      focusRepId={focusRepId}
      backHref={backHref}
    />
  )
}
