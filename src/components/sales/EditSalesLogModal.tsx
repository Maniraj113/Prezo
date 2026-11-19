'use client'
// src/components/sales/EditSalesLogModal.tsx
// Edit one recorded doctor sale: quantity, pharmacy and date (price stays as recorded).

import React, { useState } from 'react'
import { X, Save, AlertCircle } from 'lucide-react'
import { updateSalesLogAction } from '@/app/dashboard/sales-logs/actions'
import { useModalBehavior } from '@/components/ui/Modal'
import { getErrorMessage } from '@/lib/utils'
import { todayISTStr } from '@/lib/dates'

export interface EditableSale {
  id: string
  quantity: number
  pharmacy_name?: string | null
  log_date?: string | null
  created_at?: string | null
  unit_price?: number | null
  total_value?: number | null
  products?: { name?: string | null } | null
}

interface EditSalesLogModalProps {
  sale: EditableSale
  onClose: () => void
  onSaved: (updated: Partial<EditableSale> & { id: string }) => void
}

const LABEL: React.CSSProperties = {
  fontSize: '0.75rem', fontWeight: 700, color: '#475569', display: 'flex', flexDirection: 'column', gap: '0.3rem',
}
const INPUT: React.CSSProperties = {
  width: '100%', minWidth: 0, height: '40px', padding: '0 0.65rem', borderRadius: '0.5rem',
  border: '1px solid #CBD5E1', fontSize: '0.8125rem', fontWeight: 600, color: '#0F172A',
  outline: 'none', boxSizing: 'border-box', background: '#fff',
}

export function EditSalesLogModal({ sale, onClose, onSaved }: EditSalesLogModalProps) {
  useModalBehavior(onClose)
  const [quantity, setQuantity] = useState(String(sale.quantity || 1))
  const [pharmacy, setPharmacy] = useState(sale.pharmacy_name || '')
  const [logDate, setLogDate] = useState((sale.log_date || sale.created_at || todayISTStr()).slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const unitPrice = Number(sale.unit_price || 0)
  const qty = Math.max(0, parseInt(quantity || '0', 10) || 0)
  const total = qty * unitPrice

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (qty < 1) return setError('Quantity must be at least 1.')
    if (!pharmacy.trim()) return setError('Pharmacy name is required.')
    setSaving(true)
    setError(null)
    try {
      const res = await updateSalesLogAction({ id: sale.id, quantity: qty, pharmacy_name: pharmacy.trim(), log_date: logDate })
      if (!res.success) {
        setError(res.error || 'Could not save changes.')
        return
      }
      onSaved({
        id: sale.id,
        quantity: qty,
        pharmacy_name: pharmacy.trim(),
        log_date: logDate,
        total_value: res.sale?.total_value ?? total,
      })
      onClose()
    } catch (err) {
      setError(getErrorMessage(err) || 'Could not save changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-sale-title"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 10001, background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
      }}
    >
      <form
        onSubmit={handleSave}
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: '420px', background: '#fff', borderRadius: '1rem',
          boxShadow: '0 20px 40px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        <div style={{ padding: '0.85rem 1rem', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <h2 id="edit-sale-title" style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>Edit Sale</h2>
            <div style={{ fontSize: '0.75rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {sale.products?.name || 'Product'} · ₹{unitPrice.toLocaleString('en-IN')} / unit
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', background: '#F1F5F9', color: '#64748B', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.6rem' }}>
            <label style={LABEL}>
              Quantity
              <input type="number" inputMode="numeric" min={1} value={quantity} onChange={e => setQuantity(e.target.value)} style={INPUT} />
            </label>
            <label style={LABEL}>
              Date
              <input type="date" value={logDate} max={todayISTStr()} onChange={e => setLogDate(e.target.value)} style={INPUT} />
            </label>
          </div>
          <label style={LABEL}>
            Pharmacy / Chemist
            <input value={pharmacy} onChange={e => setPharmacy(e.target.value)} placeholder="Pharmacy name" style={INPUT} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.75rem', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534' }}>New total</span>
            <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#059669' }}>₹{total.toLocaleString('en-IN')}</span>
          </div>
          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: 700, color: '#DC2626' }}>
              <AlertCircle size={14} /> {error}
            </div>
          )}
        </div>

        <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid #E2E8F0', display: 'flex', gap: '0.5rem' }}>
          <button type="button" onClick={onClose} disabled={saving} style={{ height: '42px', padding: '0 1rem', borderRadius: '0.5rem', background: '#F1F5F9', color: '#475569', border: 'none', fontSize: '0.8125rem', fontWeight: 700, cursor: 'pointer' }}>
            Cancel
          </button>
          <button type="submit" disabled={saving} style={{ flex: 1, height: '42px', borderRadius: '0.5rem', background: saving ? '#94A3B8' : '#059669', color: '#fff', border: 'none', fontSize: '0.8125rem', fontWeight: 800, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
            <Save size={14} /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
