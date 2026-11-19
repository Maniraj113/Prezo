'use client'

import React from 'react'
import { UserRole } from '@/types/database'
import { ChevronDown, Search, Check } from 'lucide-react'
import type { RepOption } from '@/types/database'
import { employeeLabel } from '@/lib/utils'
import { formatDoctorNameLive } from '@/lib/doctorName'
import { STANDARDIZED_SPECIALTIES, normalizeSpecialty } from '@/lib/specialties'

interface EditFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  placeholder?: string
}

function EditField({ label, value, onChange, type = 'text', placeholder }: EditFieldProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <label style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="input"
        style={{
          height: '3rem',
          padding: '0 1.25rem',
          borderRadius: '0.875rem',
          background: '#F8FAFC',
          border: '1.5px solid #E2E8F0',
          width: '100%',
          outline: 'none',
          fontSize: '0.9375rem',
          fontWeight: 600,
          color: '#0F172A',
          transition: 'all 0.2s',
          boxSizing: 'border-box'
        }}
      />
    </div>
  )
}

export interface DoctorEditFormState {
  name: string
  assigned_rep_id: string
  dob: string
  anniversary: string
  phone: string
  specialty: string
  behavior_notes: string
  clinic_name: string
  clinic_address: string
  registration_no: string
  city: string
  area: string
  converted_date: string
  classification?: 'focus' | 'core' | 'non_prescriber'
}

interface DoctorEditFormProps {
  editForm: DoctorEditFormState
  setEditForm: React.Dispatch<React.SetStateAction<DoctorEditFormState>>
  userRole: UserRole
  repList: RepOption[]
  repDropdownOpen: boolean
  setRepDropdownOpen: (open: boolean) => void
  repSearchQuery: string
  setRepSearchQuery: (q: string) => void
  onDeactivateClick: () => void
}

export function DoctorEditForm({
  editForm,
  setEditForm,
  userRole,
  repList,
  repDropdownOpen,
  setRepDropdownOpen,
  repSearchQuery,
  setRepSearchQuery,
  onDeactivateClick
}: DoctorEditFormProps) {
  return (
    <div style={{
      background: '#fff',
      borderRadius: '1.5rem',
      padding: '1.5rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.25rem',
      border: '1px solid #E2E8F0',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
    }}>
      {/* Name, Specialty & Phone */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <EditField label="Doctor Name" value={editForm.name} onChange={v => setEditForm(prev => ({ ...prev, name: formatDoctorNameLive(v) }))} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Specialty
          </label>
          <div style={{ position: 'relative' }}>
            <select
              aria-label="Doctor Specialty"
              value={normalizeSpecialty(editForm.specialty)}
              onChange={e => setEditForm(prev => ({ ...prev, specialty: e.target.value }))}
              style={{
                height: '3rem',
                padding: '0 2.25rem 0 1.25rem',
                borderRadius: '0.875rem',
                background: '#F8FAFC',
                border: '1.5px solid #E2E8F0',
                width: '100%',
                outline: 'none',
                fontSize: '0.9375rem',
                fontWeight: 600,
                color: '#0F172A',
                appearance: 'none',
                WebkitAppearance: 'none',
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
            <ChevronDown
              size={18}
              color="#64748B"
              style={{
                position: 'absolute',
                right: '1rem',
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none'
              }}
            />
          </div>
        </div>
        <EditField label="Phone / Contact" value={editForm.phone} onChange={v => setEditForm(prev => ({ ...prev, phone: v }))} />
      </div>

      {/* Clinic Name & Location (Prominent row) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <EditField label="Clinic / Hospital Name" value={editForm.clinic_name} onChange={v => setEditForm(prev => ({ ...prev, clinic_name: v }))} placeholder="e.g. Apollo Hospital, City Clinic" />
        <EditField label="Area" value={editForm.area} onChange={v => setEditForm(prev => ({ ...prev, area: v }))} placeholder="e.g. Tambaram East" />
        <EditField label="City" value={editForm.city} onChange={v => setEditForm(prev => ({ ...prev, city: v }))} placeholder="e.g. Tirunelveli" />
      </div>

      {/* Clinic address & registration number */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <EditField label="Clinic Address" value={editForm.clinic_address} onChange={v => setEditForm(prev => ({ ...prev, clinic_address: v }))} placeholder="Door no, street, landmark, PIN" />
        <EditField label="Registration No." value={editForm.registration_no} onChange={v => setEditForm(prev => ({ ...prev, registration_no: v }))} placeholder="Medical council number" />
      </div>

      {/* Representative Assignment selector (Management only) */}
      {userRole !== 'rep' && repList.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', position: 'relative' }}>
          <label style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Assigned Sales Representative</label>
          
          {repDropdownOpen && (
            <div 
              style={{ position: 'fixed', inset: 0, zIndex: 999 }} 
              onClick={() => setRepDropdownOpen(false)}
            />
          )}

          <div style={{ position: 'relative', width: '100%' }}>
            <div
              onClick={() => setRepDropdownOpen(!repDropdownOpen)}
              style={{
                height: '2.75rem',
                padding: '0 1rem',
                borderRadius: '0.75rem',
                background: '#F8FAFC',
                border: repDropdownOpen ? '1.5px solid #3B6FFF' : '1.5px solid #E2E8F0',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                boxSizing: 'border-box',
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#0F172A',
                transition: 'all 0.2s',
                position: 'relative',
                zIndex: 1000
              }}
            >
              <span>
                {employeeLabel(repList.find(r => r.id === editForm.assigned_rep_id)) || 'Unassigned'}
              </span>
              <ChevronDown size={16} style={{ transform: repDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', color: '#64748B' }} />
            </div>

            {repDropdownOpen && (
              <div style={{
                position: 'absolute',
                top: '3.25rem',
                left: 0,
                right: 0,
                background: '#fff',
                border: '1px solid #E2E8F0',
                borderRadius: '0.75rem',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                zIndex: 1001,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                maxHeight: '200px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', padding: '0.5rem', borderBottom: '1px solid #F1F5F9', background: '#fff' }} onClick={e => e.stopPropagation()}>
                  <Search size={14} color="#94A3B8" style={{ marginLeft: '0.5rem', marginRight: '0.5rem' }} />
                  <input
                    type="text"
                    value={repSearchQuery}
                    onChange={e => setRepSearchQuery(e.target.value)}
                    placeholder="Search representative..."
                    style={{
                      width: '100%',
                      height: '2rem',
                      border: 'none',
                      outline: 'none',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: '#0F172A',
                      background: 'transparent'
                    }}
                  />
                </div>
                
                <div style={{ overflowY: 'auto', flex: 1, padding: '0.25rem' }}>
                  <div
                    onClick={() => {
                      setEditForm(prev => ({ ...prev, assigned_rep_id: '' }));
                      setRepDropdownOpen(false);
                    }}
                    style={{
                      padding: '0.5rem 0.875rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: editForm.assigned_rep_id === '' ? '#3B6FFF' : '#64748B',
                      background: editForm.assigned_rep_id === '' ? '#F0F7FF' : 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>Unassigned</span>
                    {editForm.assigned_rep_id === '' && <Check size={14} color="#3B6FFF" strokeWidth={3} />}
                  </div>
                  {repList
                    .filter(rep => 
                      rep.name.toLowerCase().includes(repSearchQuery.toLowerCase()) || 
                      (rep.headquarters && rep.headquarters.toLowerCase().includes(repSearchQuery.toLowerCase())) ||
                      (rep.employee_id && rep.employee_id.toLowerCase().includes(repSearchQuery.toLowerCase()))
                    )
                    .map(rep => {
                      const isSelected = editForm.assigned_rep_id === rep.id;
                      return (
                        <div
                          key={rep.id}
                          onClick={() => {
                            setEditForm(prev => ({ ...prev, assigned_rep_id: rep.id }));
                            setRepDropdownOpen(false);
                          }}
                          style={{
                            padding: '0.5rem 0.875rem',
                            borderRadius: '0.5rem',
                            fontSize: '0.8125rem',
                            fontWeight: 600,
                            color: isSelected ? '#3B6FFF' : '#0F172A',
                            background: isSelected ? '#F0F7FF' : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <span>{employeeLabel(rep)}</span>
                          {isSelected && <Check size={14} color="#3B6FFF" strokeWidth={3} />}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dates */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '1rem' }}>
        <EditField label="Birthday" type="date" value={editForm.dob} onChange={v => setEditForm(prev => ({ ...prev, dob: v }))} />
        <EditField label="Anniversary" type="date" value={editForm.anniversary} onChange={v => setEditForm(prev => ({ ...prev, anniversary: v }))} />
        <EditField label="Committed Date" type="date" value={editForm.converted_date} onChange={v => setEditForm(prev => ({ ...prev, converted_date: v }))} />
      </div>

      {/* Doctor Classification (CEO and Admin only) */}
      {['ceo', 'admin'].includes(userRole) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Doctor Classification
          </label>
          <select
            value={editForm.classification || 'core'}
            onChange={e => setEditForm(prev => ({ ...prev, classification: e.target.value as 'focus' | 'core' | 'non_prescriber' }))}
            style={{
              height: '2.75rem',
              padding: '0 1rem',
              borderRadius: '0.75rem',
              background: '#F8FAFC',
              border: '1.5px solid #E2E8F0',
              width: '100%',
              fontSize: '0.875rem',
              fontWeight: 600,
              color: '#0F172A',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          >
            <option value="focus">Focus Doctor</option>
            <option value="core">Core Doctor</option>
            <option value="non_prescriber">Non Prescriber</option>
          </select>
        </div>
      )}

      {/* Behavior Notes */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <label style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Doctor Interest / Behaviour Note</label>
        <textarea
          value={editForm.behavior_notes}
          onChange={e => setEditForm(prev => ({ ...prev, behavior_notes: e.target.value }))}
          rows={3}
          style={{
            padding: '0.75rem 1.25rem',
            borderRadius: '0.875rem',
            background: '#F8FAFC',
            border: '1.5px solid #E2E8F0',
            width: '100%',
            outline: 'none',
            fontSize: '0.9375rem',
            fontWeight: 600,
            color: '#0F172A',
            transition: 'all 0.2s',
            boxSizing: 'border-box',
            fontFamily: 'inherit',
            resize: 'vertical'
          }}
        />
      </div>

      {/* Danger Zone: Deactivate Doctor */}
      {['ceo', 'admin'].includes(userRole) && (
        <div style={{
          marginTop: '1rem',
          padding: '1.25rem',
          background: '#FFF5F5',
          border: '1px dashed #FEB2B2',
          borderRadius: '1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap'
        }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#C53030' }}>Danger Zone: Deactivate Doctor</div>
            <div style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#E53E3E', marginTop: '0.125rem' }}>
              Deactivating this doctor will remove them from all active representative lists immediately.
            </div>
          </div>
          <button
            type="button"
            onClick={onDeactivateClick}
            style={{
              padding: '0.6rem 1.2rem',
              borderRadius: '0.75rem',
              background: '#E53E3E',
              color: '#fff',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.75rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(229, 62, 62, 0.15)',
              transition: 'all 0.2s'
            }}
          >
            Deactivate Doctor
          </button>
        </div>
      )}
    </div>
  )
}
