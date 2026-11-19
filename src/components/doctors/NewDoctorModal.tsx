'use client'
// src/components/doctors/NewDoctorModal.tsx
// Minimal Doctor Onboarding Modal (Doctor Name, Division, Assigned Sales Representative)

import { getDefaultDivision } from '@/lib/config/tenant'
import React, { useState } from 'react'
import { X, CheckCircle, AlertCircle, Save, Loader2 } from 'lucide-react'
import { onboardDoctorAction } from '@/app/dashboard/doctors/actions'
import { getTenantDivisions } from '@/lib/config/tenant'
import { useModalBehavior } from '@/components/ui/Modal'
import { employeeLabel, getErrorMessage } from '@/lib/utils'
import { formatDoctorName, formatDoctorNameLive, doctorNameBody, DOCTOR_NAME_START } from '@/lib/doctorName'
import type { RepOption } from '@/types/database'
import { STANDARDIZED_SPECIALTIES, normalizeSpecialty } from '@/lib/specialties'

interface NewDoctorModalProps {
  isOpen: boolean
  onClose: () => void
  repId: string
  userRole?: string
  repList?: RepOption[]
  division?: string
  onSuccess: () => void
}

export function NewDoctorModal({
  isOpen,
  onClose,
  repId,
  userRole,
  repList = [],
  division,
  onSuccess
}: NewDoctorModalProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const tenantDivisions = getTenantDivisions()
  const initialDivision = division || getDefaultDivision() || tenantDivisions[0] || ''
  // Only the reps of the chosen division are offered
  const repsOfDivision = (div: string) => repList.filter(r => (r.division || '').toLowerCase() === div.toLowerCase())
  const firstRepOf = (div: string) => (repList.length > 0 ? repsOfDivision(div)[0]?.id ?? '' : repId)
  const defaultRepId = firstRepOf(initialDivision)
  const canSetClassification = userRole === 'admin' || userRole === 'ceo'
  // A division manager can only onboard into their own division (the server enforces it too)
  const divisionOptions = userRole === 'division_manager' && division ? [division] : tenantDivisions

  const [form, setForm] = useState({
    name: DOCTOR_NAME_START,
    specialty: 'General Physicians',
    division: initialDivision,
    assigned_rep_id: userRole === 'rep' ? repId : defaultRepId,
    classification: 'core' as 'focus' | 'core' | 'non_prescriber',
    registration_no: '',
    clinic_address: ''
  })

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen))
  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (doctorNameBody(form.name).length < 2) {
      setError('Doctor name must be at least 2 characters.')
      return
    }
    if (!form.division.trim()) {
      setError('Division is required.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const res = await onboardDoctorAction({
        name: formatDoctorName(form.name),
        division: form.division.trim(),
        assigned_rep_id: form.assigned_rep_id || (userRole === 'rep' ? repId : null),
        classification: canSetClassification ? form.classification : 'core',
        specialty: normalizeSpecialty(form.specialty),
        clinic_name: null,
        clinic_address: form.clinic_address.trim() || null,
        registration_no: form.registration_no.trim() || null,
        area: null,
        city: null,
        phone: null,
        dob: null,
        anniversary: null,
        behavior_notes: null,
        interests: [],
        converted_date: null
      })

      if (!res.success) {
        setError(res.error || 'Failed to onboard doctor.')
        return
      }

      setSuccess(true)
      setTimeout(() => {
        onSuccess()
      }, 700)
    } catch (err) {
      console.error('Error onboarding doctor:', err)
      setError(getErrorMessage(err) || 'An unexpected error occurred during onboarding.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      background: 'rgba(15, 23, 42, 0.5)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem'
    }} onClick={onClose}>
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '480px',
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          maxHeight: 'calc(100dvh - 2rem)',
          display: 'flex',
          flexDirection: 'column',
          animation: 'fadeInUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #E2E8F0',
          background: '#F8FAFC'
        }}>
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Onboard New Doctor
            </h2>
            <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '0.15rem 0 0' }}>
              Add a new doctor to the active field directory
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#64748B',
              padding: '0.35rem',
              borderRadius: '0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        {success ? (
          <div style={{
            padding: '2.5rem 1.5rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '0.75rem'
          }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: '#DCFCE7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <CheckCircle size={32} color="#16A34A" />
            </div>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Doctor Successfully Onboarded!
            </h3>
            <p style={{ fontSize: '0.8125rem', color: '#64748B', margin: 0 }}>
              {form.name} is now available in your active doctors directory.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto', minHeight: 0, flex: 1 }}>
            {error && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.65rem',
                background: '#FEF2F2',
                border: '1px solid #FCA5A5',
                color: '#991B1B',
                fontSize: '0.75rem',
                fontWeight: 600
              }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Field 1: Doctor Name */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.6875rem',
                fontWeight: 800,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: '0.35rem'
              }}>
                Doctor Name <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                autoFocus
                required
                value={form.name}
                onFocus={e => { const end = e.target.value.length; e.target.setSelectionRange(end, end) }}
                onChange={e => setForm(prev => ({ ...prev, name: formatDoctorNameLive(e.target.value) }))}
                placeholder="Dr. Type the name"
                style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: '0.65rem',
                  border: '1px solid #CBD5E1',
                  padding: '0 0.85rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Field: Specialty */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.6875rem',
                fontWeight: 800,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: '0.35rem'
              }}>
                Specialty
              </label>
              <select
                aria-label="Doctor Specialty"
                value={form.specialty}
                onChange={e => setForm(prev => ({ ...prev, specialty: e.target.value }))}
                style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: '0.65rem',
                  border: '1px solid #CBD5E1',
                  padding: '0 0.85rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  outline: 'none',
                  background: '#FFFFFF',
                  boxSizing: 'border-box',
                  cursor: 'pointer'
                }}
              >
                {STANDARDIZED_SPECIALTIES.map(spec => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            {/* Optional: medical council registration number and clinic address */}
            <div>
              <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                Registration No.
              </label>
              <input
                type="text"
                value={form.registration_no}
                onChange={e => setForm(prev => ({ ...prev, registration_no: e.target.value }))}
                placeholder="Medical council number (optional)"
                style={{ width: '100%', height: '42px', borderRadius: '0.65rem', border: '1px solid #CBD5E1', padding: '0 0.85rem', fontSize: '0.875rem', fontWeight: 600, color: '#0F172A', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                Clinic Address
              </label>
              <input
                type="text"
                value={form.clinic_address}
                onChange={e => setForm(prev => ({ ...prev, clinic_address: e.target.value }))}
                placeholder="Street, area, PIN (optional)"
                style={{ width: '100%', height: '42px', borderRadius: '0.65rem', border: '1px solid #CBD5E1', padding: '0 0.85rem', fontSize: '0.875rem', fontWeight: 600, color: '#0F172A', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Field 2: Division */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.6875rem',
                fontWeight: 800,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: '0.35rem'
              }}>
                Division <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <select
                value={form.division}
                onChange={e => setForm(prev => ({ ...prev, division: e.target.value, assigned_rep_id: userRole === 'rep' ? prev.assigned_rep_id : firstRepOf(e.target.value) }))}
                style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: '0.65rem',
                  border: '1px solid #CBD5E1',
                  padding: '0 0.85rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  outline: 'none',
                  background: '#FFFFFF',
                  boxSizing: 'border-box'
                }}
              >
                {divisionOptions.map(div => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
            </div>

            {/* Field 3: Assigned Sales Representative */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.6875rem',
                fontWeight: 800,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: '0.35rem'
              }}>
                Assigned Sales Representative
              </label>
              {userRole === 'rep' ? (
                <div style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: '0.65rem',
                  border: '1px solid #E2E8F0',
                  background: '#F1F5F9',
                  padding: '0 0.85rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  boxSizing: 'border-box'
                }}>
                  Self (Assigned to your field route)
                </div>
              ) : (
                <select
                  value={form.assigned_rep_id}
                  onChange={e => setForm(prev => ({ ...prev, assigned_rep_id: e.target.value }))}
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '0.65rem',
                    border: '1px solid #CBD5E1',
                    padding: '0 0.85rem',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#0F172A',
                    outline: 'none',
                    background: '#FFFFFF',
                    boxSizing: 'border-box'
                  }}
                >
                  {repList.length > 0 ? (
                    repsOfDivision(form.division).length === 0 ? (
                      <option value="">No representative in this division</option>
                    ) : repsOfDivision(form.division).map(rep => (
                      <option key={rep.id} value={rep.id}>
                        {employeeLabel(rep)}
                      </option>
                    ))
                  ) : (
                    <option value={repId}>Current Representative</option>
                  )}
                </select>
              )}
            </div>

            {/* Field 4: Doctor Classification (CEO and Admin only) */}
            {canSetClassification && (
              <div>
                <label style={{
                  display: 'block',
                  fontSize: '0.6875rem',
                  fontWeight: 800,
                  color: '#475569',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: '0.35rem'
                }}>
                  Doctor Classification
                </label>
                <select
                  value={form.classification}
                  onChange={e => setForm(prev => ({ ...prev, classification: e.target.value as 'focus' | 'core' | 'non_prescriber' }))}
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '0.65rem',
                    border: '1px solid #CBD5E1',
                    padding: '0 0.85rem',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#0F172A',
                    outline: 'none',
                    background: '#FFFFFF',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="focus">Focus Doctor</option>
                  <option value="core">Core Doctor</option>
                  <option value="non_prescriber">Non Prescriber</option>
                </select>
              </div>
            )}

            {/* Action Buttons */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.625rem',
              marginTop: '0.75rem',
              paddingTop: '1rem',
              paddingBottom: '0.25rem',
              borderTop: '1px solid #E2E8F0',
              position: 'sticky',
              bottom: 0,
              background: '#FFFFFF'
            }}>
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: '0.65rem',
                  border: '1px solid #CBD5E1',
                  background: '#FFFFFF',
                  color: '#475569',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: '0.55rem 1.25rem',
                  borderRadius: '0.65rem',
                  border: 'none',
                  background: '#0F172A',
                  color: '#FFFFFF',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  opacity: saving ? 0.7 : 1
                }}
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Onboarding...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Complete Onboarding</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
