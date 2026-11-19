'use client'

import React from 'react'
import { Doctor } from '@/types/database'
import { Plus, ShoppingBag } from 'lucide-react'

interface DoctorActionFooterProps {
  doctor: Doctor
  isEditing: boolean
  saving: boolean
  onCancelEdit: () => void
  onSaveEdit: () => void
  onLogVisitClick: () => void
  onRecordSalesClick?: () => void
}

export function DoctorActionFooter({
  isEditing,
  saving,
  onCancelEdit,
  onSaveEdit,
  onLogVisitClick,
  onRecordSalesClick
}: DoctorActionFooterProps) {
  return (
    <div style={{
      padding: '1rem 1.5rem',
      background: '#fff',
      borderTop: '1px solid #F1F5F9',
      display: 'flex',
      gap: '0.75rem',
      flexShrink: 0,
      paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      alignItems: 'center'
    }}>
      {isEditing ? (
        <>
          <button
            onClick={onCancelEdit}
            style={{
              flex: 1,
              padding: '1rem',
              borderRadius: '1rem',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              color: '#64748B',
              fontWeight: 800,
              fontSize: '0.9375rem',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            onClick={onSaveEdit}
            disabled={saving}
            style={{
              flex: 2,
              padding: '1rem',
              borderRadius: '1rem',
              background: '#0D1117',
              color: '#fff',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.9375rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem'
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </>
      ) : (
        <div style={{ display: 'flex', width: '100%', alignItems: 'center', gap: '0.625rem' }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onLogVisitClick();
            }}
            style={{
              flex: 1,
              height: '2.875rem',
              borderRadius: '0.75rem',
              background: '#2563EB',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              gap: '0.375rem',
              color: '#FFFFFF',
              border: 'none',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.28)',
              transition: 'all 0.15s ease'
            }}
            className="hover-lift"
          >
            <Plus size={16} color="#FFFFFF" strokeWidth={3} />
            <span style={{ fontSize: '0.875rem', fontWeight: 800 }}>Log Visit</span>
          </button>
          {onRecordSalesClick && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRecordSalesClick();
              }}
              style={{
                flex: 1,
                height: '2.875rem',
                borderRadius: '0.75rem',
                background: '#059669',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: '0.375rem',
                color: '#FFFFFF',
                border: 'none',
                boxShadow: '0 2px 8px rgba(5, 150, 105, 0.28)',
                transition: 'all 0.15s ease'
              }}
              className="hover-lift"
            >
              <ShoppingBag size={16} color="#FFFFFF" strokeWidth={2.5} />
              <span style={{ fontSize: '0.875rem', fontWeight: 800 }}>Record Sales</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
