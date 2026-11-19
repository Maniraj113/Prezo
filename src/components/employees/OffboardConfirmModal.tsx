import { useState } from 'react'
import { AlertTriangle, UserX, ShieldCheck, X } from 'lucide-react'
import { Employee } from '@/types/database'
import { useModalBehavior } from '@/components/ui/Modal'

interface OffboardConfirmModalProps {
  isOpen: boolean
  employee: Employee | null
  allEmployees: Employee[]
  onClose: () => void
  onConfirm: (employee: Employee, targetRepIdOption: string) => void
  loading: boolean
}

export function OffboardConfirmModal({
  isOpen,
  employee,
  allEmployees,
  onClose,
  onConfirm,
  loading
}: OffboardConfirmModalProps) {
  const [replacementRepId, setReplacementRepId] = useState<string>('keep_old')

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen || !employee))
  if (!isOpen || !employee) return null

  const isOffboarding = employee.status !== 'inactive'
  const otherReps = allEmployees.filter(e => e.id !== employee.id && e.status === 'active')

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
        maxWidth: '480px',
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
              background: isOffboarding ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isOffboarding ? '#EF4444' : '#10B981'
            }}>
              {isOffboarding ? <UserX size={22} /> : <ShieldCheck size={22} />}
            </div>
            <div>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0D1117', margin: 0 }}>
                {isOffboarding ? 'Confirm Employee Offboarding' : 'Confirm Employee Re-onboarding'}
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#64748B', margin: 0, marginTop: '0.15rem' }}>
                Employee ID: {employee.employee_id || 'N/A'} · {employee.division} Division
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

        {/* Modal Content */}
        <div style={{ padding: '0 1.5rem 1.5rem' }}>
          <div style={{
            background: isOffboarding ? '#FEF2F2' : '#ECFDF5',
            border: isOffboarding ? '1px solid rgba(239, 68, 68, 0.2)' : '1px solid rgba(16, 185, 129, 0.2)',
            borderRadius: '1rem',
            padding: '1rem',
            marginBottom: '1.25rem'
          }}>
            <h4 style={{
              fontSize: '0.875rem',
              fontWeight: 800,
              color: isOffboarding ? '#991B1B' : '#065F46',
              margin: '0 0 0.5rem 0',
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem'
            }}>
              <AlertTriangle size={16} />
              {isOffboarding ? `Offboarding ${employee.name}` : `Re-activating ${employee.name}`}
            </h4>
            <ul style={{
              margin: 0,
              paddingLeft: '1.25rem',
              fontSize: '0.8125rem',
              color: isOffboarding ? '#7F1D1D' : '#047857',
              lineHeight: 1.5
            }}>
              {isOffboarding ? (
                <>
                  <li>Login access to the application will be <strong>blocked immediately</strong>.</li>
                  <li><strong>All doctor visit history & sales logs are preserved 100%.</strong></li>
                  <li>Assigned doctors can be bulk-transferred to another active rep below.</li>
                </>
              ) : (
                <>
                  <li>App access will be restored for this employee.</li>
                  <li>Their profile will become active in filters and reporting metrics.</li>
                </>
              )}
            </ul>
          </div>

          {isOffboarding && (
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                Reassign Doctors to Another Representative
              </label>
              <select
                value={replacementRepId}
                onChange={(e) => setReplacementRepId(e.target.value)}
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '0.625rem 0.875rem',
                  borderRadius: '0.75rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  background: '#F8FAFC',
                  outline: 'none'
                }}
              >
                <option value="keep_old">Keep mapped to {employee.name}</option>
                <option value="unassign">Unassign Doctors (No Rep)</option>
                {otherReps.map(r => (
                  <option key={r.id} value={r.id}>
                    Transfer to: {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <p style={{ fontSize: '0.8125rem', color: '#4B5563', margin: 0, fontWeight: 500 }}>
            Are you sure you want to proceed with this status change?
          </p>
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
            onClick={() => onConfirm(employee, replacementRepId)}
            disabled={loading}
            style={{
              padding: '0.625rem 1.25rem',
              borderRadius: '0.75rem',
              border: 'none',
              background: isOffboarding ? '#EF4444' : '#10B981',
              color: '#ffffff',
              fontSize: '0.8125rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: isOffboarding ? '0 4px 12px rgba(239, 68, 68, 0.25)' : '0 4px 12px rgba(16, 185, 129, 0.25)'
            }}
          >
            {loading ? 'Processing...' : isOffboarding ? 'Offboard Employee' : 'Re-onboard Employee'}
          </button>
        </div>
      </div>
    </div>
  )
}
