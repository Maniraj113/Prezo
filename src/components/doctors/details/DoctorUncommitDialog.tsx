'use client'

import React from 'react'
import { AlertCircle } from 'lucide-react'
import { formatDoctorName } from '@/lib/doctorName'

interface DoctorUncommitDialogProps {
  doctorName: string
  isOpen: boolean
  isChangingCommitment: boolean
  onClose: () => void
  onConfirm: () => void
}

export function DoctorUncommitDialog({
  doctorName,
  isOpen,
  isChangingCommitment,
  onClose,
  onConfirm
}: DoctorUncommitDialogProps) {
  if (!isOpen) return null

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(15, 23, 42, 0.65)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 11500,
      padding: '1.5rem'
    }}>
      <div style={{
        background: '#fff',
        borderRadius: '1.75rem',
        padding: '2rem',
        maxWidth: '440px',
        width: '100%',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center'
      }}>
        <div style={{
          width: '56px',
          height: '56px',
          borderRadius: '1.25rem',
          background: '#FFF7ED',
          border: '1.5px solid #FDBA74',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '1.25rem'
        }}>
          <AlertCircle size={28} color="#EA580C" strokeWidth={2.5} />
        </div>

        <h3 style={{
          fontSize: '1.25rem',
          fontWeight: 900,
          color: '#0F172A',
          letterSpacing: '-0.02em',
          margin: '0 0 0.75rem 0'
        }}>
          Move to Uncommitted?
        </h3>

        <p style={{
          fontSize: '0.875rem',
          color: '#64748B',
          fontWeight: 600,
          lineHeight: 1.6,
          margin: '0 0 1.5rem 0'
        }}>
          Are you sure you want to move <strong style={{ color: '#0F172A', fontWeight: 800 }}>{formatDoctorName(doctorName)}</strong> to Uncommitted status?
          <br/><br/>
          <span style={{ fontSize: '0.8rem', color: '#B45309', background: '#FEF3C7', padding: '0.4rem 0.75rem', borderRadius: '0.5rem', display: 'inline-block' }}>
            ⚠️ Sales entry will be paused until recommitted. Prior commitment date and history are safely preserved in audit notes.
          </span>
        </p>

        <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isChangingCommitment}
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
            Keep Status
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isChangingCommitment}
            style={{
              flex: 1.5,
              height: '3.25rem',
              borderRadius: '1rem',
              background: '#EA580C',
              color: '#fff',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.875rem',
              cursor: isChangingCommitment ? 'wait' : 'pointer',
              boxShadow: '0 8px 16px rgba(234, 88, 12, 0.2)',
              transition: 'all 0.2s'
            }}
          >
            {isChangingCommitment ? 'Updating...' : 'Yes, Uncommit'}
          </button>
        </div>
      </div>
    </div>
  )
}
