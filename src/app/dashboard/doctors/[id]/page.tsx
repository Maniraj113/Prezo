// src/app/dashboard/doctors/[id]/page.tsx
// Individual doctor profile with Intelligence Brief + Visit History

import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { DoctorProfileClient } from '@/components/doctors/DoctorProfileClient'
import { TalkCardPanel } from '@/components/prezo/TalkCardPanel'

export const dynamic = 'force-dynamic'
import { requireSession } from '@/lib/auth-server'
import { Doctor, Product } from '@/types/database'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { getRepsInScope, getTeamScope } from '@/services/screenData'

export default async function DoctorProfilePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = params.id;

  const { user, profile } = await requireSession()
  const supabase = await createClient()

  const { data: doctor } = await supabase
    .from('doctors')
    .select(`
      id,
      name,
      specialty,
      clinic_name,
      city,
      area,
      phone,
      behavior_notes,
      assigned_rep_id,
      follow_up_date,
      status,
      created_at,
      dob,
      anniversary,
      rep_employee_id,
      division,
      converted_date
    `)
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()

  if (!doctor) notFound()

  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)
  if (!isGlobalExec && doctor.division !== profile.division) {
    notFound()
  }

  const isRep = profile.role === 'rep'

  if (isRep && doctor.assigned_rep_id !== profile.id) {
    notFound()
  }

  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID
  const scope = await getTeamScope(supabase, tenantId, profile.id, profile.role)

  if (['area_manager', 'division_manager'].includes(profile.role)) {
    if (scope && !scope.includes(doctor.assigned_rep_id || '')) {
      notFound()
    }
  }

  // Products catalog for visit logging
  const productsQuery = supabase
    .from('products')
    .select('*')
    .order('is_high_selling', { ascending: false })
    .order('name')

  const [
    { data: products },
    repList,
    { data: committedVisits }
  ] = await Promise.all([
    productsQuery,
    getRepsInScope(supabase, { tenantId, scope, division: isGlobalExec ? undefined : profile.division }),
    supabase.from('visits').select('doctor_id').eq('doctor_id', id).eq('committed', true).limit(1)
  ])

  const committedDoctorIds = committedVisits && committedVisits.length > 0 ? [id] : []

  return (
    <>
      {/* AI talk card: the rep prepares here before the visit. It never breaks this page. */}
      <TalkCardPanel doctorId={id} viewerId={profile.id} viewerRole={profile.role} assignedRepId={(doctor as Doctor).assigned_rep_id ?? null} />
      <DoctorProfileClient
        doctor={doctor as Doctor}
        products={(products as Product[]) || []}
        currentUserId={user.id}
        userRole={profile.role}
        repList={(repList || [])}
        committedDoctorIds={committedDoctorIds}
      />
    </>
  )
}

