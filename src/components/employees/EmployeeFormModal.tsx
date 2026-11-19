// src/components/employees/EmployeeFormModal.tsx
'use client'

import React, { useState } from 'react'
import { X, Save, Plus } from 'lucide-react'
import { Employee, UserRole } from '@/types/database'
import { getDefaultDivision, getTenantDivisions } from '@/lib/config/tenant'
import { useModalBehavior } from '@/components/ui/Modal'
import { useOnChange } from '@/lib/hooks'

interface EmployeeFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (formData: {
    name: string
    email: string
    phone: string
    headquarters?: string
    territory?: string
    role: UserRole
    employee_id: string
    manager_id: string
    division: string
  }) => void
  employee?: Employee | null
  potentialManagers: Employee[]
  actionLoading: boolean
}

const ROLE_OPTIONS = [
  { value: 'rep', label: 'Medical Representative (Rep)' },
  { value: 'area_manager', label: 'Area Manager' },
  { value: 'division_manager', label: 'Division Manager' },
  { value: 'admin', label: 'HQ Administrator' },
  { value: 'ceo', label: 'CEO / Founder' }
]

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: '46px',
  padding: '0 1rem',
  borderRadius: '0.75rem',
  border: '1px solid rgba(0,0,0,0.08)',
  outline: 'none',
  fontSize: '0.875rem',
  fontWeight: 600,
  background: '#F8FAFC',
  transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
}

const selectStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: '46px',
  padding: '0 0.75rem',
  borderRadius: '0.75rem',
  border: '1px solid rgba(0,0,0,0.08)',
  outline: 'none',
  fontSize: '0.875rem',
  fontWeight: 700,
  background: '#F8FAFC',
  cursor: 'pointer',
  transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
}

export function EmployeeFormModal({
  isOpen,
  onClose,
  onSubmit,
  employee,
  potentialManagers,
  actionLoading
}: EmployeeFormModalProps) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    headquarters: '',
    territory: '',
    role: 'rep' as UserRole,
    employee_id: '',
    manager_id: '',
    division: getDefaultDivision()
  })

  // Synchronize state when the active employee changes
  useOnChange([employee, isOpen], () => {
    if (employee) {
      const hq = employee.headquarters || employee.territory || ''
      setForm({
        name: employee.name || '',
        email: employee.email || '',
        phone: employee.phone || '',
        headquarters: hq,
        territory: hq,
        role: employee.role || 'rep',
        employee_id: employee.employee_id || '',
        manager_id: employee.manager_id || '',
        division: employee.division || getDefaultDivision()
      })
    } else {
      setForm({
        name: '',
        email: '',
        phone: '',
        headquarters: '',
        territory: '',
        role: 'rep',
        employee_id: '',
        manager_id: '',
        division: getDefaultDivision()
      })
    }
  })

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen))
  if (!isOpen) return null

  const isEditMode = !!employee

  const setFormField = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(form)
  }

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(15, 23, 42, 0.55)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 100000,
      padding: '1rem',
      overflowY: 'auto'
    }} onClick={onClose} className="modal-overlay">
      <div style={{
        background: '#fff',
        borderRadius: '1.75rem',
        width: '100%',
        maxWidth: '560px',
        maxHeight: 'calc(100vh - 2rem)',
        boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
        border: '1px solid rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        animation: 'modalSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }} onClick={e => e.stopPropagation()} className="modal-container">

        {/* Modal Header */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid rgba(0,0,0,0.05)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F8FAFC',
          flexShrink: 0
        }}>
          <div>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 900, color: '#0D1117', margin: 0 }}>
              {isEditMode ? 'Edit Employee Profile' : 'Onboard New Employee'}
            </h3>
            <p style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 500, marginTop: '0.15rem', margin: 0 }}>
              {isEditMode
                ? 'Modify organizational roles, headquarters assignments, and system records.'
                : 'Create profile record in organizational directory.'
              }
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            style={{
              background: 'rgba(0,0,0,0.03)',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#4B5563',
              transition: 'background 0.2s'
            }}
            className="modal-close-btn"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>

          <div style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1.5rem 1.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.25rem'
          }}>

            {/* Row 1: Name */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                Full Name <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                required
                placeholder=""
                value={form.name}
                onChange={e => setFormField('name', e.target.value)}
                style={inputStyle}
                className="form-input"
              />
            </div>

            {/* Row 2: Email & Phone */}
            <div className="form-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Email Address <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder=""
                  value={form.email}
                  onChange={e => setFormField('email', e.target.value)}
                  style={inputStyle}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Contact Phone
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 9999999999"
                  value={form.phone}
                  onChange={e => setFormField('phone', e.target.value)}
                  style={inputStyle}
                  className="form-input"
                />
              </div>
            </div>

            {/* Row 3: Role & Employee ID */}
            <div className="form-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Operational Role <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <select
                  value={form.role}
                  onChange={e => setFormField('role', e.target.value)}
                  style={selectStyle}
                  className="form-select"
                >
                  {ROLE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Employee ID (Alphanumeric)
                </label>
                <input
                  type="text"
                  placeholder="e.g. EMP102"
                  value={form.employee_id}
                  onChange={e => setFormField('employee_id', e.target.value)}
                  style={inputStyle}
                  className="form-input"
                />
              </div>
            </div>

            {/* Row 4: Headquarters & Manager */}
            <div className="form-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Assigned Headquarters
                </label>
                <input
                  type="text"
                  placeholder="e.g. Coimbatore, Chennai, Trichy"
                  value={form.headquarters || form.territory}
                  onChange={e => {
                    setFormField('headquarters', e.target.value)
                    setFormField('territory', e.target.value)
                  }}
                  style={inputStyle}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                  Reporting Manager
                </label>
                <select
                  value={form.manager_id}
                  onChange={e => {
                    const mgrId = e.target.value
                    const selectedMgr = potentialManagers.find(m => m.id === mgrId)
                    setForm(prev => ({
                      ...prev,
                      manager_id: mgrId,
                      division: selectedMgr ? (selectedMgr.division || prev.division) : prev.division
                    }))
                  }}
                  style={selectStyle}
                  className="form-select"
                >
                  <option value="">None (Reports directly to CEO)</option>
                  {potentialManagers
                    .filter(m => !employee || m.id !== employee.id) // Prevent self-reporting
                    .map(mgr => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.name} ({mgr.role.replace('_', ' ').toUpperCase()})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Row 5: Division */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label style={{ fontSize: '0.625rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                Division Assignment <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <select
                value={form.division}
                onChange={e => setFormField('division', e.target.value)}
                style={selectStyle}
                className="form-select"
              >
                {getTenantDivisions().map(d => (
                  <option key={d} value={d}>{d} Division</option>
                ))}
              </select>
              {form.manager_id && (
                <span style={{ fontSize: '0.7rem', color: '#6B7280', marginTop: '0.2rem' }}>
                  Note: Auto-aligned to reporting manager&apos;s division.
                </span>
              )}
            </div>

          </div>

          {/* Form Actions Footer */}
          <div style={{
            display: 'flex',
            gap: '1rem',
            padding: '1.25rem 1.75rem',
            borderTop: '1px solid rgba(0,0,0,0.05)',
            background: '#F8FAFC',
            flexShrink: 0
          }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                height: '46px',
                borderRadius: '0.75rem',
                border: '1px solid rgba(0,0,0,0.08)',
                background: '#fff',
                color: '#4B5563',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              className="footer-btn"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              style={{
                flex: 2,
                height: '46px',
                borderRadius: '0.75rem',
                border: 'none',
                background: 'linear-gradient(135deg, #3B6FFF 0%, #6366F1 100%)',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.875rem',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(59,111,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s'
              }}
              className="footer-btn-primary"
            >
              {isEditMode ? (
                <>
                  <Save size={16} />
                  {actionLoading ? 'Saving...' : 'Save Changes'}
                </>
              ) : (
                <>
                  <Plus size={16} />
                  {actionLoading ? 'Onboarding...' : 'Onboard Employee'}
                </>
              )}
            </button>
          </div>
        </form>

      </div>

      <style>{`
        .form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
        }

        .form-input:focus, .form-select:focus {
          border-color: #3B6FFF !important;
          box-shadow: 0 0 0 3px rgba(59,111,255,0.1) !important;
          background: #fff !important;
        }

        .modal-close-btn:hover {
          background: rgba(0,0,0,0.08) !important;
          color: #0D1117 !important;
        }

        .footer-btn:hover {
          background: #F8FAFC !important;
          border-color: rgba(0,0,0,0.15) !important;
        }

        .footer-btn-primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(59,111,255,0.3) !important;
          background: linear-gradient(135deg, #2555FF 0%, #4F46E5 100%) !important;
        }

        .footer-btn-primary:active:not(:disabled) {
          transform: translateY(0);
        }

        @keyframes modalSlideUp {
          from {
            opacity: 0;
            transform: translateY(30px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @media (max-width: 640px) {
          .form-grid {
            grid-template-columns: 1fr;
            gap: 1rem;
          }

          .modal-container {
            max-height: 100dvh !important;
            border-radius: 1.5rem !important;
            margin: 0.5rem;
          }
        }
      `}</style>
    </div>
  )
}

