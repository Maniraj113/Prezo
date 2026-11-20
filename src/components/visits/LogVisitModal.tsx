'use client'
// src/components/visits/LogVisitModal.tsx — CEO Requirements v2 (2026-05-16)
// REQ 1: Mandatory fields (visit date/time, vibe, products, next goal)
// REQ 2: Doctor Commitment button — primary win criteria
import { useState, useMemo, useEffect, useRef } from 'react'
import { Doctor, Product, VisitReaction } from '@/types/database'
import { X, ArrowLeft, Search, CheckCircle2, MessageSquare, Briefcase, Clock, Trophy, AlertCircle } from 'lucide-react'
import { getTodayIST, getTimeIST } from '@/lib/utils'
import { logVisitAction, updateVisitAction } from '@/app/dashboard/visits/actions'
import { enqueueVisit, isNetworkError, newClientVisitId, type QueuedVisitPayload } from '@/lib/offline/visitQueue'
import { toISTDateStr, IST_OFFSET } from '@/lib/dates'
import { useModalBehavior } from '@/components/ui/Modal'
import { useOnChange } from '@/lib/hooks'
import { VoiceFill } from '@/components/prezo/VoiceFill'
import type { VoiceVisit } from '@/lib/prezo/aiClient'
import { formatDoctorName } from '@/lib/doctorName'

interface LogVisitModalProps {
  doctor: Doctor
  repId: string
  products: Product[]
  onSuccess: () => void
  onClose: () => void
  userRole?: 'rep' | 'area_manager' | 'division_manager' | 'admin' | 'ceo'
  /** For editing existing logs */
  existingVisit?: {
    id: string
    visit_date: string
    reaction: string | null
    products_pushed?: string[] | null
    personal_notes?: string | null
    next_action: string | null
    promises: string | null
    committed: boolean | null
    commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
  }
}

const REACTIONS: { value: VisitReaction; label: string; emoji: string; color: string; bg: string; border: string }[] = [
  { value: 'interested', label: 'Interested', emoji: '🔥', color: '#059669', bg: '#D1FAE5', border: '#10B981' },
  { value: 'neutral',    label: 'Neutral',    emoji: '😐', color: '#4B5563', bg: '#F3F4F6', border: '#94A3B8' },
]

export function LogVisitModal({ doctor, repId, products, onSuccess, onClose, userRole = 'rep', existingVisit }: LogVisitModalProps) {
  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose)
  // CEO REQ 1: No default reaction — force explicit selection
  const [reaction, setReaction] = useState<VisitReaction | null>(null)
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [discussionNotes, setDiscussionNotes] = useState('')
  const [followUpDays, setFollowUpDays] = useState(14)
  const [followUpTime, setFollowUpTime] = useState('10:00')
  const [loading, setLoading] = useState(false)
  // Visit stored on the device because the network was unavailable
  const [savedOffline, setSavedOffline] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Doctor current commitment tier & initial state
  const currentDoctorTier: 'committed' | 'partially_committed' | 'uncommitted' = useMemo(() => {
    if (doctor.prescribing_status === 'partially_committed') return 'partially_committed'
    if (doctor.prescribing_status === 'committed' || Boolean(doctor.converted_date)) return 'committed'
    return 'uncommitted'
  }, [doctor.prescribing_status, doctor.converted_date])

  const [commitmentTier, setCommitmentTier] = useState<'committed' | 'partially_committed' | 'uncommitted'>(() => {
    if (existingVisit?.commitment_status) return existingVisit.commitment_status
    if (existingVisit?.committed !== undefined && existingVisit.committed !== null) {
      return existingVisit.committed ? 'committed' : 'uncommitted'
    }
    return currentDoctorTier
  })
  const committed = commitmentTier === 'committed'

  // CEO REQ 1: Field-level validation. Errors are derived from the current form
  // values after the first submit attempt, so a message disappears the moment the
  // field is filled (previously a stale error could keep the banner up).
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)


  // Current Date/Time for default values (IST aware)
  const [visitDate, setVisitDate] = useState(getTodayIST())
  const [visitTime, setVisitTime] = useState(() => normalizeTime(getTimeIST()))

  // Edit Mode initialization
  useOnChange([existingVisit], () => {
    if (existingVisit) {
      setReaction(existingVisit.reaction as VisitReaction)
      setSelectedProductIds(existingVisit.products_pushed || [])
      setDiscussionNotes(existingVisit.personal_notes || existingVisit.next_action || existingVisit.promises || '')
      const editTier = existingVisit.commitment_status || (existingVisit.committed ? 'committed' : 'uncommitted')
      setCommitmentTier(editTier)
      
      const d = new Date(existingVisit.visit_date)
      // Date and time inputs show the IST calendar day and clock time
      const dateStr = toISTDateStr(existingVisit.visit_date) as string
      const timeStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
      setVisitDate(dateStr)
      setVisitTime(normalizeTime(timeStr))
    }
  })

  useEffect(() => {
    document.body.classList.add('modal-open')
    return () => { document.body.classList.remove('modal-open') }
  }, [])

  const filteredProducts = useMemo(() => {
    const search = productSearch.trim().toLowerCase()
    if (!search) return []
    return products
      .filter(p => p.name.toLowerCase().includes(search) && !selectedProductIds.includes(p.id))
      .slice(0, 8)
  }, [productSearch, products, selectedProductIds])

  // Typed a product name but did not tap the suggestion: accept an exact or single match
  const productSearchMatch = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return null
    const exact = products.find(p => p.name.toLowerCase() === q && !selectedProductIds.includes(p.id))
    if (exact) return exact
    return filteredProducts.length === 1 ? filteredProducts[0] : null
  }, [productSearch, products, filteredProducts, selectedProductIds])

  const addProduct = (p: Product) => {
    setSelectedProductIds(prev => [...prev, p.id])
    setProductSearch('')
  }

  const removeProduct = (id: string) => {
    setSelectedProductIds(prev => prev.filter(pid => pid !== id))
  }

  const [voiceFilled, setVoiceFilled] = useState(false)
  /** The AI heard the visit. Fill the form; the rep checks every field and saves. */
  const applyVoice = (v: VoiceVisit) => {
    const lines = [v.note, v.promise ? `Promised: ${v.promise}` : '', v.next_action ? `Next: ${v.next_action}` : ''].filter(Boolean)
    setDiscussionNotes(lines.join('\n'))
    if (v.response) setReaction(v.response)
    const matched = products.filter(p => v.products_pushed.some(n => n.toLowerCase() === p.name.toLowerCase())).map(p => p.id)
    if (matched.length) setSelectedProductIds(matched)
    if (v.follow_up_days) setFollowUpDays(v.follow_up_days)
    setVoiceFilled(true)
  }

  const selectedProductNames = useMemo(() => {
    return products.filter(p => selectedProductIds.includes(p.id))
  }, [selectedProductIds, products])

  // CEO REQ 1 & Requirement #10: mandatory fields
  const productsReady = selectedProductIds.length > 0 || productSearchMatch !== null
  const missing: { key: string; label: string; message: string }[] = []
  if (!visitDate || !/^\d{2}:\d{2}$/.test(visitTime)) missing.push({ key: 'datetime', label: 'Visit date & time', message: 'Visit date and time are required.' })
  if (!reaction) missing.push({ key: 'reaction', label: 'Interaction vibe', message: 'Please select the interaction vibe.' })
  if (!productsReady) missing.push({ key: 'products', label: 'Products discussed', message: 'Please select at least one product discussed.' })
  if (!discussionNotes.trim()) missing.push({ key: 'discussionNotes', label: 'Discussion notes', message: 'Discussion notes are required.' })
  const fieldErrors: Record<string, string> = submitAttempted
    ? Object.fromEntries(missing.map(m => [m.key, m.message]))
    : {}

  const validateForm = (): boolean => {
    setSubmitAttempted(true)
    if (missing.length === 0) return true
    // Bring the first missing field into view
    const el = scrollRef.current?.querySelector(`[data-field="${missing[0].key}"]`) as HTMLElement | null
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return false
  }

  const handleSubmit = async () => {
    if (!validateForm()) return
    // Include a typed-but-not-tapped product
    const productIds = productSearchMatch && !selectedProductIds.includes(productSearchMatch.id)
      ? [...selectedProductIds, productSearchMatch.id]
      : selectedProductIds
    if (productIds !== selectedProductIds) {
      setSelectedProductIds(productIds)
      setProductSearch('')
    }
    setLoading(true)
    setError(null)
    try {
      // Determine logged_by_role for CEO Req 6
      const loggedByRole: 'rep' | 'manager' = 
        (userRole === 'area_manager' || userRole === 'division_manager' || userRole === 'admin' || userRole === 'ceo')
          ? 'manager' : 'rep'

      let result;
      if (existingVisit) {
        result = await updateVisitAction(existingVisit.id, {
          reaction: reaction!,
          products_pushed: productIds.length > 0 ? productIds : null,
          promises: null,
          next_action: null,
          personal_notes: discussionNotes.trim(),
          visit_date: new Date(`${visitDate}T${visitTime}:00${IST_OFFSET}`).toISOString(),
          committed,
          commitment_status: commitmentTier,
          committed_product_ids: committed ? productIds : null,
        })
      } else {
        const payload: QueuedVisitPayload = {
          doctor_id: doctor.id,
          rep_id: repId,
          reaction: reaction!,
          products_pushed: productIds.length > 0 ? productIds : null,
          promises: null,
          next_action: null,
          personal_notes: discussionNotes.trim(),
          follow_up_days: followUpDays,
          follow_up_time: followUpTime,
          visit_date: new Date(`${visitDate}T${visitTime}:00${IST_OFFSET}`).toISOString(),
          // CEO Req 2: Commitment & Audit
          committed,
          commitment_status: commitmentTier,
          committed_product_ids: committed ? productIds : null,
          // CEO Req 6: Role visibility
          logged_by_role: loggedByRole,
          // Idempotency key: an offline replay is inserted exactly once
          client_visit_id: newClientVisitId(),
        }

        // No signal (common inside clinics): save on the device and sync later
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          await saveOffline(payload)
          return
        }

        try {
          result = await logVisitAction(payload)
        } catch (err) {
          if (isNetworkError(err)) {
            await saveOffline(payload)
            return
          }
          throw err
        }
      }
      if (!result.success) {
        setError(result.error || 'Connection error. Try again.')
        setLoading(false)
      } else {
        onSuccess()
      }
    } catch (err) {
      console.error('Visit log error:', err)
      setError('An unexpected error occurred.')
      setLoading(false)
    }
  }

  const saveOffline = async (payload: QueuedVisitPayload) => {
    try {
      await enqueueVisit(payload, doctor.name || 'Doctor')
      setSavedOffline(true)
    } catch (queueErr) {
      console.error('Offline save failed:', queueErr)
      setError('No connection, and this device cannot store the visit offline. Please try again when online.')
    } finally {
      setLoading(false)
    }
  }

  const doctorName = doctor.name ? formatDoctorName(doctor.name) : 'Doctor'
  const hasErrors = submitAttempted && missing.length > 0

  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed', inset: 0, zIndex: 10000,
      background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(12px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem'
    }} onClick={onClose}>
      <div
        className="modal-container"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: '480px',
          background: '#F8FAFC',
          borderRadius: '2rem',
          display: 'flex', flexDirection: 'column',
          maxHeight: '92vh',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          position: 'relative',
          overflow: 'hidden',
          animation: 'modalFadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Header — Fixed at top */}
        <div style={{
          padding: '1.25rem', background: '#fff', borderBottom: '1px solid #E2E8F0',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 700 }}>
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>
            <div style={{ borderLeft: '1px solid #E2E8F0', height: '18px' }} />
            <div>
              <div style={{ fontSize: '0.6rem', fontWeight: 800, color: '#3B6FFF', textTransform: 'uppercase' }}>{existingVisit ? 'Edit Interaction' : 'Check-In'}</div>
              <h2 style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>{doctorName}</h2>
            </div>
          </div>
          <button onClick={onClose} style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#F1F5F9', border: 'none', color: '#64748B', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>

        {/* Main Content — Scrollable */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

          {/* Doctor Commitment */}
          <section data-field="commitment">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Doctor Commitment
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
                {/* 1. Committed */}
                <button
                  type="button"
                  onClick={() => {
                    setCommitmentTier('committed')
                    if (!reaction) setReaction('interested')
                  }}
                  style={{
                    padding: '0.75rem 0.5rem',
                    borderRadius: '0.75rem',
                    border: `2px solid ${commitmentTier === 'committed' ? '#059669' : '#E2E8F0'}`,
                    background: commitmentTier === 'committed' ? '#ECFDF5' : '#FFFFFF',
                    cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
                    transition: 'all 0.15s ease',
                    boxShadow: commitmentTier === 'committed' ? '0 2px 8px rgba(5, 150, 105, 0.2)' : 'none',
                  }}
                >
                  <Trophy size={18} color={commitmentTier === 'committed' ? '#059669' : '#94A3B8'} />
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'committed' ? '#065F46' : '#475569' }}>
                    Committed
                  </span>
                  <span style={{ fontSize: '0.625rem', color: commitmentTier === 'committed' ? '#059669' : '#94A3B8', textAlign: 'center', lineHeight: 1.1 }}>
                    Our Brand
                  </span>
                </button>

                {/* 2. Partial */}
                <button
                  type="button"
                  onClick={() => setCommitmentTier('partially_committed')}
                  style={{
                    padding: '0.75rem 0.5rem',
                    borderRadius: '0.75rem',
                    border: `2px solid ${commitmentTier === 'partially_committed' ? '#EA580C' : '#E2E8F0'}`,
                    background: commitmentTier === 'partially_committed' ? '#FFF7ED' : '#FFFFFF',
                    cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
                    transition: 'all 0.15s ease',
                    boxShadow: commitmentTier === 'partially_committed' ? '0 2px 8px rgba(234, 88, 12, 0.2)' : 'none',
                  }}
                >
                  <Clock size={18} color={commitmentTier === 'partially_committed' ? '#EA580C' : '#94A3B8'} />
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'partially_committed' ? '#9A3412' : '#475569' }}>
                    Partial
                  </span>
                  <span style={{ fontSize: '0.625rem', color: commitmentTier === 'partially_committed' ? '#C2410C' : '#94A3B8', textAlign: 'center', lineHeight: 1.1 }}>
                    Split / Rival
                  </span>
                </button>

                {/* 3. Uncommitted */}
                <button
                  type="button"
                  onClick={() => setCommitmentTier('uncommitted')}
                  style={{
                    padding: '0.75rem 0.5rem',
                    borderRadius: '0.75rem',
                    border: `2px solid ${commitmentTier === 'uncommitted' ? '#475569' : '#E2E8F0'}`,
                    background: commitmentTier === 'uncommitted' ? '#F1F5F9' : '#FFFFFF',
                    cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
                    transition: 'all 0.15s ease',
                    boxShadow: commitmentTier === 'uncommitted' ? '0 2px 8px rgba(71, 85, 105, 0.15)' : 'none',
                  }}
                >
                  <X size={18} color={commitmentTier === 'uncommitted' ? '#334155' : '#94A3B8'} />
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: commitmentTier === 'uncommitted' ? '#1E293B' : '#475569' }}>
                    Uncommitted
                  </span>
                  <span style={{ fontSize: '0.625rem', color: commitmentTier === 'uncommitted' ? '#475569' : '#94A3B8', textAlign: 'center', lineHeight: 1.1 }}>
                    Other Brand
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* CEO REQ 1: Visit Date & Time — MANDATORY */}
          <section data-field="datetime" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'flex', gap: '0.25rem' }}>
                Visit Date <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="date"
                value={visitDate}
                onChange={e => {
                  setVisitDate(e.target.value)
                }}
                style={{
                  width: '100%', minWidth: 0, height: '44px', padding: '0 0.65rem', borderRadius: '0.75rem',
                  border: `1px solid ${fieldErrors.datetime ? '#EF4444' : '#E2E8F0'}`,
                  background: '#fff', fontSize: '0.875rem', fontWeight: 700, color: '#0F172A', outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'flex', gap: '0.25rem' }}>
                Visit Time <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="time"
                value={visitTime}
                onChange={e => {
                  setVisitTime(e.target.value)
                }}
                style={{
                  width: '100%', minWidth: 0, height: '44px', padding: '0 0.65rem', borderRadius: '0.75rem',
                  border: `1px solid ${fieldErrors.datetime ? '#EF4444' : '#E2E8F0'}`,
                  background: '#fff', fontSize: '0.875rem', fontWeight: 700, color: '#0F172A', outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            {fieldErrors.datetime && (
              <div style={{ gridColumn: '1/-1', display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EF4444', fontSize: '0.75rem', fontWeight: 700 }}>
                <AlertCircle size={13} /> {fieldErrors.datetime}
              </div>
            )}
          </section>

          {/* CEO REQ 1: Interaction Vibe — MANDATORY, no default */}
          <section data-field="reaction">
            <h3 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MessageSquare size={14} /> Interaction Vibe <span style={{ color: '#EF4444' }}>*</span>
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
              {REACTIONS.map(r => (
                <button
                  key={r.value}
                  onClick={() => {
                    setReaction(r.value)
                  }}
                  style={{
                    padding: '0.875rem 0.25rem', borderRadius: '0.75rem',
                    border: `2px solid ${reaction === r.value ? r.border : (fieldErrors.reaction ? '#EF4444' : '#E2E8F0')}`,
                    background: reaction === r.value ? r.bg : '#fff',
                    color: reaction === r.value ? r.color : '#64748B',
                    fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span style={{ fontSize: '1.25rem' }}>{r.emoji}</span>
                  {r.label}
                </button>
              ))}
            </div>
            {fieldErrors.reaction && (
              <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EF4444', fontSize: '0.75rem', fontWeight: 700 }}>
                <AlertCircle size={13} /> {fieldErrors.reaction}
              </div>
            )}
          </section>

          {/* CEO REQ 1: Products Discussed — MANDATORY */}
          <section data-field="products" style={{ position: 'relative' }}>
            <h3 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Briefcase size={14} /> Products Discussed <span style={{ color: '#EF4444' }}>*</span>
            </h3>
            <div style={{ position: 'relative' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && productSearchMatch) { e.preventDefault(); addProduct(productSearchMatch) }
                }}
                placeholder="Search and add products..."
                style={{
                  width: '100%', padding: '0.875rem 0.875rem 0.875rem 2.75rem',
                  borderRadius: '0.875rem',
                  border: `1px solid ${fieldErrors.products ? '#EF4444' : '#E2E8F0'}`,
                  background: '#fff', fontSize: '0.875rem', fontWeight: 600, outline: 'none'
                }}
              />
            </div>

            {filteredProducts.length > 0 && (
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, background: '#fff', borderRadius: '0.875rem', border: '1px solid #E2E8F0', boxShadow: '0 10px 20px rgba(0,0,0,0.1)', marginTop: '0.25rem', overflow: 'hidden' }}>
                {filteredProducts.map(p => (
                  <button key={p.id} onClick={() => addProduct(p)} style={{ width: '100%', padding: '0.75rem 1rem', textAlign: 'left', border: 'none', background: 'none', fontSize: '0.8125rem', fontWeight: 700, color: '#0F172A', borderBottom: '1px solid #F1F5F9', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span>{p.name}</span>
                      {!!p.is_high_selling && <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#F59E0B', background: '#FFFBEB', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>CORE</span>}
                    </div>
                    {p.category && <span style={{ fontSize: '0.7rem', color: '#94A3B8', fontWeight: 500 }}>{p.category}</span>}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
              {selectedProductNames.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.6rem', background: '#3B6FFF', color: '#fff', borderRadius: '0.5rem', fontSize: '0.7rem', fontWeight: 700 }}>
                  <span>{p.name}</span>
                  <X size={12} onClick={() => removeProduct(p.id)} style={{ cursor: 'pointer' }} />
                </div>
              ))}
            </div>
            {fieldErrors.products && (
              <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EF4444', fontSize: '0.75rem', fontWeight: 700 }}>
                <AlertCircle size={13} /> {fieldErrors.products}
              </div>
            )}
          </section>

          <section>
            <VoiceFill productNames={products.map(p => p.name)} onResult={applyVoice} />
            {voiceFilled && <p style={{ fontSize: 12, color: '#047857', fontWeight: 700, margin: 0 }}>AI filled this in from your voice. Check the vibe, products and notes below, change anything, then save.</p>}
          </section>

          {/* Single Unified Field (Requirement #10: Discussion Notes) */}
          <section data-field="discussionNotes" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'flex', gap: '0.25rem' }}>
              Discussion Notes <span style={{ color: '#EF4444' }}>*</span>
            </label>
            <textarea
              rows={4}
              value={discussionNotes}
              onChange={e => {
                setDiscussionNotes(e.target.value)
              }}
              placeholder="What did you discuss? (Notes, feedback, samples provided, or follow-up plans)"
              style={{
                width: '100%', padding: '0.875rem', borderRadius: '0.875rem',
                border: `1px solid ${fieldErrors.discussionNotes ? '#EF4444' : '#E2E8F0'}`,
                background: '#fff', fontSize: '0.875rem', fontWeight: 600, outline: 'none', resize: 'vertical'
              }}
            />
            {fieldErrors.discussionNotes && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EF4444', fontSize: '0.75rem', fontWeight: 700 }}>
                <AlertCircle size={13} /> {fieldErrors.discussionNotes}
              </div>
            )}
          </section>

          {/* Step 4: Follow-up */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.75rem', display: 'block' }}>Next Follow-up In</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
                {[
                  { d: 7, l: '1 Week' },
                  { d: 14, l: '2 Weeks' },
                  { d: 30, l: '1 Month' },
                ].map(opt => (
                  <button
                    key={opt.d}
                    onClick={() => setFollowUpDays(opt.d)}
                    style={{
                      padding: '0.75rem 0.25rem', borderRadius: '0.75rem',
                      border: `2px solid ${followUpDays === opt.d ? '#0F172A' : '#E2E8F0'}`,
                      background: followUpDays === opt.d ? '#0F172A' : '#fff',
                      color: followUpDays === opt.d ? '#fff' : '#64748B',
                      fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer'
                    }}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Preferred Time</label>
              <div style={{ position: 'relative' }}>
                <Clock size={16} color="#64748B" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="time"
                  value={followUpTime}
                  onChange={e => setFollowUpTime(e.target.value)}
                  style={{ 
                    width: '100%', padding: '0.875rem 0.875rem 0.875rem 2.75rem', 
                    borderRadius: '0.875rem', border: '1px solid #E2E8F0', 
                    background: '#fff', fontSize: '1rem', fontWeight: 700, 
                    color: '#0F172A', outline: 'none' 
                  }}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Footer — Fixed at bottom */}
        <div style={{
          padding: '1.25rem', background: '#fff', borderTop: '1px solid #E2E8F0', flexShrink: 0,
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))'
        }}>
          {hasErrors && (
            <div style={{
              marginBottom: '0.75rem', padding: '0.75rem 1rem', borderRadius: '0.75rem',
              background: '#FEF2F2', border: '1px solid #FECACA',
              display: 'flex', alignItems: 'center', gap: '0.5rem',
              fontSize: '0.75rem', fontWeight: 700, color: '#DC2626'
            }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>Please fill: {missing.map(m => m.label).join(', ')}</span>
            </div>
          )}
          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              width: '100%', padding: '1rem', borderRadius: '1rem',
              background: committed
                ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                : commitmentTier === 'partially_committed'
                  ? 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)'
                  : 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
              color: '#fff', border: 'none', fontWeight: 900, fontSize: '1rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem',
              cursor: 'pointer', opacity: loading ? 0.7 : 1,
              boxShadow: committed ? '0 8px 20px rgba(5,150,105,0.35)' : commitmentTier === 'partially_committed' ? '0 8px 20px rgba(234,88,12,0.35)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            {loading ? 'Processing...' : existingVisit ? 'Save Changes' : (committed ? '🏆 Complete Visit (Committed!)' : 'Complete Visit')}
            {!loading && !committed && <CheckCircle2 size={20} />}
          </button>
          {error && (
            <div style={{ marginTop: '0.75rem', color: '#DC2626', fontSize: '0.75rem', fontWeight: 800, textAlign: 'center' }}>
              {error}
            </div>
          )}
        </div>

        {savedOffline && (
          <div className="offline-saved" role="alertdialog" aria-live="assertive">
            <div className="offline-saved__card">
              <div className="offline-saved__title">Saved offline</div>
              <p className="offline-saved__text">No signal right now. This visit is stored on your phone and will sync automatically when you are back online.</p>
              <button type="button" className="btn-primary offline-saved__btn" onClick={onSuccess}>Done</button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @media (min-width: 768px) {
          .modal-overlay {
            padding-top: 3rem !important;
            align-items: flex-start !important;
          }
          .modal-container {
            width: 500px !important;
            height: 85vh !important;
            max-height: 750px !important;
            border-radius: 1.5rem !important;
          }
        }
        
        @media (max-width: 767px) {
          .modal-overlay {
            padding-top: 0 !important;
            align-items: flex-start !important;
          }
          .modal-container {
            height: 100dvh !important;
            border-radius: 0 !important;
          }
        }
      `}</style>
    </div>
  )
}

/** Time inputs need "HH:MM" (24 h). Some browsers format midnight as "24:05". */
function normalizeTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '')
  if (!m) return '10:00'
  const h = Number(m[1]) % 24
  return `${String(h).padStart(2, '0')}:${m[2]}`
}
