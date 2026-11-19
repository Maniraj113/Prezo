// src/components/command-center/CommandCenterClient.tsx
// Home doctor pool / team table. Every filter, search, sort and page is in the URL and
// the server returns only the visible rows (app_doctor_page / app_team_roster).
'use client'

import React, { useEffect, useState, useTransition, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  CommandCenterData,
  MeetingDoctorRecord,
  HomeParams,
} from '@/services/commandCenterService'
import { defaultHomeSort } from '@/lib/homeSort'
import { currentMonthKeyIST } from '@/lib/dates'
import { ManagerHqPanel, useManagerHq } from '@/components/dashboard/ManagerHqPanel'
import { Search, CheckCircle2 } from 'lucide-react'
import dynamic from 'next/dynamic'

const BulkDoctorImportModal = dynamic(
  () => import('@/components/doctors/BulkDoctorImportModal').then(m => m.BulkDoctorImportModal),
  { ssr: false }
)
const DoctorDetailsModal = dynamic(
  () => import('@/components/doctors/DoctorDetailsModal').then(m => m.DoctorDetailsModal),
  { ssr: false }
)
const LogVisitModal = dynamic(
  () => import('@/components/visits/LogVisitModal').then(m => m.LogVisitModal),
  { ssr: false }
)
import { Doctor, DoctorClassification } from '@/types/database'
import { getDailyVisitTarget } from '@/lib/config/tenant'
import { CommandCenterHeader } from './CommandCenterHeader'
import { CommandCenterFilterBar } from './CommandCenterFilterBar'
import { CommandCenterRepTable } from './CommandCenterRepTable'
import { CommandCenterRepCards } from './CommandCenterRepCards'
import { CommandCenterDoctorTable } from './CommandCenterDoctorTable'
import { CommandCenterDoctorCards } from './CommandCenterDoctorCards'
import { CommandCenterDatesModal } from './CommandCenterDatesModal'
import { Pagination } from '@/components/ui/Pagination'
import { LoadingOverlay } from '@/components/ui/LoadingOverlay'
import { exportHomeAction, homeBriefAction } from '@/app/dashboard/homeActions'
import type { UserRole } from '@/types/database'

interface Props {
  data: CommandCenterData
  userRole: string
  userProfileId?: string
  userDivision?: string
  userName?: string
  /** Optional card rendered under Today's Mission (Home visit-rule card) */
  cadenceSlot?: React.ReactNode
  /** Route this view lives on ('/dashboard' or '/dashboard/command-center') */
  basePath?: string
  /** Rep drill-down (from the CEO Command Center): this rep stays selected */
  focusRepId?: string
  /** One-rep view opened from the CEO Command Center: "Back" returns here */
  backHref?: string
}

const MISSION_CUTOFF_LABEL = '11 pm'

/** URL query for Home params (defaults are left out so links stay short) */
function toQuery(p: HomeParams, extra: Record<string, string | undefined> = {}, defaultSort: HomeParams['sort'] = 'never_desc'): string {
  const q = new URLSearchParams()
  q.set('month', p.month)
  if (p.div !== 'ALL') q.set('div', p.div)
  if (p.mgr !== 'ALL') q.set('mgr', p.mgr)
  if (p.rep !== 'ALL') q.set('rep', p.rep)
  if (p.cls !== 'ALL') q.set('cls', p.cls)
  if (p.status !== 'ALL') q.set('status', p.status)
  if (p.q) q.set('q', p.q)
  if (p.sort !== defaultSort) q.set('sort', p.sort)
  if (p.page > 1) q.set('page', String(p.page))
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v)
  return q.toString()
}

export function CommandCenterClient({ data, userRole, userProfileId, userName, cadenceSlot, basePath = '/dashboard', focusRepId, backHref }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const p = data.params

  // Every change goes through the URL: the server answers with the new page.
  const navigate = (patch: Partial<HomeParams>) => {
    const next: HomeParams = { ...p, ...patch, page: patch.page ?? 1 }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('app:navigation-start'))
    startTransition(() => {
      router.push(`${basePath}?${toQuery(next, { ...(focusRepId ? { rep: focusRepId } : {}), ...(backHref && backHref.includes('division=') ? { division: backHref.split('division=')[1] } : {}) }, defaultHomeSort(userRole, Boolean(focusRepId)))}`, { scroll: false })
    })
  }

  // Area manager rows open their visits headquarters wise (what the CEO sees); reps open their doctors and visit dates
  const monthKey = /^\d{4}-\d{2}$/.test(p.month) ? p.month : currentMonthKeyIST()
  const hq = useManagerHq(monthKey)
  const selectTeamRow = (repId: string) => {
    const row = data.team.rows.find(r => r.repId === repId)
    if (row?.role === 'area_manager') hq.toggle(repId)
    else navigate({ rep: repId, q: '' })
  }
  const renderHqPanel = (managerId: string) => (
    <ManagerHqPanel state={hq.stateFor(managerId)} repHref={rid => `/dashboard/command-center?month=${monthKey}&rep=${rid}`} />
  )

  // Search: typed locally, sent to the server after a short pause
  const [searchText, setSearchText] = useState(p.q)
  const lastPushedSearch = useRef(p.q)

  useEffect(() => {
    // Keep the box in step with the URL (e.g. opening a rep clears the team search or external filter reset)
    // NEVER overwrite while user is actively typing an in-flight search.
    if (p.q !== lastPushedSearch.current) {
      lastPushedSearch.current = p.q
      setSearchText(p.q)
    }
  }, [p.q])

  useEffect(() => {
    if (searchText === p.q) return
    const t = setTimeout(() => {
      lastPushedSearch.current = searchText
      navigate({ q: searchText })
    }, 450)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate is rebuilt every render
  }, [searchText])

  const selectedRep = focusRepId ?? p.rep
  const isViewingRepsList = data.view === 'team'
  const dailyVisitTarget = getDailyVisitTarget()
  const todayVisitsCount = data.summary.todayVisits
  const remainingTodayVisits = Math.max(0, dailyVisitTarget - todayVisitsCount)
  const totalItemsCount = isViewingRepsList ? data.team.total : data.doctors.total

  // Modals & Feedback
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [datesModalInfo, setDatesModalInfo] = useState<{ doctorName: string; dates: string[] } | null>(null)
  const [selectedDoctorForModal, setSelectedDoctorForModal] = useState<Doctor | null>(null)
  const [selectedDoctorForLog, setSelectedDoctorForLog] = useState<Doctor | null>(null)
  const [localDoctorRows, setLocalDoctorRows] = useState<MeetingDoctorRecord[]>(data.doctors.rows)
  useEffect(() => {
    setLocalDoctorRows(data.doctors.rows)
  }, [data.doctors.rows])
  const showToast = (msg: string, ms = 3000) => { setToastMessage(msg); setTimeout(() => setToastMessage(null), ms) }

  const rawParams = (): Record<string, string> => Object.fromEntries(new URLSearchParams(toQuery(p, {}, defaultHomeSort(userRole, Boolean(focusRepId)))).entries())

  // ── EXPORT: all rows for the current filters, fetched only on click ──
  const handleExportExcel = async () => {
    const res = await exportHomeAction(rawParams(), focusRepId ?? null)
    if (!res.success) { showToast(`Export failed: ${res.error}`, 4000); return }
    const cell = (v: string | number) => typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`
    const csvContent = '﻿' + [res.headers.map(cell).join(','), ...res.rows.map(r => r.map(cell).join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.setAttribute('download', res.kind === 'team' ? `MeuAmor_Monthly_Report_${p.month}_${p.div}.csv` : `MeuAmor_Monthly_Doctor_Report_${p.month}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`✓ Downloaded ${res.rows.length} rows`)
  }

  // ── 1-CLICK DAILY WHATSAPP REPORT TO MANAGER ──
  const handleCopyWhatsApp = async () => {
    const res = await homeBriefAction(rawParams(), focusRepId ?? null)
    if (!res.success) { showToast(`Report failed: ${res.error}`, 4000); return }
    const repName = data.availableReps.find(r => r.id === selectedRep)?.name || userName || (data.availableReps[0]?.name || 'Field Representative')
    const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    const text = `Date: ${todayStr}
Name: ${repName}
No of visits: ${res.visits}
No of focus doctor visits: ${res.committedVisits}`
    navigator.clipboard.writeText(text).then(() => showToast('✓ Daily report copied! Ready to paste and send to Manager.', 3500))
  }

  const doctorOf = (doc: MeetingDoctorRecord): Doctor => doc.doctor

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', maxWidth: '100%', overflowX: 'hidden' }}>
      <style>{`
        .command-center-table-row:hover {
          background-color: #F1F5F9 !important;
        }
        @media (max-width: 640px) {
          .cc-kpi-grid {
            grid-template-columns: 1fr !important;
          }
          .cc-desktop-table {
            display: none !important;
          }
          .cc-mobile-cards {
            display: flex !important;
          }
        }
        @media (min-width: 641px) {
          .cc-desktop-table {
            display: block !important;
          }
          .cc-mobile-cards {
            display: none !important;
          }
        }
      `}</style>

      {/* ── TOP HEADER (CLEAN & FLUFF-FREE) ── */}
      <CommandCenterHeader
        data={data}
        userRole={userRole}
        userName={userName}
        selectedRep={selectedRep}
        singleRepView={Boolean(backHref)}
        onOpenBulkImport={() => setIsBulkImportOpen(true)}
        onCopyBrief={handleCopyWhatsApp}
        onExportExcel={handleExportExcel}
      />

      <LoadingOverlay show={isPending} />

      {/* Toast Feedback */}
      {toastMessage && (
        <div style={{
          background: '#0F172A',
          color: '#fff',
          padding: '0.625rem 1rem',
          borderRadius: '0.5rem',
          fontSize: '0.75rem',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
        }}>
          <CheckCircle2 size={16} color="#4ADE80" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ── TODAY'S MISSION CARD (H-01 & H-02) ── */}
      {(() => {
        const isSingleRepView = userRole === 'rep' || selectedRep !== 'ALL'
        if (!isSingleRepView) return null

        const progressRingPct = Math.min(100, Math.round((todayVisitsCount / dailyVisitTarget) * 100))

        return (
          <div style={{
            background: '#FFFFFF',
            borderRadius: '0.875rem',
            padding: '0.875rem 1.125rem',
            border: '1.5px solid #E2E8F0',
            boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase', color: '#2563EB', letterSpacing: '0.04em' }}>
                Today&apos;s Mission
              </div>
              <div style={{ fontSize: '1.0625rem', fontWeight: 900, color: '#0F172A', marginTop: '0.15rem', letterSpacing: '-0.01em' }}>
                {remainingTodayVisits > 0
                  ? `${remainingTodayVisits} more visits by ${MISSION_CUTOFF_LABEL}`
                  : 'Daily target achieved! 🎯'}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>
                {todayVisitsCount} completed · Target: {dailyVisitTarget} visits today
              </div>
            </div>

            {/* Ring: today's visits against the daily target */}
            <div style={{ display: 'flex', gap: '0.875rem', flexShrink: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="56" height="56" viewBox="0 0 56 56" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="28" cy="28" r="23" stroke="#F1F5F9" strokeWidth="5" fill="none" />
                <circle
                  cx="28"
                  cy="28"
                  r="23"
                  stroke={todayVisitsCount >= dailyVisitTarget ? '#10B981' : '#2563EB'}
                  strokeWidth="5"
                  fill="none"
                  strokeDasharray={2 * Math.PI * 23}
                  strokeDashoffset={2 * Math.PI * 23 * (1 - progressRingPct / 100)}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 0.4s ease' }}
                />
              </svg>
              <div style={{ position: 'absolute', fontSize: '0.75rem', fontWeight: 900, color: '#0F172A' }}>
                {todayVisitsCount}/{dailyVisitTarget}
              </div>
            </div>
            <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#64748B' }}>Visits today</span>
            </div>
            </div>
          </div>
        )
      })()}

      {cadenceSlot}

      {/* ── 3 CORE FILTERS (PERIOD, POOL, STATUS per Requirement #6) ── */}
      <CommandCenterFilterBar
        selectedMonth={p.month}
        availableMonths={data.availableMonths}
        onMonthChange={(month) => navigate({ month })}
        classificationFilter={p.cls}
        onClassificationChange={(val) => navigate({ cls: val })}
        statusFilter={p.status}
        onStatusChange={(val) => navigate({ status: val })}
      />

      {/* ── DOCTOR ROSTER SECTION WITH INTEGRATED OVERDUE TAB ── */}
      <div id="doctor-roster-section" style={{
        background: '#fff',
        borderRadius: '1rem',
        border: '1px solid #E2E8F0',
        boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
        overflow: 'hidden'
      }}>
        {/* Table Control Header & Tab Navigation */}
        <div style={{
          padding: '0.875rem 1rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.625rem',
          background: '#F8FAFC'
        }}>
          {/* Section Header: Doctor Pool with count badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 style={{
              fontSize: '0.9375rem',
              fontWeight: 800,
              color: '#0F172A',
              margin: 0,
              letterSpacing: '-0.01em'
            }}>
              {isViewingRepsList ? 'Team Reps' : 'Doctor Pool'}
            </h2>
            <span style={{
              background: '#E2E8F0',
              color: '#334155',
              fontSize: '0.6875rem',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: '999px'
            }}>
              {isViewingRepsList ? `${data.team.total} Reps` : `${data.doctors.total} Doctors`}
            </span>

            {/* Back button if drilled down into a specific Rep */}
            {selectedRep !== 'ALL' && userRole !== 'rep' && (
              <button
                type="button"
                onClick={() => {
                  if (backHref) { router.push(backHref); return }
                  navigate({ rep: 'ALL', q: '' })
                }}
                style={{
                  background: '#F1F5F9',
                  color: '#0F172A',
                  border: '1px solid #CBD5E1',
                  padding: '0.3rem 0.6rem',
                  borderRadius: '0.375rem',
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {backHref ? '← Back to Overview' : '← Back to Team Roster'}
              </button>
            )}
          </div>

          {/* Sort Controller & Search (Fix Mobile Truncation per Requirement #8) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: 'nowrap',
            flex: '1 1 260px',
            minWidth: 0,
            justifyContent: 'flex-end'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
              <select
                value={p.sort === 'sales_desc' || p.sort === 'sales_asc' ? 'never_desc' : p.sort}
                onChange={(e) => navigate({ sort: e.target.value as HomeParams['sort'] })}
                style={{
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.375rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  background: '#fff',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                {isViewingRepsList ? (
                  <>
                    <option value="never_desc">Most not met</option>
                    <option value="calls_desc">Most visits</option>
                    <option value="name_asc">Name (A-Z)</option>
                  </>
                ) : (
                  <>
                    <option value="never_desc">Fewest visits</option>
                    <option value="calls_desc">Most visits</option>
                    <option value="name_asc">Name (A-Z)</option>
                  </>
                )}
              </select>
            </div>

            {/* Flexible Search Container (Never cut off on mobile) */}
            <div style={{ position: 'relative', flex: '1 1 auto', maxWidth: '280px', minWidth: 0 }}>
              <Search size={13} color="#94A3B8" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder={isViewingRepsList ? "Search Rep..." : "Search Doctor..."}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem 0.35rem 1.6rem',
                  borderRadius: '0.375rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.75rem',
                  background: '#fff',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>
        </div>

        {/* ── TABLE VIEW (REPS ROSTER OR DOCTOR ROSTER) ── */}
        {isViewingRepsList ? (
          <div>
            <CommandCenterRepTable
              reps={data.team.rows}
              selectedMonth={p.month}
              onSelectRep={selectTeamRow}
              onSortBySales={() => navigate({ sort: p.sort === 'sales_desc' ? 'sales_asc' : 'sales_desc' })}
              expandedId={hq.open}
              renderExpanded={renderHqPanel}
            />
            <CommandCenterRepCards
              reps={data.team.rows}
              selectedMonth={p.month}
              onSelectRep={selectTeamRow}
              expandedId={hq.open}
              renderExpanded={renderHqPanel}
            />
          </div>
        ) : (
          <div>
            <CommandCenterDoctorTable
              doctors={localDoctorRows}
              showSales={userRole !== 'rep'}
              onSortBySales={() => navigate({ sort: p.sort === 'sales_desc' ? 'sales_asc' : 'sales_desc' })}
              onOpenDatesModal={(info) => setDatesModalInfo(info)}
              onSelectDoctor={(docId) => {
                const meetingDoc = localDoctorRows.find(d => d.doctorId === docId)
                if (meetingDoc) setSelectedDoctorForModal(doctorOf(meetingDoc))
              }}
              onLogVisit={(doc) => setSelectedDoctorForLog(doctorOf(doc))}
            />
            <CommandCenterDoctorCards
              doctors={localDoctorRows}
              onOpenDatesModal={(info) => setDatesModalInfo(info)}
              onSelectDoctor={(docId) => {
                const meetingDoc = localDoctorRows.find(d => d.doctorId === docId)
                if (meetingDoc) setSelectedDoctorForModal(doctorOf(meetingDoc))
              }}
              onLogVisit={(doc) => setSelectedDoctorForLog(doctorOf(doc))}
            />
          </div>
        )}

        {/* ── BOUNDED 10-ITEM PAGINATION FOOTER (Strict 10 Records Max) ── */}
        <Pagination
          page={p.page}
          pageSize={data.pageSize}
          total={totalItemsCount}
          onPageChange={(page) => navigate({ page, q: p.q })}
          label={isViewingRepsList ? 'Reps' : 'Doctors'}
        />
      </div>

      {/* Bulk Doctor Import Modal (CEO Only) */}
      <BulkDoctorImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={() => {
          setToastMessage('Doctors onboarded successfully!')
          setTimeout(() => window.location.reload(), 1200)
        }}
      />

      {/* All Visited Dates Popup Modal */}
      <CommandCenterDatesModal
        info={datesModalInfo}
        onClose={() => setDatesModalInfo(null)}
      />

      {/* Doctor Details Modal (Doctor 360 View per Requirement #9) */}
      {selectedDoctorForModal && (
        <DoctorDetailsModal
          initialDoctor={selectedDoctorForModal}
          onClose={() => setSelectedDoctorForModal(null)}
          currentUserId={userProfileId || ''}
          userRole={userRole as UserRole}
          products={data.products || []}
          onUpdate={(updatedDoc?: Doctor) => {
            if (updatedDoc) {
              setLocalDoctorRows(prev => prev.map(d => {
                if (d.doctorId === updatedDoc.id) {
                  const cls = (updatedDoc.classification as DoctorClassification) || d.classification
                  const isComm = !!updatedDoc.converted_date
                  return {
                    ...d,
                    doctorName: updatedDoc.name || d.doctorName,
                    specialty: updatedDoc.specialty || d.specialty,
                    classification: cls,
                    isCommitted: isComm,
                    convertedDate: updatedDoc.converted_date || null,
                    doctor: {
                      ...d.doctor,
                      ...updatedDoc,
                      classification: cls,
                      converted_date: updatedDoc.converted_date || null
                    }
                  }
                }
                return d
              }))
            }
            router.refresh()
            setToastMessage('Doctor record updated!')
            setSelectedDoctorForModal(null)
          }}
        />
      )}

      {/* 1-Field Log Visit Modal (Single Discussion Notes Field per Requirement #10) */}
      {selectedDoctorForLog && (
        <LogVisitModal
          doctor={selectedDoctorForLog}
          repId={userProfileId || ''}
          products={data.products || []}
          onSuccess={() => {
            setToastMessage('✓ Visit logged successfully!')
            setSelectedDoctorForLog(null)
            setTimeout(() => window.location.reload(), 1200)
          }}
          onClose={() => setSelectedDoctorForLog(null)}
          userRole={userRole as UserRole}
        />
      )}
    </div>
  )
}
