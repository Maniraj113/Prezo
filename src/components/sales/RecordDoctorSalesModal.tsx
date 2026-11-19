'use client'

import React, { useState } from 'react'
import { X, Plus, Trash2, ShoppingBag, CheckCircle2, AlertCircle } from 'lucide-react'
import { Product } from '@/types/database'
import { logBatchSalesAction } from '@/app/dashboard/sales-logs/actions'
import { todayISTStr } from '@/lib/dates'
import { useModalBehavior } from '@/components/ui/Modal'
import { getErrorMessage } from '@/lib/utils'
import { formatDoctorName } from '@/lib/doctorName'

interface RecordDoctorSalesModalProps {
  doctor: {
    id: string
    name: string
    clinic_name?: string | null
    city?: string | null
    area?: string | null
    converted_date?: string | null
  }
  products: Product[]
  repId: string
  userRole: string
  initialPharmacyName?: string
  initialPharmacyArea?: string
  initialPharmacyContact?: string
  onClose: () => void
  onSuccess: () => void
}

interface SaleItemRow {
  productId: string
  quantity: number
}

export function RecordDoctorSalesModal({
  doctor,
  products,
  repId,
  initialPharmacyName,
  initialPharmacyArea,
  initialPharmacyContact,
  onClose,
  onSuccess
}: RecordDoctorSalesModalProps) {
  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose)
  const [pharmacyName, setPharmacyName] = useState(initialPharmacyName || '')
  const [pharmacyArea, setPharmacyArea] = useState(initialPharmacyArea || doctor.area || '')
  const [pharmacyContact, setPharmacyContact] = useState(initialPharmacyContact || '')
  const [interactionNotes, setInteractionNotes] = useState('')
  const [logDate, setLogDate] = useState(() => todayISTStr())
  const [items, setItems] = useState<SaleItemRow[]>([
    { productId: products[0]?.id || '', quantity: 1 }
  ])
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Map product id to product object
  const productMap = new Map<string, Product>()
  products.forEach(p => productMap.set(p.id, p))

  const handleAddItem = () => {
    const firstAvailable = products.find(p => !items.some(it => it.productId === p.id)) || products[0]
    if (firstAvailable) {
      setItems(prev => [...prev, { productId: firstAvailable.id, quantity: 1 }])
    }
  }

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const handleItemChange = (index: number, field: 'productId' | 'quantity', val: string | number) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      if (field === 'quantity') {
        const q = Math.max(1, parseInt(String(val || 1), 10) || 1)
        return { ...item, quantity: q }
      }
      return { ...item, productId: String(val) }
    }))
  }

  // Calculate order total
  const orderTotal = items.reduce((acc, it) => {
    const prod = productMap.get(it.productId)
    const price = Number(prod?.mrp || 0)
    return acc + (price * (it.quantity || 1))
  }, 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pharmacyName.trim()) {
      setErrorMsg('Please specify the Pharmacy / Chemist name.')
      return
    }

    const validItems = items.filter(it => it.productId && it.quantity > 0)
    if (validItems.length === 0) {
      setErrorMsg('Please add at least one valid product.')
      return
    }

    try {
      setSaving(true)
      setErrorMsg(null)

      const res = await logBatchSalesAction({
        doctor_id: doctor.id,
        rep_id: repId,
        pharmacy_name: pharmacyName.trim(),
        pharmacy_area: pharmacyArea.trim() || null,
        pharmacy_contact: pharmacyContact.trim() || null,
        interaction_notes: interactionNotes.trim() || null,
        log_date: logDate,
        items: validItems.map(it => ({
          product_id: it.productId,
          quantity: it.quantity
        }))
      })

      if (res.success) {
        onSuccess()
      } else {
        setErrorMsg(res.error || 'Failed to record sales.')
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err) || 'An unexpected error occurred.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '1rem',
        boxSizing: 'border-box'
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '520px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          border: '1px solid #E2E8F0',
          overflow: 'hidden'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1rem 1.25rem',
          borderBottom: '1px solid #E2E8F0',
          background: '#F8FAFC'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '0.625rem',
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ShoppingBag size={18} color="#059669" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0F172A', margin: 0, lineHeight: 1.2 }}>
                Record Doctor & Pharmacy Sales
              </h3>
              <p style={{ fontSize: '0.72rem', color: '#64748B', margin: '2px 0 0 0', fontWeight: 600 }}>
                Log prescription order filled at retail chemist
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#fff',
              border: '1px solid #E2E8F0',
              borderRadius: '0.5rem',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748B'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {errorMsg && (
              <div style={{
                padding: '0.65rem 0.85rem',
                borderRadius: '0.5rem',
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#991B1B',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Doctor Info Card */}
            <div style={{
              padding: '0.75rem 0.875rem',
              borderRadius: '0.75rem',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div>
                <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Target Doctor
                </span>
                <div style={{
                  fontSize: '0.9375rem',
                  fontWeight: 800,
                  color: doctor.converted_date ? '#EA580C' : '#0F172A',
                  marginTop: '1px'
                }}>
                  {formatDoctorName(doctor.name)}
                </div>
                {(doctor.clinic_name || doctor.city) && (
                  <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 500, marginTop: '1px' }}>
                    {[doctor.clinic_name, doctor.city].filter(Boolean).join(' • ')}
                  </div>
                )}
              </div>
            </div>

            {/* Pharmacy / Chemist Input */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem' }}>
                Pharmacy / Chemist Name <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                required
                name="sale-pharmacy-name"
                autoComplete="off"
                placeholder="Enter pharmacy name"
                value={pharmacyName}
                onChange={e => setPharmacyName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  outline: 'none',
                  color: '#0F172A',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Pharmacy area & contact */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem' }}>
                  Pharmacy Area
                </label>
                <input
                  type="text"
                  name="sale-pharmacy-area"
                  autoComplete="off"
                  placeholder="Area"
                  value={pharmacyArea}
                  maxLength={120}
                  onChange={e => setPharmacyArea(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, outline: 'none', color: '#0F172A', boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem' }}>
                  Pharmacy Contact
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  name="sale-pharmacy-contact"
                  autoComplete="off"
                  placeholder="Phone"
                  value={pharmacyContact}
                  maxLength={60}
                  onChange={e => setPharmacyContact(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, outline: 'none', color: '#0F172A', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            {/* Interaction at the pharmacy */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem' }}>
                Interaction Notes
              </label>
              <textarea
                rows={2}
                placeholder="Stock check, prescriptions seen, chemist feedback..."
                value={interactionNotes}
                maxLength={1000}
                onChange={e => setInteractionNotes(e.target.value)}
                style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, outline: 'none', color: '#0F172A', boxSizing: 'border-box', resize: 'vertical' }}
              />
            </div>

            {/* Order Date */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem' }}>
                Date of Order / Sale
              </label>
              <input
                type="date"
                value={logDate}
                onChange={e => setLogDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  outline: 'none',
                  color: '#0F172A',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Products List */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#334155' }}>
                  Products Prescribed / Ordered
                </label>
                <button
                  type="button"
                  onClick={handleAddItem}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2563EB',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '2px',
                    padding: 0
                  }}
                >
                  <Plus size={13} /> Add Product
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {items.map((item, idx) => {
                  const selProd = productMap.get(item.productId)
                  const mrp = Number(selProd?.mrp || 0)
                  const lineVal = mrp * (item.quantity || 1)

                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.5rem 0.65rem',
                        borderRadius: '0.5rem',
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <select
                          value={item.productId}
                          onChange={e => handleItemChange(idx, 'productId', e.target.value)}
                          style={{
                            width: '100%',
                            padding: '0.4rem 0.5rem',
                            borderRadius: '0.375rem',
                            border: '1px solid #CBD5E1',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#0F172A',
                            background: '#fff',
                            outline: 'none'
                          }}
                        >
                          {products.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.mrp ? `(₹${Number(p.mrp).toLocaleString('en-IN')})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ width: '70px' }}>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                          placeholder="Qty"
                          style={{
                            width: '100%',
                            padding: '0.4rem 0.4rem',
                            borderRadius: '0.375rem',
                            border: '1px solid #CBD5E1',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            color: '#0F172A',
                            textAlign: 'center',
                            outline: 'none',
                            boxSizing: 'border-box'
                          }}
                        />
                      </div>

                      <div style={{ minWidth: '70px', textAlign: 'right' }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 900, color: '#059669' }}>
                          ₹{lineVal.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#94A3B8',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Sticky Total & Submit Footer */}
          <div style={{
            padding: '0.875rem 1.25rem',
            borderTop: '1px solid #E2E8F0',
            background: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div>
              <span style={{ fontSize: '0.625rem', fontWeight: 800, color: '#64748B', display: 'block', textTransform: 'uppercase' }}>
                Total Order Value
              </span>
              <span style={{ fontSize: '1.2rem', fontWeight: 900, color: '#059669' }}>
                ₹{orderTotal.toLocaleString('en-IN')}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                style={{
                  padding: '0.55rem 0.85rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  background: '#fff',
                  color: '#475569',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: '0.55rem 1.15rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: '#059669',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  cursor: saving ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  boxShadow: '0 2px 6px rgba(5, 150, 105, 0.28)'
                }}
              >
                <CheckCircle2 size={14} />
                {saving ? 'Recording...' : 'Record Sales'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

