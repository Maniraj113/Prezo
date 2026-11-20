'use client'

import React from 'react'
import { Doctor, UserRole } from '@/types/database'
import { DoctorCommitmentInfo, DoctorCommitmentTier } from '@/lib/doctorCommitment'
import { CheckCircle, Clock, ChevronDown, Check, MapPin, User as UserIcon, X } from 'lucide-react'
import type { RepOption } from '@/types/database'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'

interface DoctorDetailsHeaderProps {
  doctor: Doctor
  commitmentInfo: DoctorCommitmentInfo
  doctorHeadquarters?: string
  doctorTerritory?: string
  assignedRep: RepOption | null | undefined
  userRole: UserRole
  activeTab: 'overview' | 'prep' | 'activity' | 'sales'
  onTabChange: (tab: 'overview' | 'prep' | 'activity' | 'sales') => void
  onClose: () => void
  showCommitmentDropdown: boolean
  setShowCommitmentDropdown: (show: boolean) => void
  isChangingCommitment: boolean
  onCommitmentChange: (tier: DoctorCommitmentTier) => void
  visitCount: number
  salesCount: number
}

export function DoctorDetailsHeader({
  doctor,
  commitmentInfo,
  doctorHeadquarters,
  doctorTerritory,
  assignedRep,
  userRole,
  activeTab,
  onTabChange,
  onClose,
  showCommitmentDropdown,
  setShowCommitmentDropdown,
  isChangingCommitment,
  onCommitmentChange,
  visitCount,
  salesCount
}: DoctorDetailsHeaderProps) {
  return (
    <div style={{ background: '#fff', borderBottom: '1px solid #E2E8F0', flexShrink: 0 }}>
      {/* Top Details Strip */}
      <div style={{ padding: '1.25rem 1.5rem 0.875rem', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Row 1: Doctor Name, Specialty & Division */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 style={{
              fontSize: '1.25rem',
              fontWeight: 900,
              color: (doctor.classification === 'non_prescriber' ? false : (doctor.converted_date || commitmentInfo.isCommitted)) ? '#EA580C' : '#0F172A',
              letterSpacing: '-0.02em',
              margin: 0,
              lineHeight: 1.2
            }}>
              {formatDoctorName(doctor.name)}
            </h2>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#3B6FFF', background: '#EFF6FF', padding: '0.15rem 0.5rem', borderRadius: '0.375rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {normalizeSpecialty(doctor.specialty)}
            </span>
            {doctor.division && (
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#6366F1', background: '#EEF2FF', padding: '0.15rem 0.45rem', borderRadius: '0.375rem', textTransform: 'uppercase', border: '1px solid #E0E7FF' }}>
                {doctor.division}
              </span>
            )}
            {doctor.classification && (
              <span style={{
                fontSize: '0.6875rem',
                fontWeight: 800,
                color: doctor.classification === 'focus' ? '#C2410C' : doctor.classification === 'core' ? '#166534' : '#475569',
                background: doctor.classification === 'focus' ? '#FFF7ED' : doctor.classification === 'core' ? '#DCFCE7' : '#F1F5F9',
                border: doctor.classification === 'focus' ? '1px solid #FDBA74' : '1px solid #E2E8F0',
                padding: '0.15rem 0.45rem',
                borderRadius: '0.375rem',
                textTransform: 'uppercase',
                letterSpacing: '0.04em'
              }}>
                {doctor.classification === 'focus' ? '★ FOCUS' : doctor.classification === 'core' ? 'CORE' : 'NON-PRESCRIBER'}
              </span>
            )}
          </div>

          {/* Row 2: Status Dropdown + Headquarters + Rep */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.625rem', flexWrap: 'wrap' }}>
            {/* Commitment Badge & Selector */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setShowCommitmentDropdown(!showCommitmentDropdown)}
                disabled={isChangingCommitment}
                title="Click to change commitment status"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.71875rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                  padding: '0.225rem 0.55rem',
                  borderRadius: '0.5rem',
                  background: commitmentInfo.badgeBg,
                  color: commitmentInfo.badgeTextColor,
                  border: `1.5px solid ${commitmentInfo.badgeBorder}`,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {commitmentInfo.tier === 'committed' ? (
                  <CheckCircle size={12} color="#16A34A" strokeWidth={2.5} />
                ) : commitmentInfo.tier === 'partially_committed' ? (
                  <Clock size={12} color="#EA580C" strokeWidth={2.5} />
                ) : (
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#64748B' }} />
                )}
                <span>{commitmentInfo.badgeText}</span>
                <ChevronDown size={11} />
              </button>

              {showCommitmentDropdown && (
                <>
                  <div 
                    style={{ position: 'fixed', inset: 0, zIndex: 10001 }} 
                    onClick={() => setShowCommitmentDropdown(false)}
                  />
                  <div style={{
                    position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 10002,
                    background: '#fff', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.15)', minWidth: '180px', overflow: 'hidden',
                    padding: '0.25rem', animation: 'fadeIn 0.15s ease'
                  }}>
                    {[
                      { tier: 'committed' as const, label: 'Committed', icon: CheckCircle, color: '#16A34A' },
                      { tier: 'partially_committed' as const, label: 'Partial', icon: Clock, color: '#EA580C' },
                      { tier: 'uncommitted' as const, label: 'Uncommitted', icon: X, color: '#64748B' }
                    ].map(opt => (
                      <button
                        key={opt.tier}
                        onClick={() => onCommitmentChange(opt.tier)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: 'none',
                          background: commitmentInfo.tier === opt.tier ? '#F8FAFC' : 'transparent',
                          color: opt.color, fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer', textAlign: 'left'
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <opt.icon size={13} color={opt.color} />
                          {opt.label}
                        </span>
                        {commitmentInfo.tier === opt.tier && <Check size={13} color={opt.color} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Headquarters Pill (Hide if unassigned) */}
            {(doctorHeadquarters || doctorTerritory) && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontSize: '0.71875rem',
                fontWeight: 800,
                background: '#EFF6FF',
                color: '#1D4ED8',
                padding: '0.225rem 0.55rem',
                borderRadius: '0.5rem',
                border: '1px solid #BFDBFE'
              }}>
                <MapPin size={11} color="#1D4ED8" />
                <span>{doctorHeadquarters || doctorTerritory}</span>
              </div>
            )}

            {/* Assigned Rep Pill (Manager-only, and only if assigned) */}
            {userRole !== 'rep' && assignedRep && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontSize: '0.71875rem',
                fontWeight: 800,
                background: '#F8FAFC',
                color: '#334155',
                padding: '0.225rem 0.55rem',
                borderRadius: '0.5rem',
                border: '1px solid #E2E8F0'
              }}>
                <UserIcon size={11} color="#3B6FFF" />
                <span>Rep: <strong style={{ color: '#0F172A' }}>{assignedRep.name}</strong></span>
              </div>
            )}
          </div>
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          style={{
            width: '36px', height: '36px', borderRadius: '10px',
            background: '#F8FAFC', border: '1px solid #E2E8F0',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', flexShrink: 0
          }}
          className="hover-scale"
          title="Close modal"
        >
          <X size={18} color="#64748B" />
        </button>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '1.5rem', padding: '0 1.5rem', background: '#fff' }}>
        {(['overview', 'prep', 'activity', 'sales'] as const).map((tab) => {
          const isActive = activeTab === tab
          return (
            <button
              key={tab}
              onClick={() => onTabChange(tab)}
              style={{
                background: 'none',
                border: 'none',
                padding: '0.75rem 0.25rem',
                fontSize: '0.8125rem',
                fontWeight: 800,
                color: isActive ? '#3B6FFF' : '#64748B',
                borderBottom: isActive ? '3px solid #3B6FFF' : '3px solid transparent',
                cursor: 'pointer',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                transition: 'all 0.15s ease'
              }}
            >
              {tab === 'overview' ? 'OVERVIEW' : tab === 'prep' ? 'PREP (AI)' : tab === 'activity' ? `ACTIVITY (${visitCount})` : `SALES (${salesCount})`}
            </button>
          )
        })}
      </div>
    </div>
  )
}
