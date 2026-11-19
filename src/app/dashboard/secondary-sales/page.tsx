// src/app/dashboard/secondary-sales/page.tsx
import { requireSession } from '@/lib/auth-server'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { createClient } from '@/lib/supabase/server'
import { getSecondarySalesDashboard, mapTerritoryToHeadquarters } from '@/services/secondarySalesService'
import { getActiveProducts } from '@/services/productService'
import { SecondarySalesClient } from '@/components/secondary-sales/SecondarySalesClient'
import { Doctor } from '@/types/database'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ month?: string }>
}

export default async function SecondarySalesPage({ searchParams }: Props) {
  const { profile } = await requireSession()
  const supabase = await createClient()
  const resolvedParams = await searchParams
  const selectedMonth = resolvedParams.month
  const tenantId = profile.tenant_id

  // Scope active doctors & headquarters based on user role
  let doctorsQuery = supabase
    .from('doctors')
    .select('id, name, specialty, clinic_name, city, headquarters, division, assigned_rep_id, converted_date')
    .eq('status', 'active')
    .order('name', { ascending: true })

  if (tenantId) {
    doctorsQuery = doctorsQuery.eq('tenant_id', tenantId)
  }

  let targetHeadquarters: string[] | undefined = undefined
  const userHq = profile.headquarters || profile.territory

  if (profile.role === 'rep') {
    doctorsQuery = doctorsQuery.eq('assigned_rep_id', profile.id)
    if (userHq) {
      targetHeadquarters = [mapTerritoryToHeadquarters(userHq)]
    }
  } else if (profile.role === 'area_manager') {
    // Area Manager strictly sees ONLY the sales and doctors of their reporting team
    let teamQuery = supabase
      .from('employees')
      .select('id, headquarters')
      .or(`manager_id.eq.${profile.id},id.eq.${profile.id}`)

    if (tenantId) {
      teamQuery = teamQuery.eq('tenant_id', tenantId)
    }

    const { data: teamMembers } = await teamQuery

    const teamIds = (teamMembers || []).map(m => m.id)
    doctorsQuery = doctorsQuery.in('assigned_rep_id', teamIds)

    const hqs = new Set<string>()
    if (userHq) hqs.add(mapTerritoryToHeadquarters(userHq))
    ;(teamMembers || []).forEach(m => {
      const hq = (m as any).headquarters || (m as any).territory
      if (hq) hqs.add(mapTerritoryToHeadquarters(hq))
    })
    targetHeadquarters = Array.from(hqs)
  } else if (profile.role === 'division_manager' && profile.division) {
    doctorsQuery = doctorsQuery.eq('division', profile.division)
  }

  // Division Manager, Area Manager, and Rep only see their own division
  const isExecOnly = profile.role === 'ceo' || profile.role === 'admin'
  const scopedDivision = !isExecOnly && profile.division && profile.division.toLowerCase() !== 'meuamor'
    ? profile.division
    : undefined

  // Pharmacy suggestions for the rep's entry form: scoped to the rep's own logs and
  // fully paginated (previously an arbitrary 1,000 tenant-wide rows).
  const salesLogsQuery = () => {
    let q = supabase
      .from('sales_logs')
      .select('id, doctor_id, pharmacy_name')
      .not('pharmacy_name', 'is', null)
      .eq('rep_id', profile.id)
    if (tenantId) q = q.eq('tenant_id', tenantId)
    return q
  }

  const isRep = profile.role === 'rep'

  // PERF RULE: Zero sequential awaits. All DB calls fire in one Promise.all.
  // Doctors & sales logs are exclusively required for Rep daily entry form; skip for executive roles
  const [dashboardData, allProducts, doctorsResult, salesLogsResult] = await Promise.all([
    getSecondarySalesDashboard(selectedMonth, supabase, scopedDivision, profile.role, targetHeadquarters, tenantId),
    getActiveProducts(scopedDivision, tenantId),
    isRep ? fetchAllWithPagination<Doctor>(doctorsQuery) : Promise.resolve([] as Doctor[]),
    isRep ? fetchAllWithPagination<{ doctor_id: string | null; pharmacy_name: string | null }>(salesLogsQuery) : Promise.resolve([])
  ])

  const doctorsData = doctorsResult
  const salesLogsData = salesLogsResult

  // Map doctor_id -> array of unique pharmacy names
  const doctorPharmacyMap: Record<string, string[]> = {}
  ;(salesLogsData || []).forEach(log => {
    if (!log.doctor_id || !log.pharmacy_name) return
    const ph = log.pharmacy_name.trim()
    if (!ph) return
    if (!doctorPharmacyMap[log.doctor_id]) {
      doctorPharmacyMap[log.doctor_id] = []
    }
    if (!doctorPharmacyMap[log.doctor_id].includes(ph)) {
      doctorPharmacyMap[log.doctor_id].push(ph)
    }
  })

  return (
    <SecondarySalesClient
      data={dashboardData}
      userRole={profile.role}
      userDivision={profile.division}
      userHeadquarters={profile.headquarters || profile.territory || undefined}
      allProducts={allProducts || []}
      allStockists={dashboardData.allStockists || []}
      doctors={(doctorsData || []) as Doctor[]}
      doctorPharmacyMap={doctorPharmacyMap}
    />
  )
}

