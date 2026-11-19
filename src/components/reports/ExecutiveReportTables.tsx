// src/components/reports/ExecutiveReportTables.tsx
'use client'

import React from 'react'
import type { MissingRow } from '@/services/reportsScreen'
import { Eye } from 'lucide-react'

interface Props {
  activeTab: string
  paginatedItems: MissingRow[]
  /** Loads the rep's doctors and opens the drill-down */
  onOpenDrilldown: (row: { repId: string; repName: string; headquarters?: string; territory: string; division: string; areaManagerName: string }) => void
}

export function ExecutiveReportTables({
  activeTab,
  paginatedItems,
  onOpenDrilldown
}: Props) {
  return (
    <>
      {activeTab === 'missing_details' && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.6875rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.875rem 1.25rem' }}>Headquarter & Division</th>
                <th style={{ padding: '0.875rem 1rem' }}>Assigned Rep</th>
                <th style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>Total Doctors</th>
                <th style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>With Birthday</th>
                <th style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>Missing Birthday %</th>
                <th style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>With Anniversary</th>
                <th style={{ padding: '0.875rem 1.25rem', textAlign: 'center' }}>Missing Anniversary %</th>
                <th style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>Missing List</th>
              </tr>
            </thead>
            <tbody>
              {(paginatedItems as MissingRow[]).map((item, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9', background: idx % 2 === 0 ? '#fff' : '#FAFAFA' }}>
                  <td style={{ padding: '0.875rem 1.25rem', fontWeight: 800, color: '#0F172A' }}>
                    {item.headquarters || item.territory} ({item.division})
                  </td>
                  <td style={{ padding: '0.875rem 1rem', fontWeight: 600, color: '#334155' }}>
                    {item.repName}
                  </td>
                  <td style={{ padding: '0.875rem 1rem', textAlign: 'center', fontWeight: 700 }}>
                    {item.totalDoctors}
                  </td>
                  <td style={{ padding: '0.875rem 1rem', textAlign: 'center', color: '#16A34A', fontWeight: 700 }}>
                    {item.withBirthday}
                  </td>
                  <td style={{ padding: '0.875rem 1rem', textAlign: 'center', fontWeight: 700, color: item.missingBirthdayPct > 50 ? '#DC2626' : '#0F172A' }}>
                    {item.missingBirthdayPct}%
                  </td>
                  <td style={{ padding: '0.875rem 1rem', textAlign: 'center', color: '#16A34A', fontWeight: 700 }}>
                    {item.withAnniversary}
                  </td>
                  <td style={{ padding: '0.875rem 1.25rem', textAlign: 'center', fontWeight: 700, color: item.missingAnniversaryPct > 50 ? '#DC2626' : '#0F172A' }}>
                    {item.missingAnniversaryPct}%
                  </td>
                  <td style={{ padding: '0.875rem 1rem', textAlign: 'center' }}>
                    {item.missingCount > 0 && (
                      <button
                        onClick={() => onOpenDrilldown(item)}
                        style={{
                          padding: '0.25rem 0.5rem',
                          background: '#F1F5F9',
                          border: '1px solid #E2E8F0',
                          borderRadius: '0.375rem',
                          fontSize: '0.6875rem',
                          fontWeight: 700,
                          color: '#3B6FFF',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem'
                        }}
                      >
                        <Eye size={12} /> View ({item.missingCount})
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </>
  )
}
