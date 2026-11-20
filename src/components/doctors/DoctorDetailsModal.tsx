'use client'
// src/components/doctors/DoctorDetailsModal.tsx
// The one Doctor 360 profile. layout 'modal' is the pop-up opened from lists; layout 'page' is the same
// profile as a normal page (/dashboard/doctors/[id]). One set of tabs, edit form, dialogs and actions.

import { useState, useEffect } from 'react'
import type React from 'react'
import { useRouter } from 'next/navigation'
import { Doctor, UserRole, Product } from '@/types/database'
import {
  updateDoctorAction,
  deleteDoctorAction,
  updateDoctorCommitmentStateAction,
  getDoctorProfileDetailsAction
} from '@/app/dashboard/doctors/actions'
import { getDoctorCommitmentInfo, DoctorCommitmentTier } from '@/lib/doctorCommitment'
import { LogVisitModal } from '@/components/visits/LogVisitModal'
import { RecordDoctorSalesModal } from '@/components/sales/RecordDoctorSalesModal'
import { Edit, Trash2 } from 'lucide-react'
import { TalkCardClient } from '@/components/prezo/TalkCardClient'

// Sub-components
import { DoctorDetailsHeader } from './details/DoctorDetailsHeader'
import { DoctorOverviewTab } from './details/DoctorOverviewTab'
import { DoctorEditForm, DoctorEditFormState } from './details/DoctorEditForm'
import { DoctorActivityTab } from './details/DoctorActivityTab'
import { DoctorSalesTab } from './details/DoctorSalesTab'
import { DoctorActionFooter } from './details/DoctorActionFooter'
import { DoctorDeactivateDialog } from './details/DoctorDeactivateDialog'
import { DoctorUncommitDialog } from './details/DoctorUncommitDialog'
import { useModalBehavior } from '@/components/ui/Modal'
import { normalizeSpecialty } from '@/lib/specialties'
import { useOnChange } from '@/lib/hooks'
import { getErrorMessage } from '@/lib/utils'
import type { DoctorSaleDetail, DoctorVisitDetail, RepOption } from '@/types/database'

interface DoctorDetailsModalProps {
  initialDoctor: Doctor
  onClose: () => void
  currentUserId: string
  userRole: UserRole
  products: Product[]
  onUpdate?: (updatedDoc?: Doctor) => void
  repList?: RepOption[]
  committedDoctorIds?: string[]
  /** 'modal' (default): pop-up over the current screen. 'page': the same profile as a full page, no backdrop. */
  layout?: 'modal' | 'page'
  /** Page layout: called after the doctor is deactivated (go back to the list). Default: onClose. */
  onDeactivated?: () => void
  initialSalesSummary?: { currentMonthSales?: number; pastSales?: number; totalSales?: number; lastSaleDate?: string | null }
  /** Open on a given tab, e.g. 'prep' from the Prep button. Default: overview. */
  initialTab?: 'overview' | 'prep' | 'activity' | 'sales'
}

export function DoctorDetailsModal({
  initialDoctor,
  onClose,
  currentUserId,
  userRole,
  products,
  onUpdate,
  repList = [],
  committedDoctorIds = [],
  layout = 'modal',
  onDeactivated,
  initialSalesSummary,
  initialTab
}: DoctorDetailsModalProps) {
  const isPage = layout === 'page'
  // Escape to close, background scroll lock, focus restore (pop-up only)
  useModalBehavior(onClose, !isPage)
  const router = useRouter()
  const [doctor, setDoctor] = useState<Doctor>(initialDoctor)
  const [visits, setVisits] = useState<DoctorVisitDetail[]>([])
  const [salesLogs, setSalesLogs] = useState<DoctorSaleDetail[]>([])
  const [loading, setLoading] = useState(true)

  const [activeTab, setActiveTab] = useState<'overview' | 'prep' | 'activity' | 'sales'>(initialTab ?? 'overview')
  const [activityPage, setActivityPage] = useState(1)
  const [salesPage, setSalesPage] = useState(1)
  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeDoctorForLog, setActiveDoctorForLog] = useState<Doctor | null>(null)
  const [isRecordSalesOpen, setIsRecordSalesOpen] = useState(false)

  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false)
  const [showCommitmentDropdown, setShowCommitmentDropdown] = useState(false)
  const [showUncommitConfirm, setShowUncommitConfirm] = useState(false)
  const [isChangingCommitment, setIsChangingCommitment] = useState(false)

  const [repDropdownOpen, setRepDropdownOpen] = useState(false)
  const [repSearchQuery, setRepSearchQuery] = useState('')
  const [isReassigning, setIsReassigning] = useState(false)
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; title: string; message: string } | null>(null)

  const [editForm, setEditForm] = useState<DoctorEditFormState>({
    name: doctor.name || '',
    assigned_rep_id: doctor.assigned_rep_id || '',
    dob: doctor.dob || '',
    anniversary: doctor.anniversary || '',
    phone: doctor.phone || '',
    specialty: normalizeSpecialty(doctor.specialty),
    behavior_notes: doctor.behavior_notes || '',
    clinic_name: doctor.clinic_name || '',
    clinic_address: doctor.clinic_address || '',
    registration_no: doctor.registration_no || '',
    city: doctor.city || '',
    area: doctor.area || '',
    converted_date: doctor.converted_date || '',
    classification: (doctor.classification as 'focus' | 'core' | 'non_prescriber') || 'core'
  })

  // Sync state if initialDoctor changes
  useOnChange([initialDoctor], () => {
    setDoctor(initialDoctor)
    setActivityPage(1)
    setSalesPage(1)
    setEditForm({
      name: initialDoctor.name || '',
      assigned_rep_id: initialDoctor.assigned_rep_id || '',
      dob: initialDoctor.dob || '',
      anniversary: initialDoctor.anniversary || '',
      phone: initialDoctor.phone || '',
      specialty: normalizeSpecialty(initialDoctor.specialty),
      behavior_notes: initialDoctor.behavior_notes || '',
      clinic_name: initialDoctor.clinic_name || '',
      clinic_address: initialDoctor.clinic_address || '',
      registration_no: initialDoctor.registration_no || '',
      city: initialDoctor.city || '',
      area: initialDoctor.area || '',
      converted_date: initialDoctor.converted_date || '',
      classification: (initialDoctor.classification as 'focus' | 'core' | 'non_prescriber') || 'core'
    })
  })

  const loadDoctorData = async () => {
    try {
      setLoading(true)
      const res = await getDoctorProfileDetailsAction(initialDoctor.id, userRole, currentUserId)
      if (res.success && res.doctor) {
        const d = res.doctor as Doctor
        setDoctor(d)
        setEditForm({
          name: d.name || '',
          assigned_rep_id: d.assigned_rep_id || '',
          dob: d.dob || '',
          anniversary: d.anniversary || '',
          phone: d.phone || '',
          specialty: normalizeSpecialty(d.specialty),
          behavior_notes: d.behavior_notes || '',
          clinic_name: d.clinic_name || '',
          clinic_address: d.clinic_address || '',
          registration_no: d.registration_no || '',
          city: d.city || '',
          area: d.area || '',
          converted_date: d.converted_date || '',
          classification: (d.classification as 'focus' | 'core' | 'non_prescriber') || 'core'
        })
        if (res.visits) setVisits(res.visits)
        if (res.salesLogs) setSalesLogs(res.salesLogs)
      }
    } catch (err) {
      if (getErrorMessage(err)?.includes('Failed to find Server Action') || getErrorMessage(err)?.includes('older or newer deployment')) {
        window.location.reload()
        return
      }
      console.error('Failed to load doctor profile details:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on open; loading state is part of the fetch
    loadDoctorData()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch only when the doctor or viewer changes; loadDoctorData is also called after edits
  }, [initialDoctor.id, currentUserId, userRole])

  const handleUpdate = async () => {
    setSaving(true)
    const isNowNonPrescriber = editForm.classification === 'non_prescriber'
    const payload = {
      ...editForm,
      ...(isNowNonPrescriber ? { converted_date: null } : {})
    }
    const res = await updateDoctorAction(doctor.id, payload)
    setSaving(false)
    if (res.success) {
      setIsEditing(false)
      const updated: Doctor = {
        ...doctor,
        ...payload,
        converted_date: isNowNonPrescriber ? null : (payload.converted_date || doctor.converted_date || null),
        prescribing_status: isNowNonPrescriber ? 'uncommitted' : doctor.prescribing_status
      }
      setDoctor(updated)
      if (onUpdate) onUpdate(updated)
      setNotification({
        type: 'success',
        title: 'Profile Updated',
        message: 'Doctor profile changes saved.'
      })
      setTimeout(() => setNotification(null), 3000)
      loadDoctorData()
      router.refresh()
    } else {
      setNotification({
        type: 'error',
        title: 'Update Failed',
        message: res.error || 'Failed to save changes.'
      })
      setTimeout(() => setNotification(null), 4000)
    }
  }

  const executeDeactivation = async () => {
    setSaving(true)
    const res = await deleteDoctorAction(doctor.id)
    setSaving(false)
    setShowDeactivateConfirm(false)
    if (res.success) {
      if (onUpdate) onUpdate({ ...doctor, status: 'inactive' })
      router.refresh()
      if (onDeactivated) onDeactivated()
      else onClose()
    } else {
      setNotification({
        type: 'error',
        title: 'Deactivation Failed',
        message: res.error || 'Failed to deactivate doctor.'
      })
      setTimeout(() => setNotification(null), 4000)
    }
  }

  // Calculate dynamic sales summary
  const now = new Date()
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  let currentMonthSales = initialSalesSummary?.currentMonthSales || 0
  let pastSales = initialSalesSummary?.pastSales || 0
  let totalSales = initialSalesSummary?.totalSales || 0

  if (salesLogs.length > 0) {
    currentMonthSales = 0
    pastSales = 0
    totalSales = 0
    salesLogs.forEach(s => {
      const val = Number(s.total_value) || 0
      totalSales += val
      if (s.log_date && s.log_date.startsWith(currentMonthPrefix)) {
        currentMonthSales += val
      } else {
        pastSales += val
      }
    })
  }

  const commitmentInfo = getDoctorCommitmentInfo(doctor, {
    currentMonthSales,
    pastSales,
    totalSales,
    lastSaleDate: salesLogs[0]?.log_date || initialSalesSummary?.lastSaleDate || null
  })

  const handleManualCommitmentChange = async (tier: DoctorCommitmentTier) => {
    if (tier === 'uncommitted') {
      setShowUncommitConfirm(true)
      setShowCommitmentDropdown(false)
      return
    }

    try {
      setIsChangingCommitment(true)
      setShowCommitmentDropdown(false)
      const res = await updateDoctorCommitmentStateAction(doctor.id, tier)
      if (res.success) {
        const updatedDoc: Doctor = {
          ...doctor,
          converted_date: res.updatedConvertedDate ?? null,
          prescribing_status: tier
        }
        setDoctor(updatedDoc)
        setNotification({
          type: 'success',
          title: 'Commitment Updated',
          message: `Status updated to: ${tier === 'committed' ? 'Committed' : 'Partial'}`
        })
        if (onUpdate) onUpdate(updatedDoc)
        router.refresh()
      } else {
        setNotification({
          type: 'error',
          title: 'Update Failed',
          message: res.error || 'Failed to update commitment.'
        })
      }
    } catch (err) {
      if (getErrorMessage(err)?.includes('Failed to find Server Action') || getErrorMessage(err)?.includes('older or newer deployment')) {
        window.location.reload()
        return
      }
      setNotification({
        type: 'error',
        title: 'Error',
        message: getErrorMessage(err) || 'Error updating commitment.'
      })
    } finally {
      setIsChangingCommitment(false)
      setTimeout(() => setNotification(null), 3000)
    }
  }

  const executeUncommit = async () => {
    try {
      setIsChangingCommitment(true)
      const res = await updateDoctorCommitmentStateAction(doctor.id, 'uncommitted')
      setShowUncommitConfirm(false)
      if (res.success) {
        const updatedDoc: Doctor = {
          ...doctor,
          converted_date: res.updatedConvertedDate ?? null,
          prescribing_status: 'uncommitted'
        }
        setDoctor(updatedDoc)
        setNotification({
          type: 'success',
          title: 'Doctor Uncommitted',
          message: 'Status updated to Uncommitted.'
        })
        if (onUpdate) onUpdate(updatedDoc)
        router.refresh()
      } else {
        setNotification({
          type: 'error',
          title: 'Update Failed',
          message: res.error || 'Failed to uncommit doctor.'
        })
      }
    } catch (err) {
      setNotification({
        type: 'error',
        title: 'Error',
        message: getErrorMessage(err) || 'Error updating commitment.'
      })
    } finally {
      setIsChangingCommitment(false)
      setTimeout(() => setNotification(null), 3000)
    }
  }

  const handleQuickReassign = async (newRepId: string) => {
    try {
      setIsReassigning(true)
      const res = await updateDoctorAction(doctor.id, { assigned_rep_id: newRepId || null })
      setIsReassigning(false)
      if (res.success) {
        const updatedDoc: Doctor = { ...doctor, assigned_rep_id: newRepId || null }
        setDoctor(updatedDoc)
        setEditForm(prev => ({ ...prev, assigned_rep_id: newRepId || '' }))
        setNotification({
          type: 'success',
          title: 'Rep Updated',
          message: 'Representative reassigned successfully.'
        })
        if (onUpdate) onUpdate(updatedDoc)
        router.refresh()
      } else {
        setNotification({
          type: 'error',
          title: 'Reassign Failed',
          message: res.error || 'Failed to reassign representative.'
        })
      }
    } catch (err) {
      setIsReassigning(false)
      setNotification({
        type: 'error',
        title: 'Error',
        message: getErrorMessage(err) || 'Error reassigning representative.'
      })
    } finally {
      setTimeout(() => setNotification(null), 3000)
    }
  }

  // Green frame for any committed doctor: committed, partially committed, a commitment date, or a committed visit
  const isCommitted = commitmentInfo.isCommitted || commitmentInfo.isPartiallyCommitted || !!doctor.converted_date || committedDoctorIds.includes(doctor.id)
  const assignedRep = repList.find(r => r.id === (isEditing ? editForm.assigned_rep_id : doctor.assigned_rep_id)) || (doctor as Doctor & { employees?: RepOption | null }).employees
  const rawHq = doctor.headquarters || doctor.city || assignedRep?.headquarters || assignedRep?.territory || ''
  const doctorHeadquarters = rawHq && rawHq.toLowerCase() !== 'unassigned' ? rawHq : ''

  return (
    <div
      {...(isPage ? { className: 'animate-fade-in', style: { maxWidth: '850px', margin: '0 auto', padding: '1rem 0' } } : {
        role: 'dialog',
        'aria-modal': true,
        className: 'modal-backdrop-wrap',
        style: {
          position: 'fixed', inset: 0, zIndex: 10000,
          background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '0.5rem',
        } as React.CSSProperties,
        onClick: onClose,
      })}
    >
      <div
        className="modal-container-inner"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: '850px',
          background: '#fff',
          borderRadius: isPage ? '2rem' : '1.5rem',
          border: isCommitted ? '2px solid #16A34A' : '1px solid #E2E8F0',
          borderTop: isCommitted ? '5px solid #16A34A' : '5px solid #3B6FFF',
          display: 'flex', flexDirection: 'column',
          ...(isPage ? {} : { maxHeight: '92vh', height: '100%', animation: 'modalFadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }),
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Notification Toast */}
        {notification && (
          <div style={{
            position: 'absolute', top: '1rem', right: '1.5rem', zIndex: 11000,
            background: notification.type === 'success' ? '#10B981' : '#EF4444',
            color: '#fff', padding: '0.75rem 1.25rem', borderRadius: '0.75rem',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', display: 'flex',
            flexDirection: 'column', gap: '0.25rem', animation: 'fadeIn 0.2s ease-out'
          }}>
            <div style={{ fontWeight: 800, fontSize: '0.875rem' }}>{notification.title}</div>
            <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>{notification.message}</div>
          </div>
        )}

        {/* 1. Header Component */}
        <DoctorDetailsHeader
          doctor={doctor}
          commitmentInfo={commitmentInfo}
          doctorHeadquarters={doctorHeadquarters}
          assignedRep={assignedRep}
          userRole={userRole}
          activeTab={activeTab}
          onTabChange={(tab) => { setActiveTab(tab); setIsEditing(false); }}
          onClose={onClose}
          showCommitmentDropdown={showCommitmentDropdown}
          setShowCommitmentDropdown={setShowCommitmentDropdown}
          isChangingCommitment={isChangingCommitment}
          onCommitmentChange={handleManualCommitmentChange}
          visitCount={visits.length}
          salesCount={salesLogs.length}
        />

        {/* Scrollable Content Body */}
        <div style={{ padding: '1.5rem', ...(isPage ? {} : { overflowY: 'auto', flex: 1 }), background: '#F8FAFC' }}>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4rem 2rem', gap: '1rem' }}>
              <div className="shimmer-spinner" style={{ width: '32px', height: '32px', borderRadius: '50%', border: '3px solid #F1F5F9', borderTopColor: '#3B6FFF', animation: 'spin 0.8s linear infinite' }} />
              <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#64748B' }}>Syncing intelligence profile...</span>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW & PROFILE */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem' }}>
                    {['ceo', 'admin'].includes(userRole) && !isEditing && (
                      <button
                        type="button"
                        onClick={() => setShowDeactivateConfirm(true)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.375rem',
                          background: '#FFF5F5',
                          border: '1px solid rgba(239,68,68,0.25)',
                          color: '#DC2626',
                          padding: '0.45rem 0.75rem', borderRadius: '0.5rem',
                          fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                        title="Deactivate doctor and remove from active roster"
                      >
                        <Trash2 size={12} />
                        <span>Deactivate Doctor</span>
                      </button>
                    )}
                    <button
                      onClick={() => setIsEditing(!isEditing)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.375rem',
                        background: isEditing ? '#FEE2E2' : '#EFF6FF',
                        border: isEditing ? '1px solid rgba(239,68,68,0.2)' : '1px solid rgba(59,111,255,0.15)',
                        color: isEditing ? '#EF4444' : '#3B6FFF',
                        padding: '0.45rem 0.75rem', borderRadius: '0.5rem',
                        fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      <Edit size={12} />
                      <span>{isEditing ? 'Cancel Editing' : 'Edit Profile'}</span>
                    </button>
                  </div>

                  {isEditing ? (
                    /* 2. Edit Form Component */
                    <DoctorEditForm
                      editForm={editForm}
                      setEditForm={setEditForm}
                      userRole={userRole}
                      repList={repList}
                      repDropdownOpen={repDropdownOpen}
                      setRepDropdownOpen={setRepDropdownOpen}
                      repSearchQuery={repSearchQuery}
                      setRepSearchQuery={setRepSearchQuery}
                      onDeactivateClick={() => setShowDeactivateConfirm(true)}
                    />
                  ) : (
                    /* 3. Overview Tab Component */
                    <DoctorOverviewTab
                      doctor={doctor}
                      doctorHeadquarters={doctorHeadquarters}
                      assignedRep={assignedRep}
                      userRole={userRole}
                      commitmentInfo={commitmentInfo}
                      repList={repList}
                      isReassigning={isReassigning}
                      onQuickReassign={handleQuickReassign}
                    />
                  )}
                </div>
              )}

              {/* PREP (AI): the talk card for this doctor, for the rep's own reference */}
              {activeTab === 'prep' && (
                <TalkCardClient repId={userRole === 'rep' ? currentUserId : (doctor.assigned_rep_id ?? null)} doctorId={doctor.id} />
              )}

              {/* TAB 2: ACTIVITY TIMELINE */}
              {activeTab === 'activity' && (
                <DoctorActivityTab
                  visits={visits}
                  products={products}
                  activityPage={activityPage}
                  setActivityPage={setActivityPage}
                  userRole={userRole}
                />
              )}

              {/* TAB 3: SALES & ORDERS */}
              {activeTab === 'sales' && (
                <DoctorSalesTab
                  salesLogs={salesLogs}
                  salesPage={salesPage}
                  setSalesPage={setSalesPage}
                  onRecordSalesClick={() => setIsRecordSalesOpen(true)}
                  onSaleUpdated={(u) => {
                    setSalesLogs(prev => prev.map(s => (s.id === u.id ? ({ ...s, ...u } as DoctorSaleDetail) : s)))
                    router.refresh()
                  }}
                />
              )}
            </>
          )}
        </div>

        {/* 4. Action Footer Component */}
        <DoctorActionFooter
          doctor={doctor}
          isEditing={isEditing}
          saving={saving}
          onCancelEdit={() => setIsEditing(false)}
          onSaveEdit={handleUpdate}
          onLogVisitClick={() => setActiveDoctorForLog(doctor)}
          onRecordSalesClick={() => setIsRecordSalesOpen(true)}
        />
      </div>

            {/* Record Doctor Sales Modal */}
      {isRecordSalesOpen && (
        <div onClick={e => e.stopPropagation()}>
          <RecordDoctorSalesModal
            doctor={doctor}
            products={products}
            repId={currentUserId}
            userRole={userRole}
            initialPharmacyName={salesLogs[0]?.pharmacy_name || ''}
            initialPharmacyArea={salesLogs[0]?.pharmacy_area || doctor.area || ''}
            initialPharmacyContact={salesLogs[0]?.pharmacy_contact || ''}
            onClose={() => setIsRecordSalesOpen(false)}
            onSuccess={() => {
              setIsRecordSalesOpen(false)
              loadDoctorData()
              router.refresh()
            }}
          />
        </div>
      )}

      {/* Log Visit Modal */}
      {activeDoctorForLog && (
        <div onClick={e => e.stopPropagation()}>
          <LogVisitModal
            doctor={activeDoctorForLog}
            products={products}
            repId={currentUserId}
            userRole={userRole}
            onClose={() => setActiveDoctorForLog(null)}
            onSuccess={() => {
              setActiveDoctorForLog(null)
              loadDoctorData()
              router.refresh()
            }}
          />
        </div>
      )}

      {/* 5. Deactivation Dialog */}
      <DoctorDeactivateDialog
        doctorName={doctor.name}
        isOpen={showDeactivateConfirm}
        saving={saving}
        onClose={() => setShowDeactivateConfirm(false)}
        onConfirm={executeDeactivation}
      />

      {/* 6. Uncommit Confirmation Dialog */}
      <DoctorUncommitDialog
        doctorName={doctor.name}
        isOpen={showUncommitConfirm}
        isChangingCommitment={isChangingCommitment}
        onClose={() => setShowUncommitConfirm(false)}
        onConfirm={executeUncommit}
      />
    </div>
  )
}
