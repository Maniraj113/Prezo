'use client'
// src/components/dashboard/TeamPeopleSection.tsx
// "My team" on the area / division manager Home: who is in the team and what they hold: headquarters, doctors by
// class (Focus / Core / Non-prescriber) and commitment (Committed / Partial / Uncommitted). Visits and newly
// committed are in the Team Reps table above, so they are not repeated here. Division is a heading row; a vacant
// position shows as VACANT. Scrolls sideways on a phone with the name kept in view.

import { TeamPeopleCard } from './TeamPeopleCard'
import type { CeoPersonRow, CeoRole } from '@/services/ceoCommandCenterService'

export function TeamPeopleSection({
  people, month, monthLabel,
}: {
  people: CeoPersonRow[]
  month: string
  monthLabel: string
}) {
  // Only roles that have people in this team (a manager is not listed among their own team)
  const roles = (['rep', 'area_manager', 'division_manager'] as CeoRole[]).filter(r => people.some(p => p.role === r))
  if (roles.length === 0) return null
  return (
    <TeamPeopleCard
      people={people}
      tableView="doctors"
      hideNewCommitted
      periodLabel={monthLabel}
      month={month}
      repHref={id => `/dashboard/command-center?month=${month}&rep=${id}`}
      roles={roles}
    />
  )
}
