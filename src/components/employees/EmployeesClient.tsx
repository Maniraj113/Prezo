// src/components/employees/EmployeesClient.tsx
'use client'

import { useState, useEffect } from 'react'
import { FIELD_STYLE, ACTION_BUTTON_STYLE } from '@/components/ui/controlStyles'
import { useRouter } from 'next/navigation'
import {
  getEmployeesAction,
  createEmployeeAction,
  updateEmployeeAction,
  toggleEmployeeStatusAction
} from '@/app/dashboard/employees/actions'
import {
  Users, Plus, Download, Search, CheckCircle, AlertCircle, RefreshCw
} from 'lucide-react'
import type { Employee, UserRole } from '@/types/database'

// Import modular sub-components
import { EmployeesStats } from './EmployeesStats'
import { EmployeesTable } from './EmployeesTable'
import { EmployeeFormModal } from './EmployeeFormModal'
import { OffboardConfirmModal } from './OffboardConfirmModal'
import { BulkAssignDoctorsModal } from './BulkAssignDoctorsModal'
import { getErrorMessage } from '@/lib/utils'
import { PAGE_TITLE_STYLE } from '@/components/ui/PageHeader'
import { Pagination, usePagination, DEFAULT_PAGE_SIZE } from '@/components/ui/Pagination'
import { PageSizeToggle } from '@/components/ui/PageSizeToggle'
import { filterEmployees, employeeDivisions, NO_EMPLOYEE_FILTERS, type EmployeeFilters } from '@/lib/employeeFilters'

interface EmployeesClientProps {
  currentProfile: Employee
}

export function EmployeesClient({ currentProfile }: EmployeesClientProps) {
  const router = useRouter()

  // State Management
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState<EmployeeFilters>(NO_EMPLOYEE_FILTERS)
  const [showAll, setShowAll] = useState(false)
  const setFilter = <K extends keyof EmployeeFilters>(key: K, value: EmployeeFilters[K]) => setFilters(prev => ({ ...prev, [key]: value }))
  const [actionLoading, setActionLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)

  // Load Employees
  const fetchEmployees = async () => {
    setLoading(true)
    try {
      const res = await getEmployeesAction()
      if (!res.success) throw new Error(res.error)
      if (res.data) setEmployees(res.data)
    } catch (err) {
      console.error('Error fetching employees:', err)
      setMessage({ type: 'error', text: getErrorMessage(err) || 'Failed to load employees.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount; loading state is part of the fetch
    fetchEmployees()
  }, [])

  // Auto-dismiss feedback message
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [message])

  // Onboard / Add Employee Handler
  const handleAddEmployee = async (formData: {
    name: string
    email: string
    phone: string
    headquarters?: string
    territory?: string
    role: UserRole
    employee_id: string
    manager_id: string
    division: string
  }) => {
    setActionLoading(true)
    setMessage(null)

    // Resolve Manager reporting attributes
    const selectedManager = employees.find(emp => emp.id === formData.manager_id)
    const manager_employee_id = selectedManager ? selectedManager.employee_id : null
    const hq = (formData.headquarters || formData.territory || '').trim() || null

    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim() || null,
        headquarters: hq,
        territory: hq,
        role: formData.role,
        employee_id: formData.employee_id.trim() || null,
        manager_id: formData.manager_id || null,
        manager_employee_id: manager_employee_id || null,
        division: formData.division
      }

      const res = await createEmployeeAction(payload)
      if (!res.success) throw new Error(res.error)

      setMessage({ type: 'success', text: `Successfully onboarded ${formData.name}.` })
      setIsAddModalOpen(false)
      fetchEmployees()
      router.refresh()
    } catch (err) {
      console.error('Error adding employee:', err)
      setMessage({ type: 'error', text: getErrorMessage(err) || 'Failed to onboard employee.' })
    } finally {
      setActionLoading(false)
    }
  }

  // Edit / Update Employee Handler
  const handleUpdateEmployee = async (formData: {
    name: string
    email: string
    phone: string
    headquarters?: string
    territory?: string
    role: UserRole
    employee_id: string
    manager_id: string
    division: string
  }) => {
    if (!editingEmployee) return
    setActionLoading(true)
    setMessage(null)

    // Resolve Manager reporting attributes
    const selectedManager = employees.find(emp => emp.id === formData.manager_id)
    const manager_employee_id = selectedManager ? selectedManager.employee_id : null
    const hq = (formData.headquarters || formData.territory || '').trim() || null

    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim() || null,
        headquarters: hq,
        territory: hq,
        role: formData.role,
        employee_id: formData.employee_id.trim() || null,
        manager_id: formData.manager_id || null,
        manager_employee_id: manager_employee_id || null,
        division: formData.division
      }

      const res = await updateEmployeeAction(editingEmployee.id, payload)
      if (!res.success) throw new Error(res.error)

      setMessage({ type: 'success', text: `Successfully updated ${formData.name}'s profile.` })
      setEditingEmployee(null)
      fetchEmployees()
      router.refresh()
    } catch (err) {
      console.error('Error updating employee:', err)
      setMessage({ type: 'error', text: getErrorMessage(err) || 'Failed to update profile.' })
    } finally {
      setActionLoading(false)
    }
  }

  // No deletion as requested

  // Modals state
  const [offboardTargetEmployee, setOffboardTargetEmployee] = useState<Employee | null>(null)
  const [bulkAssignTargetRep, setBulkAssignTargetRep] = useState<Employee | null>(null)

  // Offboard / Re-onboard Handler
  const handleConfirmToggleStatus = async (employee: Employee, targetRepIdOption: string) => {
    const targetStatus = employee.status === 'inactive' ? 'active' : 'inactive'
    const actionLabel = targetStatus === 'inactive' ? 'offboard' : 're-onboard'

    setActionLoading(true)
    setMessage(null)

    try {
      // 1. Offboard / Re-onboard employee
      const res = await toggleEmployeeStatusAction(employee.id, targetStatus)
      if (!res.success) throw new Error(res.error)

      // 2. Handle doctor bulk reassignment if offboarding
      let doctorMessage = ''
      if (targetStatus === 'inactive' && targetRepIdOption !== 'keep_old') {
        const { reassignAllDoctorsAction } = await import('@/app/dashboard/doctors/actions')
        const toRepId = targetRepIdOption === 'unassign' ? null : targetRepIdOption
        const reassignRes = await reassignAllDoctorsAction(employee.id, toRepId)
        if (reassignRes.success) {
          doctorMessage = targetRepIdOption === 'unassign'
            ? ' Doctors have been unassigned.'
            : ' Doctors were bulk-transferred to the selected representative.'
        }
      }

      setMessage({
        type: 'success',
        text: `Successfully ${targetStatus === 'inactive' ? 'offboarded' : 're-onboarded'} ${employee.name}.${doctorMessage}`
      })
      setOffboardTargetEmployee(null)
      fetchEmployees()
      router.refresh()
    } catch (err) {
      console.error(`Error during ${actionLabel}:`, err)
      setMessage({ type: 'error', text: getErrorMessage(err) || `Failed to ${actionLabel} employee.` })
    } finally {
      setActionLoading(false)
    }
  }

  // Bulk Assign Doctors Handler (Standalone assignment to new rep)
  const handleConfirmBulkAssignDoctors = async (sourceRepOption: string) => {
    if (!bulkAssignTargetRep) return
    setActionLoading(true)
    setMessage(null)

    try {
      const { bulkAssignDoctorsToRepAction } = await import('@/app/dashboard/doctors/actions')
      const sourceRepId = sourceRepOption === 'unassigned' ? null : sourceRepOption
      const res = await bulkAssignDoctorsToRepAction(sourceRepId, bulkAssignTargetRep.id)

      if (!res.success) throw new Error(res.error)

      setMessage({
        type: 'success',
        text: `Successfully bulk-assigned doctors to ${bulkAssignTargetRep.name}.`
      })
      setBulkAssignTargetRep(null)
      fetchEmployees()
      router.refresh()
    } catch (err) {
      console.error('Error bulk assigning doctors:', err)
      setMessage({ type: 'error', text: getErrorMessage(err) || 'Failed to bulk assign doctors.' })
    } finally {
      setActionLoading(false)
    }
  }

  // Export CSV Handler
  const handleExportCSV = () => {
    try {
      const headers = ['Employee ID', 'Name', 'Role', 'Email', 'Phone', 'Headquarters', 'Manager Name']
      const rows = filteredEmployees.map(emp => {
        const manager = employees.find(e => e.id === emp.manager_id)
        return [
          emp.employee_id || '',
          emp.name || '',
          emp.role || '',
          emp.email || '',
          emp.phone || '',
          emp.headquarters || emp.territory || '',
          manager ? manager.name : 'N/A'
        ]
      })

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
      ].join('\n')

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.setAttribute('href', url)
      link.setAttribute('download', `meu_amor_employees_${new Date().toISOString().split('T')[0]}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setMessage({ type: 'success', text: 'Database exported to CSV successfully!' })
    } catch {
      setMessage({ type: 'error', text: 'Failed to export CSV.' })
    }
  }

  const filteredEmployees = filterEmployees(employees, filters)
  const pager = usePagination(filteredEmployees, showAll ? Math.max(filteredEmployees.length, 1) : DEFAULT_PAGE_SIZE, [filters, showAll])

  // Metrics calculation
  const totalCount = employees.length
  const repCount = employees.filter(e => e.role === 'rep').length
  const managerCount = employees.filter(e => ['area_manager', 'division_manager'].includes(e.role)).length
  const adminCount = employees.filter(e => ['admin', 'ceo'].includes(e.role)).length

  // Potential Managers list
  const potentialManagers = employees

  return (
    <div style={{ padding: '0.75rem', fontFamily: 'inherit' }} className="employees-client-container">

      {/* ── HEADER SECTION ── */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        marginBottom: '1rem'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div>
            <h1 style={{ ...PAGE_TITLE_STYLE, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Users size={20} color="#3B6FFF" />
              Employees
            </h1>

          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              onClick={handleExportCSV}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                height: 40,
                padding: '0 0.9rem',
                borderRadius: '0.5rem',
                border: '1px solid #E2E8F0',
                background: '#fff',
                color: '#374151',
                fontSize: '0.8125rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#F9FAFB'}
              onMouseLeave={e => e.currentTarget.style.background = '#fff'}
            >
              <Download size={15} />
              Export CSV
            </button>

            <button
              onClick={() => setIsAddModalOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                height: 40,
                padding: '0 0.9rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: 'linear-gradient(135deg, #3B6FFF 0%, #6366F1 100%)',
                color: '#fff',
                fontSize: '0.8125rem',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(59,111,255,0.3)',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.filter = 'brightness(1.05)'}
              onMouseLeave={e => e.currentTarget.style.filter = 'none'}
            >
              <Plus size={16} strokeWidth={2.5} />
              Onboard Employee
            </button>
          </div>
        </div>
      </div>

      {/* ── FEEDBACK ALERTS ── */}
      {message && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '1rem 1.25rem',
          borderRadius: '1rem',
          marginBottom: '1.5rem',
          background: message.type === 'success' ? '#ECFDF5' : '#FEF2F2',
          border: message.type === 'success' ? '1px solid rgba(16,185,129,0.15)' : '1px solid rgba(239,68,68,0.15)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
        }}>
          {message.type === 'success' ? (
            <CheckCircle size={18} color="#10B981" />
          ) : (
            <AlertCircle size={18} color="#EF4444" />
          )}
          <span style={{
            fontSize: '0.8125rem',
            fontWeight: 700,
            color: message.type === 'success' ? '#065F46' : '#991B1B'
          }}>
            {message.text}
          </span>
        </div>
      )}

      {/* ── METRIC STATS GRID (Modular component) ── */}
      <EmployeesStats
        totalCount={totalCount}
        repCount={repCount}
        managerCount={managerCount}
        adminCount={adminCount}
      />

      {/* ── FILTER & SEARCH BAR ── */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
          <Search size={15} style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF' }} />
          <input
            type="search"
            aria-label="Search employees"
            placeholder="Name, ID, headquarters…"
            value={filters.search}
            onChange={(e) => setFilter('search', e.target.value)}
            style={{ ...FIELD_STYLE, paddingLeft: '2.2rem' }}
          />
        </div>
        <select aria-label="Role" value={filters.role} onChange={(e) => setFilter('role', e.target.value)} style={{ ...FIELD_STYLE, width: 'auto', cursor: 'pointer' }}>
          <option value="all">All roles</option>
          <option value="ceo">CEO</option>
          <option value="admin">HQ Admin</option>
          <option value="division_manager">Division Manager</option>
          <option value="area_manager">Area Manager</option>
          <option value="rep">Med Rep</option>
        </select>
        <select aria-label="Division" value={filters.division} onChange={(e) => setFilter('division', e.target.value)} style={{ ...FIELD_STYLE, width: 'auto', cursor: 'pointer' }}>
          <option value="all">All divisions</option>
          {employeeDivisions(employees).map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <select aria-label="Status" value={filters.status} onChange={(e) => setFilter('status', e.target.value as EmployeeFilters['status'])} style={{ ...FIELD_STYLE, width: 'auto', cursor: 'pointer' }}>
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Offboarded</option>
        </select>
        <PageSizeToggle all={showAll} onChange={setShowAll} />
        <button onClick={fetchEmployees} disabled={loading} aria-label="Refresh" style={{ ...ACTION_BUTTON_STYLE, width: 40, padding: 0 }}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} color="#6B7280" />
        </button>
      </div>

      {/* ── EMPLOYEES PORTFOLIO GRID (Modular component) ── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '2.5rem 1rem', background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem' }}>
          <RefreshCw size={20} className="animate-spin" color="#3B6FFF" style={{ margin: '0 auto 0.5rem' }} />
          <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#64748B', margin: 0 }}>Loading employees…</p>
        </div>
      ) : (
        <>
          <EmployeesTable
            employees={employees}
            rows={pager.pageItems}
            onEdit={(emp) => setEditingEmployee(emp)}
            onToggleStatus={(['ceo', 'admin'].includes(currentProfile.role)) ? (emp) => setOffboardTargetEmployee(emp) : undefined}
            onBulkAssignDoctors={(['ceo', 'admin'].includes(currentProfile.role)) ? (emp) => setBulkAssignTargetRep(emp) : undefined}
          />
          <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} label="Employees" />
        </>
      )}

      {/* ── ONBOARD EMPLOYEE MODAL (ADD) (Modular component) ── */}
      <EmployeeFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddEmployee}
        employee={null}
        potentialManagers={potentialManagers}
        actionLoading={actionLoading}
      />

      {/* ── EDIT EMPLOYEE MODAL (UPDATE) (Modular component) ── */}
      <EmployeeFormModal
        isOpen={!!editingEmployee}
        onClose={() => setEditingEmployee(null)}
        onSubmit={handleUpdateEmployee}
        employee={editingEmployee}
        potentialManagers={potentialManagers}
        actionLoading={actionLoading}
      />

      {/* ── OFFBOARD / RE-ONBOARD CONFIRMATION MODAL ── */}
      <OffboardConfirmModal
        isOpen={!!offboardTargetEmployee}
        employee={offboardTargetEmployee}
        allEmployees={employees}
        onClose={() => setOffboardTargetEmployee(null)}
        onConfirm={handleConfirmToggleStatus}
        loading={actionLoading}
      />

      {/* ── STANDALONE BULK ASSIGN DOCTORS MODAL ── */}
      <BulkAssignDoctorsModal
        isOpen={!!bulkAssignTargetRep}
        targetEmployee={bulkAssignTargetRep}
        allEmployees={employees}
        onClose={() => setBulkAssignTargetRep(null)}
        onConfirm={handleConfirmBulkAssignDoctors}
        loading={actionLoading}
      />

      {/* No delete modal as requested */}

      {/* ── KEYFRAME ANIMATIONS & RESPONSIVE CSS STYLES ── */}
      <style>{`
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
        
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        .employees-client-container {
          padding: 0.75rem !important;
          box-sizing: border-box !important;
          width: 100% !important;
        }
        
        @media (min-width: 768px) {
          .employees-client-container {
            padding: 1.5rem !important;
          }
        }
      `}</style>

    </div>
  )
}
