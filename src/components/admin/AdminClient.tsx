'use client'

import { useState, useTransition, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  revertDoctorCommitmentAction,
  reactivateDoctorAction,
  updateAnnouncementAction,
  toggleDivisionManagerReportsAction
} from '@/app/dashboard/admin/actions'
import { getTenantDivisions } from '@/lib/config/tenant'
import {
  Megaphone, Trophy, Trash2, Plus, Search, Calendar,
  CheckCircle2, ShieldAlert, AlertCircle, RefreshCw, X, Edit2,
  BarChart3, Loader2, UserCheck
} from 'lucide-react'
import { getErrorMessage } from '@/lib/utils'
import { getClassificationBadge } from '@/lib/doctorReasonChips'
import { PAGE_TITLE_STYLE, PAGE_SUBTITLE_STYLE } from '@/components/ui/PageHeader'
import { formatDoctorName } from '@/lib/doctorName'

interface Announcement {
  id: string
  title: string
  content: string
  priority: 'low' | 'normal' | 'high' | 'critical'
  category: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
  created_at: string
  expires_at: string | null
  is_active: number | boolean
  banner_type: string | null
  icon_type: string | null
  link_url: string | null
  link_text: string | null
  start_date: string | null
  display_priority: number
  target_role?: string | null
  target_division?: string | null
}

interface CommittedDoctor {
  id: string
  name: string
  specialty: string | null
  clinic_name: string | null
  city: string | null
  area: string | null
  converted_date: string | null
  classification?: string | null
}

interface InactiveDoctor {
  id: string
  name: string
  specialty: string | null
  clinic_name: string | null
  city: string | null
  area: string | null
  division: string | null
  classification?: string | null
  updated_at?: string | null
}

interface AdminClientProps {
  initialAnnouncements: Announcement[]
  initialCommittedDoctors: CommittedDoctor[]
  initialInactiveDoctors?: InactiveDoctor[]
  userRole: string
  initialDivisionReportsEnabled?: boolean
}

const PRIORITY_BADGES = {
  low: { label: 'Low', bg: '#E1F5FE', color: '#0288D1' },
  normal: { label: 'Normal', bg: '#E8F5E9', color: '#2E7D32' },
  high: { label: 'High', bg: '#FFF3E0', color: '#EF6C00' },
  critical: { label: 'Critical', bg: '#FFEBEE', color: '#C62828' }
}

export function AdminClient({
  initialAnnouncements,
  initialCommittedDoctors,
  initialInactiveDoctors = [],
  userRole,
  initialDivisionReportsEnabled = false
}: AdminClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Inactive Doctors Reactivation State
  const [inactiveDocs, setInactiveDocs] = useState<InactiveDoctor[]>(initialInactiveDoctors)
  const [inactiveSearch, setInactiveSearch] = useState('')
  const [reactivatingId, setReactivatingId] = useState<string | null>(null)
  const [confirmReactivateDoc, setConfirmReactivateDoc] = useState<InactiveDoctor | null>(null)
  const [inactivePage, setInactivePage] = useState(1)

  // Executive Reports Permission State
  const [divisionReportsEnabled, setDivisionReportsEnabled] = useState(initialDivisionReportsEnabled)
  const [isUpdatingConfig, setIsUpdatingConfig] = useState(false)

  const handleToggleDivisionReports = async () => {
    const nextVal = !divisionReportsEnabled
    setIsUpdatingConfig(true)
    try {
      const res = await toggleDivisionManagerReportsAction(nextVal)
      if (res.success) {
        setDivisionReportsEnabled(nextVal)
        setNotification({
          type: 'success',
          message: nextVal
            ? 'Executive Reports access enabled for Division Managers.'
            : 'Executive Reports access revoked for Division Managers (CEO only).'
        })
        setTimeout(() => setNotification(null), 3500)
        router.refresh()
      } else {
        setNotification({
          type: 'error',
          message: res.error || 'Failed to update system permission.'
        })
        setTimeout(() => setNotification(null), 4000)
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: getErrorMessage(err) || 'Network error updating system permission.'
      })
      setTimeout(() => setNotification(null), 4000)
    } finally {
      setIsUpdatingConfig(false)
    }
  }

  // Announcement Form State
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [announcementType, setAnnouncementType] = useState<'info' | 'incentive'>('info')
  const [expiresAt, setExpiresAt] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [announcementError, setAnnouncementError] = useState<string | null>(null)
  const [targetRole, setTargetRole] = useState('all')
  const [targetDivision, setTargetDivision] = useState('all')

  // Doctor Commitment Search & Select State
  const [docSearch, setDocSearch] = useState('')
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [confirmRevertDoc, setConfirmRevertDoc] = useState<CommittedDoctor | null>(null)
  
  // Notification banner state
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Autocomplete search results
  const searchResults = useMemo(() => {
    const query = docSearch.toLowerCase().trim()
    if (!query) return []
    return initialCommittedDoctors.filter(
      d => d.name.toLowerCase().includes(query) ||
           (d.specialty && d.specialty.toLowerCase().includes(query)) ||
           (d.clinic_name && d.clinic_name.toLowerCase().includes(query))
    ).slice(0, 5) // Limit to 5 results for clean dropdown
  }, [initialCommittedDoctors, docSearch])

  // Get selected doctor details
  const selectedDoctor = useMemo(() => {
    return initialCommittedDoctors.find(d => d.id === selectedDocId) || null
  }, [initialCommittedDoctors, selectedDocId])

  // Handlers
  const resetForm = () => {
    setTitle('')
    setContent('')
    setAnnouncementType('info')
    setExpiresAt('')
    setIsActive(true)
    setEditingId(null)
    setAnnouncementError(null)
    setTargetRole('all')
    setTargetDivision('all')
  }

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) {
      setAnnouncementError('Title and content are required.')
      return
    }

    setAnnouncementError(null)
    startTransition(async () => {
      let res
      
      const isIncentive = announcementType === 'incentive'
      const mappedBanner = isIncentive ? 'success_green' : 'info_blue'
      const mappedIcon = isIncentive ? 'gift' : 'info'
      const mappedPriority: 'low' | 'normal' | 'high' | 'critical' = isIncentive ? 'high' : 'normal'
      const mappedCategory: 'system' | 'maintenance' | 'feature' | 'general' = isIncentive ? 'feature' : 'general'
      const mappedDisplayPriority = isIncentive ? 10 : 0

      const announcementData = {
        title,
        content,
        priority: mappedPriority,
        category: mappedCategory,
        expires_at: expiresAt ? expiresAt : null,
        banner_type: mappedBanner,
        icon_type: mappedIcon,
        link_url: null,
        link_text: null,
        start_date: null,
        display_priority: mappedDisplayPriority,
        is_active: isActive,
        target_role: targetRole,
        target_division: targetDivision
      }

      if (editingId) {
        res = await updateAnnouncementAction(editingId, announcementData)
      } else {
        res = await createAnnouncementAction(announcementData)
      }

      if (res.success) {
        resetForm()
        setNotification({ type: 'success', message: editingId ? 'Announcement updated!' : 'Announcement published!' })
        setTimeout(() => setNotification(null), 3000)
        router.refresh()
      } else {
        setAnnouncementError(res.error || 'Failed to save announcement.')
      }
    })
  }

  const handleEditClick = (ann: Announcement) => {
    setTitle(ann.title)
    setContent(ann.content)
    setExpiresAt(ann.expires_at ? new Date(ann.expires_at).toISOString().slice(0, 16) : '')
    setIsActive(ann.is_active === 1 || ann.is_active === true)
    setTargetRole(ann.target_role || 'all')
    setTargetDivision(ann.target_division || 'all')
    
    const isGiftOrSuccess = ann.icon_type === 'gift' || ann.banner_type === 'success_green' || ann.priority === 'high'
    setAnnouncementType(isGiftOrSuccess ? 'incentive' : 'info')
    
    setEditingId(ann.id)
    
    // Scroll to form smoothly
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleCancelEdit = () => {
    resetForm()
  }

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm('Deactivate this announcement? It will be hidden from everyone.')) return
    
    startTransition(async () => {
      const res = await deleteAnnouncementAction(id)
      if (res.success) {
        setNotification({ type: 'success', message: 'Deactivated successfully.' })
        setTimeout(() => setNotification(null), 3000)
        router.refresh()
      } else {
        setNotification({ type: 'error', message: res.error || 'Failed to deactivate.' })
        setTimeout(() => setNotification(null), 4000)
      }
    })
  }

  const handleRevertCommitment = async (doc: CommittedDoctor) => {
    startTransition(async () => {
      const res = await revertDoctorCommitmentAction(doc.id)
      if (res.success) {
        setNotification({ type: 'success', message: `Reverted ${formatDoctorName(doc.name)}.` })
        setConfirmRevertDoc(null)
        setSelectedDocId(null)
        setDocSearch('')
        setTimeout(() => setNotification(null), 4000)
        router.refresh()
      } else {
        setNotification({ type: 'error', message: res.error || 'Failed to revert.' })
        setConfirmRevertDoc(null)
        setTimeout(() => setNotification(null), 4000)
      }
    })
  }

  const handleReactivateDoctor = async (doc: InactiveDoctor) => {
    setReactivatingId(doc.id)
    try {
      const res = await reactivateDoctorAction(doc.id)
      if (res.success) {
        setInactiveDocs(prev => prev.filter(d => d.id !== doc.id))
        setNotification({ type: 'success', message: `✓ Activated ${formatDoctorName(doc.name)} successfully.` })
        setConfirmReactivateDoc(null)
        setTimeout(() => setNotification(null), 4000)
        router.refresh()
      } else {
        setNotification({ type: 'error', message: res.error || 'Failed to reactivate.' })
        setTimeout(() => setNotification(null), 4000)
      }
    } catch (err) {
      setNotification({ type: 'error', message: getErrorMessage(err) || 'Error reactivating doctor.' })
      setTimeout(() => setNotification(null), 4000)
    } finally {
      setReactivatingId(null)
    }
  }

  const filteredInactiveDocs = useMemo(() => {
    const q = inactiveSearch.toLowerCase().trim()
    if (!q) return inactiveDocs
    return inactiveDocs.filter(d =>
      d.name.toLowerCase().includes(q) ||
      (d.clinic_name && d.clinic_name.toLowerCase().includes(q)) ||
      (d.area && d.area.toLowerCase().includes(q)) ||
      (d.city && d.city.toLowerCase().includes(q)) ||
      (d.division && d.division.toLowerCase().includes(q))
    )
  }, [inactiveDocs, inactiveSearch])

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={PAGE_TITLE_STYLE}>
            Admin Console
          </h1>
          <p style={PAGE_SUBTITLE_STYLE}>
            Manage announcements and doctor commitments.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.4rem 0.75rem', borderRadius: '10px',
            background: 'rgba(59, 111, 255, 0.08)', border: '1px solid rgba(59, 111, 255, 0.15)',
            color: '#3B6FFF', fontSize: '0.7rem', fontWeight: 800
          }}>
            <ShieldAlert size={12} />
            {userRole.toUpperCase()}
          </div>
        </div>
      </div>

      {/* Global Notification Banner */}
      {notification && (
        <div style={{
          padding: '0.875rem 1.25rem', borderRadius: '1rem',
          background: notification.type === 'success' ? '#ECFDF5' : '#FEF2F2',
          border: `1.5px solid ${notification.type === 'success' ? '#10B981' : '#EF4444'}`,
          color: notification.type === 'success' ? '#065F46' : '#991B1B',
          fontSize: '0.8125rem', fontWeight: 700,
          display: 'flex', alignItems: 'center', gap: '0.5rem',
        }}>
          {notification.type === 'success' ? <CheckCircle2 size={16} color="#10B981" /> : <AlertCircle size={16} color="#EF4444" />}
          {notification.message}
        </div>
      )}

      {/* SECTION: SYSTEM PERMISSIONS & EXECUTIVE CAPABILITIES */}
      <section style={{
        background: '#fff', padding: '1.25rem', borderRadius: '1.5rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.015)', border: '1px solid rgba(0,0,0,0.05)',
        display: 'flex', flexDirection: 'column', gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: 'rgba(59, 111, 255, 0.08)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#3B6FFF'
            }}>
              <BarChart3 size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                System Permissions & Role Capabilities
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, margin: '2px 0 0 0' }}>
                Dynamically configure executive report visibility across management tiers without redeploying code.
              </p>
            </div>
          </div>
        </div>

        {/* Setting Row */}
        <div style={{
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '1rem',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A' }}>
                Executive Reports for Division Managers
              </span>
              <span style={{
                fontSize: '0.625rem',
                fontWeight: 800,
                padding: '2px 6px',
                borderRadius: '999px',
                background: divisionReportsEnabled ? '#DCFCE7' : '#F1F5F9',
                color: divisionReportsEnabled ? '#166534' : '#64748B',
                border: divisionReportsEnabled ? '1px solid #BBF7D0' : '1px solid #CBD5E1'
              }}>
                {divisionReportsEnabled ? 'ACTIVE / ALLOWED' : 'CEO ONLY'}
              </span>
            </div>
            <p style={{ fontSize: '0.75rem', color: '#64748B', margin: '4px 0 0 0', lineHeight: 1.45, fontWeight: 500 }}>
              When enabled, Division Managers can view Executive Reports (Work details, Missing Birthday & Anniversary) filtered for their assigned division. When disabled, only the CEO has access.
            </p>
          </div>

          <button
            type="button"
            disabled={isUpdatingConfig}
            onClick={handleToggleDivisionReports}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.625rem 1.25rem',
              borderRadius: '0.75rem',
              border: divisionReportsEnabled ? '1.5px solid #16A34A' : '1.5px solid #CBD5E1',
              background: divisionReportsEnabled ? '#16A34A' : '#fff',
              color: divisionReportsEnabled ? '#fff' : '#0F172A',
              fontWeight: 800,
              fontSize: '0.8125rem',
              cursor: isUpdatingConfig ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: divisionReportsEnabled ? '0 2px 8px rgba(22, 163, 74, 0.25)' : 'none'
            }}
          >
            {isUpdatingConfig ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Updating...</span>
              </>
            ) : divisionReportsEnabled ? (
              <>
                <CheckCircle2 size={15} />
                <span>Access Enabled</span>
              </>
            ) : (
              <>
                <span>Enable Access</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* SECTION 1: ANNOUNCEMENTS */}
      <section style={{
        background: '#fff', padding: '1.25rem', borderRadius: '1.5rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.015)', border: '1px solid rgba(0,0,0,0.05)',
        display: 'flex', flexDirection: 'column', gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Megaphone size={16} color="#3B6FFF" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
            {editingId ? 'Edit Announcement' : 'Announcements'}
          </h2>
        </div>

        <form onSubmit={handleSaveAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {announcementError && (
            <div style={{ color: '#DC2626', background: '#FEF2F2', padding: '0.6rem 0.875rem', borderRadius: '0.75rem', fontSize: '0.75rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertCircle size={12} /> {announcementError}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Short title"
              required
              style={{
                padding: '0.625rem 0.875rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                fontSize: '0.8125rem', fontWeight: 600, outline: 'none', background: '#F8FAFC'
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Content</label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Announcement details..."
              required
              rows={3}
              style={{
                padding: '0.625rem 0.875rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                fontSize: '0.8125rem', fontWeight: 600, outline: 'none', background: '#F8FAFC',
                resize: 'none', fontFamily: 'inherit'
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Announcement Type</label>
              <select
                value={announcementType}
                onChange={e => setAnnouncementType(e.target.value as 'info' | 'incentive')}
                style={{
                  padding: '0.625rem 0.875rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                  fontSize: '0.8125rem', fontWeight: 700, outline: 'none', background: '#F8FAFC'
                }}
              >
                <option value="info">General Info</option>
                <option value="incentive">Incentive / Celebration</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Target Audience</label>
              <select
                value={targetRole}
                onChange={e => setTargetRole(e.target.value)}
                style={{
                  padding: '0.625rem 0.875rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                  fontSize: '0.8125rem', fontWeight: 700, outline: 'none', background: '#F8FAFC'
                }}
              >
                <option value="all">All Users</option>
                <option value="rep">Representatives Only</option>
                <option value="area_manager">Area Managers Only</option>
                <option value="division_manager">Division Managers Only</option>
                <option value="manager">All Managers (AM + DM)</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Target Division</label>
              <select
                value={targetDivision}
                onChange={e => setTargetDivision(e.target.value)}
                style={{
                  padding: '0.625rem 0.875rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                  fontSize: '0.8125rem', fontWeight: 700, outline: 'none', background: '#F8FAFC'
                }}
              >
                <option value="all">All Divisions</option>
                {getTenantDivisions().map(d => (
                  <option key={d} value={d}>{d} Division</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <label style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>End Date (Optional Expiry)</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={14} color="#64748B" style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={e => setExpiresAt(e.target.value)}
                  style={{
                    width: '100%', padding: '0.625rem 0.875rem 0.625rem 2.25rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                    fontSize: '0.8125rem', fontWeight: 600, outline: 'none', background: '#F8FAFC', color: '#0F172A'
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '0.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', userSelect: 'none' }}>
              <div style={{
                width: '40px', height: '22px', borderRadius: '11px',
                background: isActive ? '#0A2540' : '#E2E8F0',
                position: 'relative', transition: 'background 0.2s',
                padding: '2px'
              }} onClick={() => setIsActive(!isActive)}>
                <div style={{
                  width: '18px', height: '18px', borderRadius: '50%',
                  background: '#fff', position: 'absolute',
                  left: isActive ? '20px' : '2px', top: '2px',
                  transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.15)'
                }} />
              </div>
              <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A' }}>Active</span>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button
              type="submit"
              disabled={isPending}
              style={{
                flex: 1, padding: '0.75rem', borderRadius: '0.75rem', border: 'none',
                background: 'linear-gradient(135deg, #3B6FFF 0%, #1E4FF0 100%)',
                color: '#fff', fontWeight: 800, fontSize: '0.8125rem', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                boxShadow: '0 4px 15px rgba(59, 111, 255, 0.2)', opacity: isPending ? 0.7 : 1,
                transition: 'all 0.2s'
              }}
            >
              {editingId ? <CheckCircle2 size={14} /> : <Plus size={14} />}
              {isPending ? 'Saving...' : editingId ? 'Save Changes' : 'Publish'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                style={{
                  padding: '0.75rem 1.25rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                  background: '#fff', color: '#64748B', fontWeight: 800, fontSize: '0.8125rem', cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* List of announcements */}
        {initialAnnouncements.length > 0 && (
          <div style={{ marginTop: '1rem', borderTop: '1px solid #F1F5F9', paddingTop: '1rem' }}>
            <h3 style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.75rem', margin: 0 }}>
              All Announcements
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {initialAnnouncements.map(ann => {
                const isActive = ann.is_active === 1 || ann.is_active === true
                const isExpired = ann.expires_at ? new Date(ann.expires_at) < new Date() : false
                
                let statusLabel = 'Active'
                let statusColor = '#2E7D32'
                let statusBg = '#E8F5E9'
                
                if (!isActive) {
                  statusLabel = 'Inactive'
                  statusColor = '#64748B'
                  statusBg = '#F1F5F9'
                } else if (isExpired) {
                  statusLabel = 'Expired'
                  statusColor = '#EF6C00'
                  statusBg = '#FFF3E0'
                }

                return (
                  <div key={ann.id} style={{
                    padding: '0.75rem 1rem', borderRadius: '0.75rem', border: `1px solid ${isActive ? '#E2E8F0' : '#E2E8F0'}`,
                    background: isActive ? '#fff' : '#F8FAFC',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem',
                    opacity: isActive ? 1 : 0.75
                  }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.15rem' }}>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 800, color: isActive ? '#0F172A' : '#64748B' }}>{ann.title}</span>
                        <span style={{
                          fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.3rem', borderRadius: '4px',
                          background: PRIORITY_BADGES[ann.priority]?.bg || '#E1F5FE', color: PRIORITY_BADGES[ann.priority]?.color || '#0288D1'
                        }}>
                          {PRIORITY_BADGES[ann.priority]?.label || ann.priority}
                        </span>
                        <span style={{
                          fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.3rem', borderRadius: '4px',
                          background: statusBg, color: statusColor
                        }}>
                          {statusLabel}
                        </span>
                        {ann.display_priority > 0 && (
                          <span style={{
                            fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.3rem', borderRadius: '4px',
                            background: '#F3E5F5', color: '#7B1FA2'
                          }}>
                            Prio: {ann.display_priority}
                          </span>
                        )}
                        {ann.target_role && ann.target_role !== 'all' && (
                          <span style={{
                            fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.3rem', borderRadius: '4px',
                            background: '#ECEFF1', color: '#37474F'
                          }}>
                            Target: {ann.target_role.replace('_', ' ').toUpperCase()}
                          </span>
                        )}
                        {ann.target_division && ann.target_division !== 'all' && (
                          <span style={{
                            fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.3rem', borderRadius: '4px',
                            background: '#E0F7FA', color: '#006064'
                          }}>
                            Division: {ann.target_division.toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {ann.content}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      <button
                        onClick={() => handleEditClick(ann)}
                        style={{
                          background: 'none', border: 'none', color: '#3B6FFF', cursor: 'pointer', padding: '0.25rem'
                        }}
                        title="Edit Announcement"
                      >
                        <Edit2 size={14} />
                      </button>
                      {isActive && (
                        <button
                          onClick={() => handleDeleteAnnouncement(ann.id)}
                          disabled={isPending}
                          style={{
                            background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '0.25rem'
                          }}
                          title="Deactivate Announcement"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: DOCTOR COMMITMENTS */}
      <section style={{
        background: '#fff', padding: '1.25rem', borderRadius: '1.5rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.015)', border: '1px solid rgba(0,0,0,0.05)',
        display: 'flex', flexDirection: 'column', gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Trophy size={16} color="#D97706" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
            Doctor Commitments
          </h2>
        </div>

        {/* Search Bar with Autocomplete dropdown */}
        <div style={{ position: 'relative', width: '100%' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={docSearch}
              onChange={e => {
                setDocSearch(e.target.value)
                if (!e.target.value) setSelectedDocId(null)
              }}
              placeholder="Search committed doctors..."
              style={{
                width: '100%', padding: '0.625rem 0.625rem 0.625rem 2.25rem',
                borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                fontSize: '0.8125rem', fontWeight: 600, outline: 'none'
              }}
            />
            {docSearch && (
              <button
                onClick={() => {
                  setDocSearch('')
                  setSelectedDocId(null)
                }}
                style={{
                  position: 'absolute', right: '0.875rem', top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 0
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {searchResults.length > 0 && !selectedDocId && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
              background: '#fff', border: '1px solid #E2E8F0', borderRadius: '0.75rem',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)', marginTop: '0.35rem', overflow: 'hidden'
            }}>
              {searchResults.map(doc => (
                <div
                  key={doc.id}
                  onClick={() => {
                    setSelectedDocId(doc.id)
                    setDocSearch(doc.name)
                  }}
                  style={{
                    padding: '0.75rem 1rem', cursor: 'pointer', fontSize: '0.8125rem',
                    borderBottom: '1px solid #F1F5F9', transition: 'background 0.2s',
                    textAlign: 'left'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}
                >
                  <div style={{ fontWeight: 800, color: '#0F172A' }}>{formatDoctorName(doc.name)}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                    {doc.specialty || 'General Practitioner'} · {doc.clinic_name || 'No Clinic'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Selected Doctor Card */}
        {selectedDoctor ? (
          <div
            style={{
              padding: '1.25rem', borderRadius: '1.25rem', border: '1.5px solid #FFF3C4',
              background: 'linear-gradient(135deg, #fff 0%, #FFFDF5 100%)',
              boxShadow: '0 4px 15px rgba(217, 119, 6, 0.03)',
              display: 'flex', flexDirection: 'column', gap: '0.75rem',
              position: 'relative', overflow: 'hidden'
            }}
          >
            {/* Background trophy glow */}
            <div style={{ position: 'absolute', right: '-10px', top: '-10px', opacity: 0.05, transform: 'rotate(15deg)' }}>
              <Trophy size={80} color="#D97706" />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.25rem' }}>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                  {selectedDoctor.name}
                </h3>
                <span style={{
                  fontSize: '0.5625rem', fontWeight: 800, padding: '0.1rem 0.35rem', borderRadius: '4px',
                  background: '#FFF3E0', color: '#D97706', border: '1px solid #FFE0B2'
                }}>
                  {getClassificationBadge(selectedDoctor.classification).label}
                </span>
              </div>

              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.125rem' }}>
                {selectedDoctor.specialty || 'General Practitioner'}
              </div>

              <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 500 }}>
                {selectedDoctor.clinic_name || 'No Clinic'} · {selectedDoctor.area || selectedDoctor.city || 'No Area'}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', borderTop: '1px solid #FFF8E1', paddingTop: '0.75rem', marginTop: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.6875rem', color: '#D97706', fontWeight: 700 }}>
                <Calendar size={12} />
                Committed: {selectedDoctor.converted_date ? formatDate(selectedDoctor.converted_date) : 'Unknown Date'}
              </div>

              <button
                onClick={() => setConfirmRevertDoc(selectedDoctor)}
                disabled={isPending}
                style={{
                  width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: 'none',
                  background: '#FFF3E0', color: '#D97706', fontWeight: 800, fontSize: '0.75rem',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                  transition: 'all 0.2s', marginTop: '0.25rem'
                }}
              >
                <RefreshCw size={12} />
                Revert Commitment
              </button>
            </div>
          </div>
        ) : (
          docSearch && !searchResults.length && (
            <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.8125rem' }}>
              No committed doctors found for &quot;{docSearch}&quot;
            </div>
          )
        )}
      </section>

      {/* SECTION 3: DEACTIVATED DOCTORS (REACTIVATION) */}
      <section style={{
        background: '#fff', padding: '1.25rem', borderRadius: '1.5rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.015)', border: '1px solid rgba(0,0,0,0.05)',
        display: 'flex', flexDirection: 'column', gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <UserCheck size={16} color="#16A34A" />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
              Deactivated Doctors
            </h2>
            <span style={{
              fontSize: '0.6875rem', fontWeight: 800, padding: '2px 8px', borderRadius: '999px',
              background: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA'
            }}>
              {inactiveDocs.length} Deactivated
            </span>
          </div>
          <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600 }}>
            Reactivate doctors to make them visible and visitable in rosters
          </span>
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative', width: '100%' }}>
          <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={inactiveSearch}
            onChange={e => {
              setInactiveSearch(e.target.value)
              setInactivePage(1)
            }}
            placeholder="Search by doctor name, clinic, city, division..."
            style={{
              width: '100%', padding: '0.625rem 0.625rem 0.625rem 2.25rem',
              borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
              fontSize: '0.8125rem', fontWeight: 600, outline: 'none'
            }}
          />
          {inactiveSearch && (
            <button
              onClick={() => {
                setInactiveSearch('')
                setInactivePage(1)
              }}
              style={{
                position: 'absolute', right: '0.875rem', top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 0
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Doctor List */}
        {filteredInactiveDocs.length === 0 ? (
          <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.8125rem', background: '#F8FAFC', borderRadius: '0.75rem' }}>
            {inactiveSearch ? `No inactive doctors match "${inactiveSearch}"` : 'No deactivated doctors in the database.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {filteredInactiveDocs.slice((inactivePage - 1) * 10, inactivePage * 10).map(doc => {
              const isWorking = reactivatingId === doc.id
              return (
                <div
                  key={doc.id}
                  style={{
                    padding: '0.875rem 1rem',
                    borderRadius: '0.75rem',
                    border: '1px solid #E2E8F0',
                    background: '#FAFAFA',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#0F172A' }}>
                        {formatDoctorName(doc.name)}
                      </span>
                      {doc.division && (
                        <span style={{
                          fontSize: '0.625rem', fontWeight: 800, padding: '1px 6px', borderRadius: '4px',
                          background: '#E0F2FE', color: '#0369A1'
                        }}>
                          {doc.division.toUpperCase()}
                        </span>
                      )}
                      {doc.classification && (
                        <span style={{
                          fontSize: '0.625rem', fontWeight: 800, padding: '1px 6px', borderRadius: '4px',
                          background: '#F1F5F9', color: '#475569'
                        }}>
                          {doc.classification.replace('_', ' ').toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 500 }}>
                      {doc.specialty || 'General'} · {doc.clinic_name || 'No clinic'} · {doc.area || doc.city || 'No area'}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => setConfirmReactivateDoc(doc)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.5rem 1rem',
                      borderRadius: '0.5rem',
                      border: '1px solid #16A34A',
                      background: '#16A34A',
                      color: '#fff',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: isWorking ? 'not-allowed' : 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      boxShadow: '0 1px 3px rgba(22, 163, 74, 0.2)'
                    }}
                  >
                    {isWorking ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        <span>Activating...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={13} />
                        <span>Activate Doctor</span>
                      </>
                    )}
                  </button>
                </div>
              )
            })}

            {/* Pagination Controls (Strict 10 Max rule) */}
            {filteredInactiveDocs.length > 10 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.75rem', borderTop: '1px solid #F1F5F9' }}>
                <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600 }}>
                  Showing {((inactivePage - 1) * 10) + 1} to {Math.min(inactivePage * 10, filteredInactiveDocs.length)} of {filteredInactiveDocs.length}
                </span>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    disabled={inactivePage <= 1}
                    onClick={() => setInactivePage(p => p - 1)}
                    style={{
                      padding: '0.35rem 0.75rem', borderRadius: '0.375rem', border: '1px solid #CBD5E1',
                      background: '#fff', color: '#0F172A', fontSize: '0.75rem', fontWeight: 600,
                      cursor: inactivePage <= 1 ? 'not-allowed' : 'pointer', opacity: inactivePage <= 1 ? 0.5 : 1
                    }}
                  >
                    Previous
                  </button>
                  <button
                    disabled={inactivePage * 10 >= filteredInactiveDocs.length}
                    onClick={() => setInactivePage(p => p + 1)}
                    style={{
                      padding: '0.35rem 0.75rem', borderRadius: '0.375rem', border: '1px solid #CBD5E1',
                      background: '#fff', color: '#0F172A', fontSize: '0.75rem', fontWeight: 600,
                      cursor: inactivePage * 10 >= filteredInactiveDocs.length ? 'not-allowed' : 'pointer',
                      opacity: inactivePage * 10 >= filteredInactiveDocs.length ? 0.5 : 1
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Reactivate Confirmation Modal */}
      {confirmReactivateDoc && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 11000,
          background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }} onClick={() => setConfirmReactivateDoc(null)}>
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '380px', background: '#fff', borderRadius: '1.25rem',
              padding: '1.5rem', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              display: 'flex', flexDirection: 'column', gap: '1rem'
            }}
          >
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '8px', background: '#DCFCE7',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                <CheckCircle2 size={18} color="#16A34A" />
              </div>
              <div>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                  Reactivate Doctor?
                </h3>
                <p style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600, margin: '0.25rem 0 0 0', lineHeight: 1.4 }}>
                  Restore <strong>{formatDoctorName(confirmReactivateDoc.name)}</strong> to the active doctor roster? They will immediately appear in doctor pools, daily planning, and visit logging.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
              <button
                onClick={() => setConfirmReactivateDoc(null)}
                style={{
                  flex: 1, padding: '0.625rem', borderRadius: '0.75rem', border: '1.5px solid #E2E8F0',
                  background: '#fff', color: '#64748B', fontWeight: 800, fontSize: '0.8125rem', cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleReactivateDoctor(confirmReactivateDoc)}
                disabled={Boolean(reactivatingId)}
                style={{
                  flex: 1, padding: '0.625rem', borderRadius: '0.75rem', border: 'none',
                  background: '#16A34A', color: '#fff', fontWeight: 800, fontSize: '0.8125rem', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                }}
              >
                {reactivatingId === confirmReactivateDoc.id ? 'Activating...' : 'Yes, Activate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
