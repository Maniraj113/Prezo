// src/components/employees/EmployeesTable.tsx
'use client'
// One compact table for every screen size (scrolls sideways on a phone, the name stays in view).
// Columns: Name, Employee ID, Headquarters, Role, Division, Supervisor, Status, Actions.

import type React from 'react'
import { Edit, Users, UserX, UserCheck, Stethoscope } from 'lucide-react'
import { Employee } from '@/types/database'

interface EmployeesTableProps {
  /** Everyone, to look up supervisors */
  employees: Employee[]
  /** The rows to show on this page */
  rows: Employee[]
  onEdit: (employee: Employee) => void
  onToggleStatus?: (employee: Employee) => void
  onBulkAssignDoctors?: (employee: Employee) => void
}

const ROLE_LABEL: Record<string, string> = {
  ceo: 'CEO', admin: 'HQ Admin', division_manager: 'Division Mgr', area_manager: 'Area Mgr', rep: 'Med Rep',
}
const ROLE_COLOR: Record<string, string> = {
  ceo: '#7C3AED', admin: '#C026D3', division_manager: '#DB2777', area_manager: '#7C3AED', rep: '#059669',
}

const TH: React.CSSProperties = {
  padding: '0.5rem 0.625rem', fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase',
  letterSpacing: '0.04em', textAlign: 'left', whiteSpace: 'nowrap', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0',
}
const TD: React.CSSProperties = {
  padding: '0.45rem 0.625rem', fontSize: '0.8125rem', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap',
  borderBottom: '1px solid #F1F5F9', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis',
}
const STICKY: React.CSSProperties = { position: 'sticky', left: 0, zIndex: 1, background: '#FFFFFF' }
const ICON_BTN = (color: string): React.CSSProperties => ({
  width: 34, height: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '0.5rem',
  border: `1px solid ${color}33`, background: `${color}11`, color, cursor: 'pointer', flexShrink: 0,
})

export function EmployeesTable({ employees, rows, onEdit, onToggleStatus, onBulkAssignDoctors }: EmployeesTableProps) {
  if (rows.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '2.5rem 1rem', background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', color: '#94A3B8' }}>
        <Users size={26} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
        <p style={{ fontSize: '0.8125rem', fontWeight: 700, margin: 0 }}>No employees match.</p>
      </div>
    )
  }
  const managerOf = (e: Employee) => employees.find(m => m.id === e.manager_id)?.name

  return (
    <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem', overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>
            <tr>
              <th style={{ ...TH, ...STICKY, background: '#F8FAFC' }}>Name</th>
              <th style={TH}>Emp ID</th>
              <th style={TH}>Headquarters</th>
              <th style={TH}>Role</th>
              <th style={TH}>Division</th>
              <th style={TH}>Supervisor</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(emp => {
              const inactive = emp.status === 'inactive'
              const supervisor = managerOf(emp)
              return (
                <tr key={emp.id} style={{ opacity: inactive ? 0.7 : 1 }}>
                  <td style={{ ...TD, ...STICKY, fontWeight: 800, color: '#0F172A' }} title={emp.email}>{emp.name}</td>
                  <td style={{ ...TD, fontFamily: 'ui-monospace, monospace', fontSize: '0.75rem' }}>{emp.employee_id || '—'}</td>
                  <td style={TD}>{emp.headquarters || emp.territory || '—'}</td>
                  <td style={{ ...TD, color: ROLE_COLOR[emp.role] || '#334155', fontWeight: 800 }}>{ROLE_LABEL[emp.role] || emp.role}</td>
                  <td style={TD}>{emp.division || '—'}</td>
                  <td style={{ ...TD, color: supervisor ? '#334155' : '#94A3B8' }}>{supervisor || '—'}</td>
                  <td style={TD}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: inactive ? '#B91C1C' : '#047857', background: inactive ? '#FEE2E2' : '#D1FAE5', padding: '0.1rem 0.45rem', borderRadius: 999 }}>
                      {inactive ? 'Offboarded' : 'Active'}
                    </span>
                  </td>
                  <td style={{ ...TD, textAlign: 'right', overflow: 'visible' }}>
                    <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                      <button type="button" onClick={() => onEdit(emp)} aria-label={`Edit ${emp.name}`} title="Edit" style={ICON_BTN('#2563EB')}><Edit size={15} /></button>
                      {onBulkAssignDoctors && !inactive && emp.role === 'rep' && (
                        <button type="button" onClick={() => onBulkAssignDoctors(emp)} aria-label={`Assign doctors to ${emp.name}`} title="Assign doctors" style={ICON_BTN('#6366F1')}><Stethoscope size={15} /></button>
                      )}
                      {onToggleStatus && emp.role !== 'ceo' && (
                        <button type="button" onClick={() => onToggleStatus(emp)} aria-label={`${inactive ? 'Re-onboard' : 'Offboard'} ${emp.name}`} title={inactive ? 'Re-onboard' : 'Offboard'} style={ICON_BTN(inactive ? '#059669' : '#DC2626')}>
                          {inactive ? <UserCheck size={15} /> : <UserX size={15} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
