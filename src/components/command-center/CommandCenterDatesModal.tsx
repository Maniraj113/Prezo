// src/components/command-center/CommandCenterDatesModal.tsx
'use client'

import React from 'react'
import { formatDoctorDate } from './utils'
import { Modal } from '@/components/ui/Modal'
import { formatDoctorName } from '@/lib/doctorName'

interface Props {
  info: { doctorName: string; dates: string[] } | null
  onClose: () => void
}

export function CommandCenterDatesModal({ info, onClose }: Props) {
  return (
    <Modal
      open={!!info}
      onClose={onClose}
      title="Logged Call Dates"
      subtitle={info?.doctorName ? formatDoctorName(info.doctorName) : undefined}
      maxWidth={360}
      footer={
        <button
          type="button"
          onClick={onClose}
          style={{
            width: '100%',
            minHeight: 40,
            background: '#0F172A',
            color: '#fff',
            border: 'none',
            borderRadius: '0.5rem',
            fontSize: '0.8125rem',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          Close
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {(info?.dates || []).map((d, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.5rem 0.75rem',
              background: idx < 2 ? '#F0FDF4' : '#EFF6FF',
              border: `1px solid ${idx < 2 ? '#BBF7D0' : '#BFDBFE'}`,
              borderRadius: '0.375rem',
              fontSize: '0.75rem'
            }}
          >
            <span style={{ fontWeight: 800, color: idx < 2 ? '#166534' : '#1D4ED8' }}>
              Visit {idx + 1}
            </span>
            <span style={{ fontWeight: 600, color: '#0F172A' }}>
              {formatDoctorDate(d)}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  )
}
