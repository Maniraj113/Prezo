// src/components/visits/LogVisitBottomSheet.tsx
/**
 * V-05 & G-06: Fast Log Visit Bottom Sheet (3 taps, ~10 seconds)
 * 
 * Flow:
 * 1. Doctor Picker: Today's plan first, then recent doctors (or search)
 * 2. Discussion Notes (Unified single field)
 * 3. Optional Committed Toggle with Product Chips
 * 4. Save button
 */

'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { X, Check, Trophy, Search, Sparkles, Clock, CheckCircle } from 'lucide-react'
import { formatDoctorName } from '@/lib/doctorName'
import { formatPlace, getErrorMessage, getTodayIST, getTimeIST } from '@/lib/utils'
import { IST_OFFSET } from '@/lib/dates'
import { logVisitAction, getQuickLogContextAction } from '@/app/dashboard/visits/actions'
import { enqueueVisit, isNetworkError, newClientVisitId, type QueuedVisitPayload } from '@/lib/offline/visitQueue'
import { VoiceFill } from '@/components/prezo/VoiceFill'
import type { VoiceVisit } from '@/lib/prezo/aiClient'
import { normalizeSpecialty } from '@/lib/specialties'

interface QuickDoctor {
  id: string
  name: string
  specialty?: string | null
  area?: string | null
  city?: string | null
  converted_date?: string | null
  prescribing_status?: string | null
  classification?: string | null
}

interface QuickProduct {
  id: string
  name: string
  is_high_selling?: boolean
  division?: string
}

export interface LogVisitBottomSheetProps {
  isOpen: boolean
  onClose: () => void
}

export function LogVisitBottomSheet({ isOpen, onClose }: LogVisitBottomSheetProps) {
  const router = useRouter()

  const [loadingContext, setLoadingContext] = useState(false)
  const [plannedDoctors, setPlannedDoctors] = useState<QuickDoctor[]>([])
  const [recentDoctors, setRecentDoctors] = useState<QuickDoctor[]>([])
  const [products, setProducts] = useState<QuickProduct[]>([])

  const [selectedDoctor, setSelectedDoctor] = useState<QuickDoctor | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [discussionNotes, setDiscussionNotes] = useState('')
  // Visit date & time (IST), defaults to now
  const [visitDate, setVisitDate] = useState(() => getTodayIST())
  const [visitTime, setVisitTime] = useState(() => getTimeIST().replace(/^24:/, '00:'))
  const [commitmentTier, setCommitmentTier] = useState<'committed' | 'partially_committed' | 'uncommitted'>('uncommitted')
  const isCommitted = commitmentTier === 'committed'
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [voiceFilled, setVoiceFilled] = useState(false)
  const applyVoice = (v: VoiceVisit) => {
    setDiscussionNotes([v.note, v.promise ? `Promised: ${v.promise}` : '', v.next_action ? `Next: ${v.next_action}` : ''].filter(Boolean).join('\n'))
    const matched = products.filter(p => v.products_pushed.some(n => n.toLowerCase() === p.name.toLowerCase())).map(p => p.id)
    if (matched.length) setSelectedProductIds(matched)
    setVoiceFilled(true)
  }
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successToast, setSuccessToast] = useState<string | null>(null)

  // Fetch quick context on open
  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form and fetches quick-log context each time the sheet opens
      setLoadingContext(true)
      setSelectedDoctor(null)
      setDiscussionNotes('')
      setVisitDate(getTodayIST())
      setVisitTime(getTimeIST().replace(/^24:/, '00:'))
      setCommitmentTier('uncommitted')
      setSelectedProductIds([])
      setError(null)

      getQuickLogContextAction()
        .then(res => {
          if (res.success) {
            setPlannedDoctors(res.plannedDoctors || [])
            setRecentDoctors(res.recentDoctors || [])
            setProducts(res.products || [])
          }
        })
        .finally(() => setLoadingContext(false))
    }
  }, [isOpen])

  // Filtered doctor list for search
  const visibleDoctors = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return null // null means show segmented (Planned first, then Recent)

    const all = [...plannedDoctors, ...recentDoctors]
    const map = new Map<string, QuickDoctor>()
    all.forEach(d => map.set(d.id, d))
    return Array.from(map.values()).filter(d => 
      d.name.toLowerCase().includes(q) ||
      (d.area && d.area.toLowerCase().includes(q)) ||
      (d.city && d.city.toLowerCase().includes(q)) ||
      (d.specialty && d.specialty.toLowerCase().includes(q))
    )
  }, [searchQuery, plannedDoctors, recentDoctors])

  if (!isOpen) return null

  const handleSelectDoctor = (doc: QuickDoctor | null) => {
    setSelectedDoctor(doc)
    if (doc) {
      if (doc.prescribing_status === 'partially_committed') {
        setCommitmentTier('partially_committed')
      } else if (doc.prescribing_status === 'committed' || Boolean(doc.converted_date)) {
        setCommitmentTier('committed')
      } else {
        setCommitmentTier('uncommitted')
      }
    } else {
      setCommitmentTier('uncommitted')
    }
  }

  const toggleProduct = (id: string) => {
    setSelectedProductIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const handleSave = async () => {
    if (!selectedDoctor) {
      setError('Please select a doctor')
      return
    }
    if (!discussionNotes.trim()) {
      setError('Please enter discussion notes')
      return
    }
    if (!visitDate || !/^\d{2}:\d{2}$/.test(visitTime)) {
      setError('Please enter visit date and time')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      // Fast fallback product if none chosen: pick first product or empty
      const pushed = selectedProductIds.length > 0 ? selectedProductIds : (products[0] ? [products[0].id] : [])

      const payload: QueuedVisitPayload = {
        doctor_id: selectedDoctor.id,
        reaction: 'interested',
        products_pushed: pushed,
        promises: null,
        next_action: null,
        personal_notes: discussionNotes.trim(),
        follow_up_days: 14,
        visit_date: new Date(`${visitDate}T${visitTime}:00${IST_OFFSET}`).toISOString(),
        committed: isCommitted,
        commitment_status: commitmentTier,
        committed_product_ids: isCommitted ? pushed : null,
        // Idempotency key: an offline replay is inserted exactly once
        client_visit_id: newClientVisitId(),
      }

      const finish = (message: string) => {
        setSuccessToast(message)
        setTimeout(() => {
          onClose()
          router.refresh()
        }, 800)
      }

      // No signal: keep the visit on the phone; OfflineSyncManager syncs it later
      const saveOffline = async () => {
        await enqueueVisit(payload, selectedDoctor.name || 'Doctor')
        finish(`Saved offline. Visit with ${formatDoctorName(selectedDoctor.name)} will sync when you're back online`)
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await saveOffline()
        return
      }

      let res
      try {
        res = await logVisitAction(payload)
      } catch (err) {
        if (isNetworkError(err)) {
          await saveOffline()
          return
        }
        throw err
      }

      if (res.success) {
        finish(`Logged visit with ${formatDoctorName(selectedDoctor.name)}`)
      } else {
        setError(res.error || 'Failed to save visit')
      }
    } catch (err) {
      setError(getErrorMessage(err) || 'Error saving visit')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fast-log-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center'
      }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#FFFFFF',
          width: '100%',
          maxWidth: '540px',
          maxHeight: '92dvh',
          borderTopLeftRadius: '1.25rem',
          borderTopRightRadius: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 -10px 25px -5px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '0.875rem 1.25rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#FAFAFA'
        }}>
          <div>
            <h2 id="fast-log-title" style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', margin: 0 }}>
              Quick Log Visit
            </h2>
            <p style={{ fontSize: '0.72rem', color: '#64748B', margin: '0.15rem 0 0' }}>
              Record meeting notes in 3 taps (~10 seconds)
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              border: 'none',
              background: '#F1F5F9',
              color: '#64748B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{
          overflowY: 'auto',
          padding: '1rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          flex: 1
        }}>
          {successToast && (
            <div style={{
              background: '#DCFCE7',
              color: '#15803D',
              padding: '0.75rem',
              borderRadius: '0.5rem',
              fontWeight: 800,
              fontSize: '0.8125rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              <CheckCircle size={16} /> {successToast}
            </div>
          )}

          {error && (
            <div style={{
              background: '#FEE2E2',
              color: '#DC2626',
              padding: '0.65rem 0.85rem',
              borderRadius: '0.5rem',
              fontWeight: 700,
              fontSize: '0.78125rem'
            }}>
              {error}
            </div>
          )}

          {/* Step 1: Doctor Picker */}
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '0.4rem' }}>
              1. Choose Doctor <span style={{ color: '#EF4444' }}>*</span>
            </label>

            {selectedDoctor ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.65rem',
                background: '#EFF6FF',
                border: '1.5px solid #3B6FFF'
              }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{
                    fontSize: '0.875rem',
                    fontWeight: 800,
                    color: selectedDoctor.converted_date ? '#EA580C' : '#1E293B',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {formatDoctorName(selectedDoctor.name)}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                    {normalizeSpecialty(selectedDoctor.specialty)} · {formatPlace(selectedDoctor.area, selectedDoctor.city)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectDoctor(null)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#2563EB',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '0.25rem 0.5rem'
                  }}
                >
                  Change
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search doctor name or place..."
                    style={{
                      width: '100%',
                      height: '44px',
                      paddingLeft: '2.25rem',
                      paddingRight: '0.75rem',
                      borderRadius: '0.5rem',
                      border: '1px solid #CBD5E1',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {loadingContext ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.75rem' }}>
                    Loading doctors...
                  </div>
                ) : visibleDoctors ? (
                  /* Search Results */
                  <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {visibleDoctors.length === 0 ? (
                      <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.75rem' }}>
                        No doctors match &quot;{searchQuery}&quot;
                      </div>
                    ) : (
                      visibleDoctors.map(doc => (
                        <div
                          key={doc.id}
                          onClick={() => handleSelectDoctor(doc)}
                          style={{
                            padding: '0.5rem 0.75rem',
                            borderRadius: '0.5rem',
                            border: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: doc.converted_date ? '#EA580C' : '#0F172A' }}>
                              {formatDoctorName(doc.name)}
                            </div>
                            <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>
                              {normalizeSpecialty(doc.specialty)} · {formatPlace(doc.area, doc.city)}
                            </div>
                          </div>
                          <span style={{ fontSize: '0.75rem', color: '#2563EB', fontWeight: 700 }}>Select</span>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  /* Planned First, Then Recent */
                  <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {plannedDoctors.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#2563EB', textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Sparkles size={11} /> Today&apos;s Planned Doctors ({plannedDoctors.length})
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {plannedDoctors.map(doc => (
                            <div
                              key={doc.id}
                              onClick={() => handleSelectDoctor(doc)}
                              style={{
                                padding: '0.5rem 0.75rem',
                                borderRadius: '0.5rem',
                                border: '1px solid #BFDBFE',
                                background: '#EFF6FF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: doc.converted_date ? '#EA580C' : '#1E40AF' }}>
                                  {formatDoctorName(doc.name)}
                                </div>
                                <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>
                                  {normalizeSpecialty(doc.specialty)} · {formatPlace(doc.area, doc.city)}
                                </div>
                              </div>
                              <span style={{ fontSize: '0.72rem', color: '#2563EB', fontWeight: 800 }}>Tap to Log</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {recentDoctors.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Clock size={11} /> Recent Visits
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {recentDoctors.map(doc => (
                            <div
                              key={doc.id}
                              onClick={() => handleSelectDoctor(doc)}
                              style={{
                                padding: '0.5rem 0.75rem',
                                borderRadius: '0.5rem',
                                border: '1px solid #E2E8F0',
                                background: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: doc.converted_date ? '#EA580C' : '#0F172A' }}>
                                  {formatDoctorName(doc.name)}
                                </div>
                                <div style={{ fontSize: '0.6875rem', color: '#64748B' }}>
                                  {normalizeSpecialty(doc.specialty)} · {formatPlace(doc.area, doc.city)}
                                </div>
                              </div>
                              <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 700 }}>Select</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Visit date & time */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.6rem' }}>
            <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <span>Visit Date <span style={{ color: '#EF4444' }}>*</span></span>
              <input
                type="date"
                value={visitDate}
                max={getTodayIST()}
                onChange={e => setVisitDate(e.target.value)}
                style={{ width: '100%', minWidth: 0, height: '40px', padding: '0 0.6rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, color: '#0F172A', outline: 'none', boxSizing: 'border-box', background: '#fff' }}
              />
            </label>
            <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <span>Visit Time <span style={{ color: '#EF4444' }}>*</span></span>
              <input
                type="time"
                value={visitTime}
                onChange={e => setVisitTime(e.target.value)}
                style={{ width: '100%', minWidth: 0, height: '40px', padding: '0 0.6rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, color: '#0F172A', outline: 'none', boxSizing: 'border-box', background: '#fff' }}
              />
            </label>
          </div>

          <div>
            <VoiceFill productNames={products.map(p => p.name)} onResult={applyVoice} />
            {voiceFilled && <p style={{ fontSize: 12, color: '#047857', fontWeight: 700, margin: 0 }}>AI filled this in from your voice. Check the notes and products, then save.</p>}
          </div>

          {/* Step 2: Discussion Notes (V-02: Single unified field) */}
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '0.4rem' }}>
              2. Discussion Notes <span style={{ color: '#EF4444' }}>*</span>
            </label>
            <textarea
              rows={3}
              value={discussionNotes}
              onChange={e => setDiscussionNotes(e.target.value)}
              placeholder="What was discussed? (Key points, products pitched, next commitments)"
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 600,
                outline: 'none',
                boxSizing: 'border-box',
                resize: 'none'
              }}
            />
          </div>

          {/* Step 3: Commitment Status */}
          <div>
            <div style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>
              Doctor Commitment
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setCommitmentTier('committed')}
                style={{
                  padding: '0.6rem 0.4rem',
                  borderRadius: '0.5rem',
                  border: `1.5px solid ${commitmentTier === 'committed' ? '#059669' : '#E2E8F0'}`,
                  background: commitmentTier === 'committed' ? '#ECFDF5' : '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                }}
              >
                <Trophy size={15} color={commitmentTier === 'committed' ? '#059669' : '#94A3B8'} />
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'committed' ? '#065F46' : '#475569' }}>
                  Committed
                </span>
                <span style={{ fontSize: '0.5625rem', color: commitmentTier === 'committed' ? '#059669' : '#94A3B8' }}>
                  Our Brand
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCommitmentTier('partially_committed')}
                style={{
                  padding: '0.6rem 0.4rem',
                  borderRadius: '0.5rem',
                  border: `1.5px solid ${commitmentTier === 'partially_committed' ? '#EA580C' : '#E2E8F0'}`,
                  background: commitmentTier === 'partially_committed' ? '#FFF7ED' : '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                }}
              >
                <Clock size={15} color={commitmentTier === 'partially_committed' ? '#EA580C' : '#94A3B8'} />
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'partially_committed' ? '#9A3412' : '#475569' }}>
                  Partial
                </span>
                <span style={{ fontSize: '0.5625rem', color: commitmentTier === 'partially_committed' ? '#C2410C' : '#94A3B8' }}>
                  Split / Rival
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCommitmentTier('uncommitted')}
                style={{
                  padding: '0.6rem 0.4rem',
                  borderRadius: '0.5rem',
                  border: `1.5px solid ${commitmentTier === 'uncommitted' ? '#475569' : '#E2E8F0'}`,
                  background: commitmentTier === 'uncommitted' ? '#F1F5F9' : '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                }}
              >
                <X size={15} color={commitmentTier === 'uncommitted' ? '#334155' : '#94A3B8'} />
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'uncommitted' ? '#1E293B' : '#475569' }}>
                  Uncommitted
                </span>
                <span style={{ fontSize: '0.5625rem', color: commitmentTier === 'uncommitted' ? '#475569' : '#94A3B8' }}>
                  Other Brand
                </span>
              </button>
            </div>

            {/* Product Chips */}
            {products.length > 0 && (
              <div style={{ marginTop: '0.6rem' }}>
                <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#64748B', marginBottom: '0.35rem' }}>
                  Products Discussed:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {products.map(p => {
                    const isSelected = selectedProductIds.includes(p.id)
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        style={{
                          padding: '0.3rem 0.6rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          border: `1.5px solid ${isSelected ? '#2563EB' : '#E2E8F0'}`,
                          background: isSelected ? '#EFF6FF' : '#FFFFFF',
                          color: isSelected ? '#1D4ED8' : '#475569',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem'
                        }}
                      >
                        {p.name}
                        {isSelected && <Check size={11} strokeWidth={3} />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Save Button */}
        <div style={{
          padding: '0.75rem 1.25rem calc(0.75rem + env(safe-area-inset-bottom, 0px))',
          borderTop: '1px solid #E2E8F0',
          background: '#FFFFFF',
          display: 'flex',
          gap: '0.5rem'
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            style={{
              height: '48px',
              padding: '0 1rem',
              borderRadius: '0.5rem',
              background: '#F1F5F9',
              color: '#475569',
              border: 'none',
              fontSize: '0.875rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!selectedDoctor || !discussionNotes.trim() || isSaving}
            style={{
              flex: 1,
              height: '48px',
              borderRadius: '0.5rem',
              background: (!selectedDoctor || !discussionNotes.trim() || isSaving) ? '#94A3B8' : '#2563EB',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '0.875rem',
              fontWeight: 800,
              cursor: (!selectedDoctor || !discussionNotes.trim() || isSaving) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {isSaving ? 'Saving Visit...' : 'Save Visit'}
          </button>
        </div>
      </div>
    </div>
  )
}

