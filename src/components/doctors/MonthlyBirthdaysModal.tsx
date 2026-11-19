'use client'
// src/components/doctors/MonthlyBirthdaysModal.tsx
// Bounded pagination modal for monthly doctor birthdays

import React, { useState, useMemo } from 'react'
import { X, Search } from 'lucide-react'
import { Doctor } from '@/types/database'

import { Pagination } from '@/components/ui/Pagination'
import { useModalBehavior } from '@/components/ui/Modal'
import { DoctorName } from '@/components/doctors/DoctorName'
import { isCommittedDoctor } from '@/lib/doctorCommitment'

interface BirthdayDoctorItem {
  doctor: Doctor
  day: number
  isToday: boolean
}

interface MonthlyBirthdaysModalProps {
  isOpen: boolean
  onClose: () => void
  birthdays: BirthdayDoctorItem[]
  monthName: string
  onSelectDoctor: (doctorName: string) => void
  committedDoctorIds?: string[]
}

const PAGE_SIZE = 10

export function MonthlyBirthdaysModal({
  isOpen,
  onClose,
  birthdays,
  monthName,
  onSelectDoctor,
  committedDoctorIds = []
}: MonthlyBirthdaysModalProps) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filteredBirthdays = useMemo(() => {
    const q = search.toLowerCase().trim()
    const list = !q
      ? birthdays
      : birthdays.filter(({ doctor }) => {
          const matchName = doctor.name.toLowerCase().includes(q)
          const matchSpecialty = doctor.specialty?.toLowerCase().includes(q)
          const matchArea = doctor.area?.toLowerCase().includes(q)
          return matchName || matchSpecialty || matchArea
        })

    return [...list].sort((a, b) => {
      // Today's birthdays strictly at the very top
      if (a.isToday && !b.isToday) return -1
      if (!a.isToday && b.isToday) return 1
      return a.day - b.day
    })
  }, [birthdays, search])

  const totalRecords = filteredBirthdays.length
  const totalPages = Math.ceil(totalRecords / PAGE_SIZE) || 1
  const currentPage = Math.min(page, totalPages)

  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredBirthdays.slice(start, start + PAGE_SIZE)
  }, [filteredBirthdays, currentPage])

  // Escape to close, background scroll lock, focus restore
  useModalBehavior(onClose, !(!isOpen))
  if (!isOpen) return null

  const handleSearchChange = (val: string) => {
    setSearch(val)
    setPage(1)
  }

  return (
    <div role="dialog" aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '90vh',
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'fadeInUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1rem 1.25rem',
          borderBottom: '1px solid #E2E8F0',
          background: 'linear-gradient(135deg, #FFFDF7 0%, #FFFBEB 100%)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>🎂</span>
            <div>
              <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#92400E', margin: 0 }}>
                {monthName} Birthdays
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#B45309', margin: '0.1rem 0 0', fontWeight: 600 }}>
                {birthdays.length} doctors celebrating this month
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#92400E',
              padding: '0.35rem',
              borderRadius: '0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Search Bar */}
        <div style={{ padding: '0.75rem 1.25rem', borderBottom: '1px solid #F1F5F9' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '0.65rem',
            padding: '0.45rem 0.75rem'
          }}>
            <Search size={16} color="#94A3B8" />
            <input
              type="text"
              placeholder="Search birthday doctors..."
              value={search}
              onChange={e => handleSearchChange(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                width: '100%',
                fontSize: '0.8125rem',
                color: '#0F172A',
                fontWeight: 500
              }}
            />
            {search && (
              <button
                onClick={() => handleSearchChange('')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  color: '#94A3B8'
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Doctor List */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0.75rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem'
        }}>
          {paginatedList.length === 0 ? (
            <div style={{
              padding: '2.5rem 1rem',
              textAlign: 'center',
              color: '#94A3B8',
              fontSize: '0.8125rem'
            }}>
              No birthday doctors found matching &quot;{search}&quot;
            </div>
          ) : (
            paginatedList.map(({ doctor, day, isToday }) => {
              const isCommitted = Boolean(
                doctor.converted_date ||
                committedDoctorIds.includes(doctor.id) ||
                doctor.prescribing_status === 'committed'
              )

              return (
                <div
                  key={doctor.id}
                  onClick={() => {
                    onSelectDoctor(doctor.name)
                    onClose()
                  }}
                  className="active-press"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '0.75rem',
                    background: isToday ? '#FFFBEB' : '#FFFFFF',
                    border: isToday ? '1.5px solid #FDE68A' : '1px solid #E2E8F0',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: isToday ? '#FEF3C7' : '#F1F5F9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.8125rem',
                      fontWeight: 800,
                      color: isToday ? '#B45309' : '#475569',
                      flexShrink: 0
                    }}>
                      {day}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        <DoctorName name={doctor.name} classification={doctor.classification} committed={isCommitted || isCommittedDoctor(doctor)} style={{ fontSize: '0.875rem' }} />
                        {isToday && (
                          <span style={{
                            padding: '0.1rem 0.4rem',
                            borderRadius: '999px',
                            background: '#F59E0B',
                            color: '#FFFFFF',
                            fontSize: '0.625rem',
                            fontWeight: 800
                          }}>
                            TODAY 🎂
                          </span>
                        )}
                      </div>
                      <p style={{
                        fontSize: '0.75rem',
                        color: '#64748B',
                        margin: '0.1rem 0 0',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {doctor.specialty || 'General'} {doctor.area ? `· ${doctor.area}` : ''}
                      </p>
                    </div>
                  </div>

                  <span style={{
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    color: '#3B6FFF',
                    flexShrink: 0,
                    marginLeft: '0.5rem'
                  }}>
                    View →
                  </span>
                </div>
              )
            })
          )}
        </div>

        {/* Footer with Mandatory 10-Item Bounded Pagination */}
        {totalRecords > 0 && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={totalRecords}
            onPageChange={setPage}
            label="Records"
          />
        )}
      </div>
    </div>
  )
}

