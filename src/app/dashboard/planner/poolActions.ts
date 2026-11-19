'use server'
// src/app/dashboard/planner/poolActions.ts
// Daily Planner "Doctor Pool": one SQL call returns the page of 10 (or the Plan my day
// top 10). The team scope comes from the session; owner ids sent by the browser are
// only used when they are inside that team.

import type { Doctor } from '@/types/database'
import { createClient } from '@/lib/supabase/server'
import { requireActor } from '@/lib/withAuth'
import { isDateStr, todayISTStr } from '@/lib/dates'
import { getCadenceTargets } from '@/lib/visitCadence'
import { getPlannerPool, getTeamScope } from '@/services/screenData'

const UUID = /^[0-9a-f-]{36}$/i
export type PlannerPoolResult = { success: true; total: number; rows: { doc: Doctor; need: number }[] } | { success: false; error: string }

export async function getPlannerPoolAction(input: {
  date: string
  /** Doctors assigned to these team members (selected rep, or everyone of the chosen role) */
  ownerIds?: string[] | null
  /** Whose monthly visits we are planning: rep | area_manager | division_manager */
  needRole?: string
  division?: string | null
  excludeIds?: string[]
  search?: string
  area?: string | null
  page?: number
  pageSize?: number
  /** 'suggest' = Plan my day top picks */
  sort?: 'need' | 'suggest'
  /** Pill filter */
  chip?: 'ALL' | 'overdue' | 'focus' | 'core' | 'non_prescriber' | 'committed'
}): Promise<PlannerPoolResult> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  if (!isDateStr(input.date)) return { success: false, error: 'Invalid date' }
  const supabase = await createClient()
  try {
    const scope = await getTeamScope(supabase, actor.tenantId, actor.employeeId, actor.role)
    const owners = (input.ownerIds || []).filter(id => UUID.test(id) && (!scope || scope.includes(id)))
    if ((input.ownerIds || []).length > 0 && owners.length === 0) return { success: true, total: 0, rows: [] }
    const needRole = ['rep', 'area_manager', 'division_manager'].includes(input.needRole || '') ? input.needRole! : 'rep'
    const pageSize = Math.min(Math.max(input.pageSize || 10, 1), 50)
    const page = Math.max(1, input.page || 1)
    const res = await getPlannerPool(supabase, {
      tenantId: actor.tenantId,
      scopeRepIds: scope,
      planMonth: input.date.slice(0, 7),
      needRole,
      ownerIds: owners.length ? owners : null,
      division: actor.role === 'ceo' || actor.role === 'admin' ? input.division ?? null : null,
      excludeIds: (input.excludeIds || []).filter(id => UUID.test(id)).slice(0, 2000),
      search: (input.search || '').slice(0, 80),
      area: (input.area || '').slice(0, 80) || null,
      targets: getCadenceTargets(actor.tenantId),
      limit: pageSize,
      offset: (page - 1) * pageSize,
      sort: input.sort === 'suggest' ? 'suggest' : 'need',
      todayIST: todayISTStr(),
      chip: input.chip && input.chip !== 'ALL' ? input.chip : null,
    })
    return { success: true, total: res.total, rows: res.rows || [] }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Pills (Overdue / Focus / Committed) need app_planner_pool from migration v26
    if (input.chip && input.chip !== 'ALL' && /app_planner_pool/.test(message) && /migration|could not find|does not exist/i.test(message)) {
      return { success: false, error: 'Filters need database update v26 (migration_v26_planner_pool_pills.sql). "All" works now.' }
    }
    return { success: false, error: message }
  }
}
