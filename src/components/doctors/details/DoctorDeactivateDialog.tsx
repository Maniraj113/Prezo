'use client'

import React from 'react'
import { AlertCircle } from 'lucide-react'
import { formatDoctorName } from '@/lib/doctorName'

interface DoctorDeactivateDialogProps {
  doctorName: string
  isOpen: boolean
  saving: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DoctorDeactivateDialog({
  doctorName,
  isOpen,
  saving,
  onClose,
  onConfirm
}: DoctorDeactivateDialogProps) {
  if (!isOpen) return null

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 11000,
        background: 'rgba(15, 23, 42, 0.4)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        animation: 'modalFadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }} 
      onClick={onClose}
    >
      <div 
        style={{
          width: '100%',
          maxWidth: '440px',
          background: '#fff',
          borderRadius: '2rem',
          padding: '2.25rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 40px rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          position: 'relative',
          animation: 'modalFadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '1.25rem',
          background: '#FFF5F5',
          border: '1px solid #FED7D7',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '1.5rem'
        }}>
          <AlertCircle size={28} color="#E53E3E" strokeWidth={2.5} />
        </div>

        <h3 style={{
          fontSize: '1.25rem',
          fontWeight: 900,
          color: '#0F172A',
          letterSpacing: '-0.02em',
          margin: '0 0 0.75rem 0'
        }}>
          Deactivate Doctor?
        </h3>

        <p style={{
          fontSize: '0.875rem',
          color: '#64748B',
          fontWeight: 600,
          lineHeight: 1.6,
          margin: '0 0 2rem 0'
        }}>
          Are you sure you want to deactivate <strong style={{ color: '#0F172A', fontWeight: 800 }}>{formatDoctorName(doctorName)}</strong>? This will immediately remove them from all active lists and directories.
        </p>

        <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              height: '3.25rem',
              borderRadius: '1rem',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              color: '#64748B',
              fontWeight: 800,
              fontSize: '0.875rem',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving}
            style={{
              flex: 1.5,
              height: '3.25rem',
              borderRadius: '1rem',
              background: '#E53E3E',
              color: '#fff',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.875rem',
              cursor: 'pointer',
              boxShadow: '0 8px 16px rgba(229, 62, 62, 0.2)',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem'
            }}
          >
            {saving ? 'Processing...' : 'Yes, Deactivate'}
          </button>
        </div>
      </div>
    </div>
  )
}
