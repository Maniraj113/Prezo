// @vitest-environment jsdom
// src/components/planner/__tests__/DailyPlanner.test.tsx
// Regressions: a removed doctor stayed on screen until the page was reloaded;
// "Plan my day" must be reachable from the header; pool pills reach the server.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { Doctor, DailyPlan } from '@/types/database'

const toggleDailyPlanAction = vi.fn(async (_: unknown) => ({ success: true }))
const batchPlanDoctorsAction = vi.fn(async (_: unknown) => ({ success: true, count: 1 }))
const getPlannerPoolAction = vi.fn(async (_: Record<string, unknown>) => ({ success: true as const, total: 0, rows: [] as { doc: Doctor; need: number }[] }))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/app/dashboard/planner/actions', () => ({
  toggleDailyPlanAction: (p: unknown) => toggleDailyPlanAction(p),
  batchPlanDoctorsAction: (p: unknown) => batchPlanDoctorsAction(p),
}))
vi.mock('@/app/dashboard/planner/poolActions', () => ({
  getPlannerPoolAction: (p: Record<string, unknown>) => getPlannerPoolAction(p),
}))
vi.mock('@/components/visits/LogVisitModal', () => ({ LogVisitModal: () => null }))

import { DailyPlanner } from '../DailyPlanner'
import { getTodayIST } from '@/lib/utils'

const today = getTodayIST()
const doc = (id: string, name: string, extra: Partial<Doctor> = {}): Doctor => ({
  id, name, specialty: 'GP', city: 'Chennai', assigned_rep_id: 'rep-1', status: 'active',
  created_at: '2026-01-01T00:00:00Z', converted_date: null, follow_up_date: null, ...extra,
} as unknown as Doctor)

describe('DailyPlanner', () => {
  beforeEach(() => {
    toggleDailyPlanAction.mockClear()
    batchPlanDoctorsAction.mockClear()
    getPlannerPoolAction.mockClear()
  })

  it('removes a planned doctor from the roster immediately (even when follow_up_date still points at the day)', async () => {
    const planned = doc('d1', 'Asha Kumar', { follow_up_date: today })
    const plan = {
      id: 'p1', rep_id: 'rep-1', doctor_id: 'd1', plan_date: today, planned_by_role: 'rep',
      status: 'pending', visited_at: null, visit_id: null, created_at: today,
    } as DailyPlan
    render(<DailyPlanner activeDate={today} doctors={[planned]} userId="rep-1" role="rep" initialDailyPlans={[plan]} />)
    expect(screen.getByRole('heading', { name: /Asha Kumar/i, level: 3 })).toBeTruthy()

    fireEvent.click(screen.getByTitle('Remove from plan'))

    await waitFor(() => expect(toggleDailyPlanAction).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('heading', { name: /Asha Kumar/i, level: 3 })).toBeNull()
  })

  it('offers Plan my day in the header even when the roster already has doctors', async () => {
    const planned = doc('d1', 'Asha Kumar', { follow_up_date: today })
    getPlannerPoolAction.mockResolvedValueOnce({ success: true, total: 0, rows: [] }) // pool page
    render(<DailyPlanner activeDate={today} doctors={[planned]} userId="rep-1" role="rep" />)
    await waitFor(() => expect(getPlannerPoolAction).toHaveBeenCalled())

    getPlannerPoolAction.mockResolvedValueOnce({ success: true, total: 1, rows: [{ doc: doc('d2', 'Bala Raman'), need: 2 }] })
    fireEvent.click(screen.getByRole('button', { name: 'Plan my day' }))

    await waitFor(() => expect(batchPlanDoctorsAction).toHaveBeenCalledTimes(1))
    expect(batchPlanDoctorsAction.mock.calls[0][0]).toMatchObject({ doctorIds: ['d2'], planDate: today })
    expect(getPlannerPoolAction.mock.calls.some(c => c[0].sort === 'suggest')).toBe(true)
  })

  it('sends the selected My Doctors pill to the pool query', async () => {
    render(<DailyPlanner activeDate={today} doctors={[]} userId="rep-1" role="rep" />)
    await waitFor(() => expect(getPlannerPoolAction).toHaveBeenCalled())
    expect(getPlannerPoolAction.mock.calls[0][0].chip).toBe('ALL')

    fireEvent.click(screen.getByRole('button', { name: 'Committed' }))
    await waitFor(() => expect(getPlannerPoolAction.mock.calls.some(c => c[0].chip === 'committed')).toBe(true))
  })
})
