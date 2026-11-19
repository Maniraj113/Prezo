// @vitest-environment jsdom
// One Doctor 360 profile, two layouts: the pop-up (lists) and the page (/dashboard/doctors/[id]).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { Doctor } from '@/types/database'

const push = vi.fn()
const back = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, back, refresh: vi.fn() }) }))

const doctorRow = {
  id: 'd1', name: 'DR. ARUN KUMAR', specialty: 'Cardiology', clinic_name: 'MEDWAY HOSPITAL', clinic_address: '12 Usman Road, T Nagar',
  registration_no: 'TN-48192', city: 'CHENNAI', area: 'T NAGAR', phone: '9840123456', assigned_rep_id: 'r1', status: 'active',
  division: 'Beta', classification: 'focus', prescribing_status: 'uncommitted', converted_date: null, headquarters: 'T NAGAR',
  dob: null, anniversary: null, behavior_notes: null, follow_up_date: null,
} as unknown as Doctor

const getDoctorProfileDetailsAction = vi.fn(async (..._a: unknown[]) => ({ success: true as const, doctor: doctorRow, visits: [], salesLogs: [] }))
const deleteDoctorAction = vi.fn(async (_id: string) => ({ success: true as const }))
vi.mock('@/app/dashboard/doctors/actions', () => ({
  updateDoctorAction: vi.fn(async () => ({ success: true })),
  deleteDoctorAction: (id: string) => deleteDoctorAction(id),
  updateDoctorCommitmentStateAction: vi.fn(async () => ({ success: true })),
  getDoctorProfileDetailsAction: (...a: unknown[]) => getDoctorProfileDetailsAction(...a),
}))
vi.mock('@/components/visits/LogVisitModal', () => ({ LogVisitModal: () => null }))
vi.mock('@/components/sales/RecordDoctorSalesModal', () => ({ RecordDoctorSalesModal: () => null }))

import { DoctorProfileClient } from '../DoctorProfileClient'
import { DoctorDetailsModal } from '../DoctorDetailsModal'

beforeEach(() => { push.mockClear(); back.mockClear(); deleteDoctorAction.mockClear() })

describe('Doctor profile (page layout)', () => {
  it('shows the profile as a normal page with the registration number and clinic address', async () => {
    render(<DoctorProfileClient doctor={doctorRow} products={[]} currentUserId="ceo" userRole="ceo" repList={[]} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('TN-48192')).toBeInTheDocument()
    expect(screen.getByText('12 Usman Road, T Nagar')).toBeInTheDocument()
    expect(screen.getByText('Area')).toBeInTheDocument()
    expect(screen.queryByText(/Micro-Area/)).not.toBeInTheDocument()
  })

  it('deactivating a doctor takes the user back to the doctor list', async () => {
    render(<DoctorProfileClient doctor={doctorRow} products={[]} currentUserId="ceo" userRole="ceo" repList={[]} />)
    fireEvent.click(await screen.findByRole('button', { name: /Deactivate Doctor/ }, { timeout: 4000 }))
    const confirm = (await screen.findAllByRole('button')).find(b => /deactivate/i.test(b.textContent || '') && !/Deactivate Doctor$/.test(b.textContent || '') ) 
    expect(confirm).toBeTruthy()
    fireEvent.click(confirm!)
    await waitFor(() => expect(deleteDoctorAction).toHaveBeenCalledWith('d1'), { timeout: 4000 })
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/doctors'), { timeout: 4000 })
  }, 10000)

  it('renders a dropdown for specialty with all 17 standardized options in Doctor 360', async () => {
    render(<DoctorProfileClient doctor={doctorRow} products={[]} currentUserId="ceo" userRole="ceo" repList={[]} />)
    const editBtn = await screen.findByRole('button', { name: /Edit Profile/i })
    fireEvent.click(editBtn)

    const specialtySelect = screen.getByRole('combobox', { name: /Doctor Specialty/i }) as HTMLSelectElement
    expect(specialtySelect).toBeInTheDocument()
    expect(specialtySelect.options).toHaveLength(17)
    // Legacy non-standard specialty 'Cardiology' defaults to 'General Physicians'
    expect(specialtySelect.value).toBe('General Physicians')

    // Changing option updates value
    fireEvent.change(specialtySelect, { target: { value: 'Diabetology' } })
    expect(specialtySelect.value).toBe('Diabetology')
  })
})

describe('Doctor profile (pop-up layout)', () => {
  it('is a dialog that closes with Escape', async () => {
    const onClose = vi.fn()
    render(<DoctorDetailsModal initialDoctor={doctorRow} onClose={onClose} currentUserId="ceo" userRole="ceo" products={[]} repList={[]} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByText('TN-48192')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
