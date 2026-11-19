'use client'

import React from 'react'
import { Doctor, UserRole } from '@/types/database'
import { DoctorCommitmentInfo } from '@/lib/doctorCommitment'
import { employeeLabel, formatDate } from '@/lib/utils'
import { Stethoscope, MapPin, User as UserIcon, Calendar as CalendarIcon, Cake, CheckCircle, Clock, AlertCircle, Info } from 'lucide-react'
import type { RepOption } from '@/types/database'

interface DoctorOverviewTabProps {
  doctor: Doctor
  doctorHeadquarters?: string
  doctorTerritory?: string
  assignedRep: RepOption | null | undefined
  userRole: UserRole
  commitmentInfo: DoctorCommitmentInfo
  repList: RepOption[]
  isReassigning: boolean
  onQuickReassign: (newRepId: string) => void
}

export function DoctorOverviewTab({
  doctor,
  doctorHeadquarters,
  doctorTerritory,
  assignedRep,
  userRole,
  commitmentInfo,
  repList,
  isReassigning,
  onQuickReassign
}: DoctorOverviewTabProps) {
  const isManagement = ['area_manager', 'division_manager', 'ceo', 'admin'].includes(userRole)
  const displayHq = doctorHeadquarters || doctorTerritory || ''

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Card 1: Practice & Contact Details */}
      <div style={{
        background: '#fff',
        borderRadius: '1.25rem',
        border: '1.5px solid #E2E8F0',
        padding: '1.25rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.875rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Stethoscope size={15} color="#2563EB" />
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1E293B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Practice & Contact Details
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.625rem' }}>
          {/* Direct Phone */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Phone / Contact</div>
            <div style={{ marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {doctor.phone ? (
                <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A' }}>
                  {doctor.phone}
                </span>
              ) : (
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#94A3B8' }}>Not Provided</span>
              )}
            </div>
          </div>

          {/* Clinic / Practice Name */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Clinic / Hospital</div>
            <div style={{
              fontSize: '0.9375rem',
              fontWeight: 800,
              color: doctor.clinic_name && !doctor.clinic_name.toLowerCase().includes('not set') ? '#0F172A' : '#94A3B8',
              marginTop: '0.25rem',
              lineHeight: 1.35,
              wordBreak: 'break-word'
            }}>
              {doctor.clinic_name && !doctor.clinic_name.toLowerCase().includes('not set') 
                ? doctor.clinic_name 
                : 'Not Set'}
            </div>
          </div>

          {/* Headquarters */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Headquarters</div>
            <div style={{
              fontSize: '0.9375rem',
              fontWeight: 800,
              color: displayHq ? '#1D4ED8' : '#94A3B8',
              marginTop: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              {displayHq ? (
                <>
                  <MapPin size={13} color="#1D4ED8" />
                  <span>{displayHq}</span>
                </>
              ) : (
                <span>Not Set</span>
              )}
            </div>
          </div>

          {/* Area */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Area</div>
            <div style={{
              fontSize: '0.9375rem',
              fontWeight: 800,
              color: doctor.area ? '#0F172A' : '#94A3B8',
              marginTop: '0.25rem'
            }}>
              {doctor.area ? doctor.area : (displayHq ? `${displayHq} (Central)` : 'Not Set')}
            </div>
          </div>

          {/* Clinic address */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Clinic Address</div>
            <div style={{ fontSize: '0.9375rem', fontWeight: 800, color: doctor.clinic_address ? '#0F172A' : '#94A3B8', marginTop: '0.25rem', wordBreak: 'break-word' }}>
              {doctor.clinic_address || 'Not Set'}
            </div>
          </div>

          {/* Medical council registration number */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 0.875rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Registration No.</div>
            <div style={{ fontSize: '0.9375rem', fontWeight: 800, color: doctor.registration_no ? '#0F172A' : '#94A3B8', marginTop: '0.25rem', wordBreak: 'break-word' }}>
              {doctor.registration_no || 'Not Set'}
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Field Representative Assignment (Manager Only) */}
      {userRole !== 'rep' && (
        <div style={{
          background: '#fff',
          borderRadius: '1.25rem',
          border: '1.5px solid #E2E8F0',
          padding: '1.25rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.875rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#F0FDF4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <UserIcon size={15} color="#16A34A" />
              </div>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1E293B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Assigned Sales Representative
              </span>
            </div>
            {(assignedRep?.headquarters || assignedRep?.territory) && (
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#15803D', background: '#DCFCE7', padding: '0.15rem 0.5rem', borderRadius: '0.375rem', textTransform: 'uppercase' }}>
                HQ: {assignedRep.headquarters || assignedRep.territory}
              </span>
            )}
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.875rem 1rem',
            background: '#F8FAFC',
            borderRadius: '0.75rem',
            border: '1px solid #E2E8F0',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: '38px', height: '38px', borderRadius: '10px',
                background: assignedRep ? '#0F172A' : '#94A3B8',
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 900, fontSize: '0.9375rem', flexShrink: 0
              }}>
                {assignedRep ? assignedRep.name.charAt(0).toUpperCase() : '?'}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A' }}>
                    {assignedRep ? assignedRep.name : 'Unassigned'}
                  </span>
                  {assignedRep?.employee_id && (
                    <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', background: '#E2E8F0', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                      {assignedRep.employee_id}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.71875rem', color: '#64748B', fontWeight: 600, marginTop: '0.15rem' }}>
                  {assignedRep?.role ? assignedRep.role.replace('_', ' ').toUpperCase() : 'Medical Representative'} • {doctor.division || 'Pharma'} Division
                </div>
              </div>
            </div>


          </div>

          {/* Quick Reassign Dropdown for Management */}
          {isManagement && repList.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Reassign To:
              </span>
              <select
                value={doctor.assigned_rep_id || ''}
                disabled={isReassigning}
                onChange={(e) => onQuickReassign(e.target.value)}
                style={{
                  height: '2.125rem',
                  padding: '0 0.75rem',
                  borderRadius: '0.5rem',
                  background: '#fff',
                  border: '1.5px solid #CBD5E1',
                  color: '#0F172A',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: isReassigning ? 'wait' : 'pointer',
                  outline: 'none',
                  maxWidth: '260px',
                  width: '100%'
                }}
              >
                <option value="">-- Choose Representative --</option>
                {repList.map(r => (
                  <option key={r.id} value={r.id}>
                    {employeeLabel(r)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Card 3: Key Milestone & Commitment Dates */}
      <div style={{
        background: '#fff',
        borderRadius: '1.25rem',
        border: '1.5px solid #E2E8F0',
        padding: '1.25rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.875rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CalendarIcon size={15} color="#D97706" />
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1E293B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Key Dates & Commitment Status
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          {/* Birthday */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 1rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#FCE7F3', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Cake size={16} color="#EC4899" />
            </div>
            <div>
              <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Birthday</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', marginTop: '0.1rem' }}>
                {doctor.dob ? formatDate(doctor.dob) : 'Not Set'}
              </div>
            </div>
          </div>

          {/* Anniversary */}
          <div style={{ background: '#F8FAFC', padding: '0.75rem 1rem', borderRadius: '0.75rem', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#EDE9FE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <CalendarIcon size={16} color="#8B5CF6" />
            </div>
            <div>
              <div style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Anniversary</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', marginTop: '0.1rem' }}>
                {doctor.anniversary ? formatDate(doctor.anniversary) : 'Not Set'}
              </div>
            </div>
          </div>

          {/* Commitment State */}
          <div style={{
            background: commitmentInfo.badgeBg,
            padding: '0.75rem 1rem',
            borderRadius: '0.75rem',
            border: `1.5px solid ${commitmentInfo.badgeBorder}`,
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <div style={{
              width: '32px', height: '32px', borderRadius: '8px',
              background: '#fff',
              border: `1px solid ${commitmentInfo.badgeBorder}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              {commitmentInfo.tier === 'committed' ? (
                <CheckCircle size={16} color="#16A34A" />
              ) : commitmentInfo.tier === 'partially_committed' ? (
                <Clock size={16} color="#EA580C" />
              ) : (
                <AlertCircle size={16} color="#64748B" />
              )}
            </div>
            <div>
              <div style={{ fontSize: '0.625rem', fontWeight: 800, color: commitmentInfo.color, textTransform: 'uppercase' }}>Committed Date</div>
              <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: commitmentInfo.color, marginTop: '0.1rem', whiteSpace: 'normal', lineHeight: 1.3 }}>
                {doctor.converted_date
                  ? formatDate(doctor.converted_date)
                  : (commitmentInfo.isCommitted ? 'Active' : '—')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Doctor Notes & Engagement Strategy */}
      <div style={{
        background: '#fff',
        borderRadius: '1.25rem',
        border: '1.5px solid #E2E8F0',
        padding: '1.25rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Info size={15} color="#2563EB" />
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1E293B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Doctor Interest / Behaviour Note
          </span>
        </div>

        <div style={{
          background: '#F8FAFC',
          padding: '1rem',
          borderRadius: '0.75rem',
          border: '1px solid #E2E8F0',
          fontSize: '0.875rem',
          color: doctor.behavior_notes ? '#334155' : '#94A3B8',
          lineHeight: 1.5,
          fontStyle: doctor.behavior_notes ? 'normal' : 'italic'
        }}>
          {doctor.behavior_notes || 'No specific behavior or prescribing preferences noted yet.'}
        </div>
      </div>
    </div>
  )
}
