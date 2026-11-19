import { describe, it, expect, vi } from 'vitest'
import { assertTeamAccess, assertHeadquartersAccess, Actor } from '@/lib/withAuth'

// Mock createClient in @/lib/supabase/server
vi.mock('@/lib/supabase/server', () => {
  return {
    createClient: vi.fn(async () => {
      const createQueryBuilder = (table: string) => {
        let selectedCols = '*'
        const filters: any[] = []

        const builder: any = {
          select: (cols: string) => {
            selectedCols = cols
            return builder
          },
          eq: (col: string, val: any) => {
            filters.push({ type: 'eq', col, val })
            return builder
          },
          // .or('status.eq.active,role.eq.rep'): reps who left stay in their manager's scope (the mock has no status data)
          or: (_expr: string) => builder,
          in: (col: string, vals: any[]) => {
            filters.push({ type: 'in', col, vals })
            return builder
          },
          then: (resolve: any) => {
            if (table === 'employees') {
              const managerEq = filters.find(f => f.type === 'eq' && f.col === 'manager_id')
              const managerIn = filters.find(f => f.type === 'in' && f.col === 'manager_id')

              if (managerEq) {
                if (managerEq.val === 'am-udayan-id') {
                  return resolve({
                    data: [
                      { id: 'rep-ashwin-id', role: 'rep', headquarters: 'ANNA NAGAR', territory: 'ANNA NAGAR' },
                      { id: 'rep-prakash-g-id', role: 'rep', headquarters: 'PURASAIWALKAM', territory: 'PURASAIWALKAM' },
                      { id: 'rep-selva-id', role: 'rep', headquarters: 'VADAPALANI', territory: 'VADAPALANI' }
                    ]
                  })
                }
                if (managerEq.val === 'am-ramasamy-id') {
                  return resolve({
                    data: [
                      { id: 'rep-prakash-m-id', role: 'rep', headquarters: 'MADURAI-1', territory: 'MADURAI-1' },
                      { id: 'rep-venkatesh-id', role: 'rep', headquarters: 'MADURAI-2', territory: 'MADURAI-2' }
                    ]
                  })
                }
                if (managerEq.val === 'dbm-mohan-id') {
                  return resolve({
                    data: [
                      { id: 'am-udayan-id', role: 'area_manager', headquarters: 'CHENNAI-1', territory: 'CHENNAI-1' },
                      { id: 'am-ramasamy-id', role: 'area_manager', headquarters: 'MADURAI', territory: 'MADURAI' },
                      { id: 'rep-satish-id', role: 'rep', headquarters: 'COIMBATORE', territory: 'COIMBATORE' }
                    ]
                  })
                }
              }

              if (managerIn) {
                const res: any[] = []
                if (managerIn.vals.includes('am-udayan-id')) {
                  res.push({ id: 'rep-ashwin-id', role: 'rep' })
                  res.push({ id: 'rep-prakash-g-id', role: 'rep' })
                }
                if (managerIn.vals.includes('am-ramasamy-id')) {
                  res.push({ id: 'rep-prakash-m-id', role: 'rep' })
                }
                return resolve({ data: res })
              }
            }
            return resolve({ data: [] })
          }
        }
        return builder
      }

      return {
        from: (table: string) => createQueryBuilder(table)
      }
    })
  }
})

describe('RBAC Team Scoping and Headquarters Security Suite (F-03, F-04, F-05)', () => {
  const adminActor: Actor = {
    employeeId: 'admin-id',
    tenantId: 'tenant-1',
    role: 'admin',
    division: 'All',
    managerId: null,
    headquarters: null,
    territory: null,
    email: 'admin@prezo.example.com',
    name: 'Admin',
    profile: {} as any
  }

  const dbmActor: Actor = {
    employeeId: 'dbm-mohan-id',
    tenantId: 'tenant-1',
    role: 'division_manager',
    division: 'Alpha',
    managerId: 'ceo-id',
    headquarters: 'CHENNAI-2',
    territory: 'CHENNAI-2',
    email: 'dm1@prezo.example.com',
    name: 'G.MOHAN',
    profile: {} as any
  }

  const am1Actor: Actor = {
    employeeId: 'am-udayan-id',
    tenantId: 'tenant-1',
    role: 'area_manager',
    division: 'Alpha',
    managerId: 'dbm-mohan-id',
    headquarters: 'CHENNAI-1',
    territory: 'CHENNAI-1',
    email: 'am1@prezo.example.com',
    name: 'UDAYAN',
    profile: {} as any
  }

  const rep1Actor: Actor = {
    employeeId: 'rep-ashwin-id',
    tenantId: 'tenant-1',
    role: 'rep',
    division: 'Alpha',
    managerId: 'am-udayan-id',
    headquarters: 'ANNA NAGAR',
    territory: 'ANNA NAGAR',
    email: 'rep1@prezo.example.com',
    name: 'ASHWIN KUMAR',
    profile: {} as any
  }

  it('allows Admin global team access across all reps', async () => {
    expect(await assertTeamAccess(adminActor, 'rep-ashwin-id')).toBe(true)
    expect(await assertTeamAccess(adminActor, 'rep-prakash-m-id')).toBe(true)
    expect(await assertTeamAccess(adminActor, 'unknown-rep')).toBe(true)
  })

  it('allows Area Manager access to direct reports and self, but blocks cross-team reps', async () => {
    // Access to direct report
    expect(await assertTeamAccess(am1Actor, 'rep-ashwin-id')).toBe(true)
    // Access to self
    expect(await assertTeamAccess(am1Actor, 'am-udayan-id')).toBe(true)
    // BLOCKED: Rep under another Area Manager (RAMASAMY)
    expect(await assertTeamAccess(am1Actor, 'rep-prakash-m-id')).toBe(false)
    // BLOCKED: Rep from another division or unknown
    expect(await assertTeamAccess(am1Actor, 'unknown-rep')).toBe(false)
  })

  it('allows Division Manager access to AMs, direct reps, and second-level reps, but blocks outside division', async () => {
    // Direct AM
    expect(await assertTeamAccess(dbmActor, 'am-udayan-id')).toBe(true)
    // Direct rep
    expect(await assertTeamAccess(dbmActor, 'rep-satish-id')).toBe(true)
    // Rep under AM
    expect(await assertTeamAccess(dbmActor, 'rep-ashwin-id')).toBe(true)
    expect(await assertTeamAccess(dbmActor, 'rep-prakash-m-id')).toBe(true)
    // BLOCKED: Unknown rep / outside division
    expect(await assertTeamAccess(dbmActor, 'beta-rep-id')).toBe(false)
  })

  it('limits Medical Reps strictly to self access', async () => {
    expect(await assertTeamAccess(rep1Actor, 'rep-ashwin-id')).toBe(true)
    expect(await assertTeamAccess(rep1Actor, 'rep-prakash-m-id')).toBe(false)
    expect(await assertTeamAccess(rep1Actor, 'am-udayan-id')).toBe(false)
  })

  it('enforces headquarters boundary on sales and stockist operations', async () => {
    // Rep: strictly own HQ and division
    expect(await assertHeadquartersAccess(rep1Actor, 'Alpha', 'ANNA NAGAR')).toBe(true)
    expect(await assertHeadquartersAccess(rep1Actor, 'Alpha', 'MADURAI')).toBe(false)
    expect(await assertHeadquartersAccess(rep1Actor, 'Beta', 'ANNA NAGAR')).toBe(false)

    // AM: own HQ or any HQ in managed team
    expect(await assertHeadquartersAccess(am1Actor, 'Alpha', 'ANNA NAGAR')).toBe(true)
    expect(await assertHeadquartersAccess(am1Actor, 'Alpha', 'CHENNAI-1')).toBe(true)
    expect(await assertHeadquartersAccess(am1Actor, 'Alpha', 'MADURAI')).toBe(false)
    expect(await assertHeadquartersAccess(am1Actor, 'Beta', 'CHENNAI-1')).toBe(false)

    // DBM: entire division
    expect(await assertHeadquartersAccess(dbmActor, 'Alpha', 'ANNA NAGAR')).toBe(true)
    expect(await assertHeadquartersAccess(dbmActor, 'Alpha', 'MADURAI')).toBe(true)
    expect(await assertHeadquartersAccess(dbmActor, 'Beta', 'MADURAI')).toBe(false)
  })
})
