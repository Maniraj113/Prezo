// src/components/employees/BulkAssignDoctorsModal.tsx
'use client'

import { useState } from 'react'
import { Stethoscope, CheckCircle2, X } from 'lucide-react'
import { Employee } from '@/types/database'
import { useModalBehavior } from '@/components/ui/Modal'
import { employeeLabel } from '@/lib/utils'

interface BulkAssignDoctorsModalProps {
  isOpen: boolean
  targetEmployee: Employee | null
  allEmployees: Employee[]
  onClose: () => void
  onConfirm: (sourceRepIdOption: string) => void
  loading: boolean
}

export function BulkAssignDoctorsModal({
  isOpen,
  targetEmployee,
  allEmployees,
  onClose,
  onConfirm,
  loading
}: BulkAssignDoctorsModalProps) {
  const [sourceRepOption, setSourceRepOption] = useState<string>('unassigned')

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen || !targetEmployee))
  if (!isOpen || !targetEmployee) return null

  // Other employees (including inactive/resigned reps who might have orphaned doctors)
  const sourceEmployees = allEmployees.filter(e => e.id !== targetEmployee.id)

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      background: 'rgba(13, 17, 23, 0.6)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem'
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: '1.5rem',
        maxWidth: '500px',
        width: '100%',
        boxShadow: '0 20px 50px rgba(0,0,0,0.15)',
        border: '1px solid rgba(0,0,0,0.06)',
        overflow: 'hidden'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '1.5rem 1.5rem 1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'rgba(59, 111, 255, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#3B6FFF'
            }}>
              <Stethoscope size={22} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0D1117', margin: 0 }}>
                Bulk Assign Doctors
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#64748B', margin: 0, marginTop: '0.15rem' }}>
                Assigning to: <strong>{targetEmployee.name}</strong> ({targetEmployee.division} Div)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            style={{
              background: 'none',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: '0.25rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '0 1.5rem 1.5rem' }}>
          <div style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '1rem',
            padding: '1rem',
            marginBottom: '1.25rem'
          }}>
            <label style={{
              display: 'block',
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#334155',
              marginBottom: '0.5rem',
              textTransform: 'uppercase',
              letterSpacing: '0.02em'
            }}>
              Select Doctor Source Pool
            </label>

            <select
              value={sourceRepOption}
              onChange={(e) => setSourceRepOption(e.target.value)}
              disabled={loading}
              style={{
                width: '100%',
                padding: '0.625rem 0.875rem',
                borderRadius: '0.75rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: '#0F172A',
                background: '#ffffff',
                outline: 'none',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
                whiteSpace: 'nowrap'
              }}
            >
              <option value="unassigned">All Unassigned Doctors</option>
              {sourceEmployees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {employeeLabel(emp)}{emp.status === 'inactive' ? ' (Resigned)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.75rem',
            color: '#475569',
            background: '#F1F5F9',
            padding: '0.75rem 1rem',
            borderRadius: '0.75rem'
          }}>
            <CheckCircle2 size={16} color="#3B6FFF" />
            <span>
              All selected doctors will be transferred to <strong>{targetEmployee.name}</strong> while keeping 100% of past call history intact.
            </span>
          </div>
        </div>

        {/* Modal Actions */}
        <div style={{
          padding: '1rem 1.5rem',
          background: '#F8FAFC',
          borderTop: '1px solid #F1F5F9',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '0.75rem'
        }}>
          <button
            onClick={onClose}
            disabled={loading}
            style={{
              padding: '0.625rem 1.25rem',
              borderRadius: '0.75rem',
              border: '1px solid #CBD5E1',
              background: '#ffffff',
              color: '#475569',
              fontSize: '0.8125rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(sourceRepOption)}
            disabled={loading}
            style={{
              padding: '0.625rem 1.25rem',
              borderRadius: '0.75rem',
              border: 'none',
              background: 'linear-gradient(135deg, #3B6FFF 0%, #6366F1 100%)',
              color: '#ffffff',
              fontSize: '0.8125rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(59, 111, 255, 0.25)'
            }}
          >
            {loading ? 'Transferring...' : 'Assign Doctors Now'}
          </button>
        </div>
      </div>
    </div>
  )
}
