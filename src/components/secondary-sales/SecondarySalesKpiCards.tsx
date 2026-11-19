// src/components/secondary-sales/SecondarySalesKpiCards.tsx
'use client'

import React from 'react'
import { TrendingUp, Gift, Store, ShieldCheck, AlertTriangle } from 'lucide-react'
import { formatIndianCurrency, formatIndianLakhs, formatIndianNumber } from './utils'

interface KpiData {
  totalSecValue: number
  totalFoValue: number
  totalGrossValue: number
  totalSecQty: number
  totalFoQty: number
  foRatioPercent: number
  activeStockistsCount: number
  totalStockistsCount: number
  coreBrandsSecValue: number
  coreBrandsFoValue: number
  nonCoreBrandsSecValue: number
  nonCoreBrandsFoValue: number
  coreContributionPercent: number
}

interface Props {
  kpis: KpiData
  divisionName?: string
}

export function SecondarySalesKpiCards({ kpis, divisionName }: Props) {
  const stockistCoverage = kpis.totalStockistsCount > 0
    ? ((kpis.activeStockistsCount / kpis.totalStockistsCount) * 100).toFixed(0)
    : '0'

  const scopeLabel = divisionName && divisionName !== 'ALL' ? divisionName : 'All Divisions'

  const cards = [
    {
      label: 'Secondary Sales (SEC)',
      value: formatIndianLakhs(kpis.totalSecValue),
      subtext: `${formatIndianNumber(kpis.totalSecQty)} paid units billed`,
      fullValue: formatIndianCurrency(kpis.totalSecValue),
      icon: TrendingUp,
      color: '#2563EB',
      bgColor: '#EFF6FF',
      borderColor: '#BFDBFE'
    },
    {
      label: 'Free Offer (FO) Value',
      value: formatIndianLakhs(kpis.totalFoValue),
      subtext: `${formatIndianNumber(kpis.totalFoQty)} units · ${kpis.foRatioPercent.toFixed(1)}% of SEC`,
      fullValue: formatIndianCurrency(kpis.totalFoValue),
      icon: Gift,
      color: '#7C3AED',
      bgColor: '#F5F3FF',
      borderColor: '#DDD6FE'
    },
    {
      label: 'FO Commercial Ratio',
      value: `${kpis.foRatioPercent.toFixed(1)}%`,
      subtext: kpis.foRatioPercent > 20 ? 'Moderate Commercial Ratio' : 'High Commercial Efficiency',
      fullValue: `Free Goods Ratio: ${kpis.foRatioPercent.toFixed(2)}%`,
      icon: kpis.foRatioPercent > 25 ? AlertTriangle : ShieldCheck,
      color: kpis.foRatioPercent > 25 ? '#DC2626' : '#EA580C',
      bgColor: kpis.foRatioPercent > 25 ? '#FEF2F2' : '#FFF7ED',
      borderColor: kpis.foRatioPercent > 25 ? '#FECACA' : '#FFEDD5'
    },
    {
      label: 'Active Stockists',
      value: `${kpis.activeStockistsCount} / ${kpis.totalStockistsCount}`,
      subtext: `${stockistCoverage}% Coverage (${scopeLabel})`,
      fullValue: `${kpis.activeStockistsCount} active billing stockists out of ${kpis.totalStockistsCount} registered master stockists`,
      icon: Store,
      color: '#0891B2',
      bgColor: '#ECFEFF',
      borderColor: '#A5F3FC'
    }
  ]

  return (
    <div className="sec-kpi-grid" style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      gap: '0.75rem'
    }}>
      <style>{`
        @media (max-width: 640px) {
          .sec-kpi-grid {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 0.5rem !important;
          }
          .sec-kpi-card {
            padding: 0.5rem 0.65rem !important;
          }
          .sec-kpi-value {
            font-size: 1.05rem !important;
          }
          .sec-kpi-label {
            font-size: 0.6875rem !important;
          }
          .sec-kpi-subtext {
            font-size: 0.625rem !important;
          }
        }
      `}</style>
      {cards.map((c, i) => {
        const IconComponent = c.icon
        return (
          <div
            key={i}
            className="sec-kpi-card"
            title={c.fullValue}
            style={{
              background: '#fff',
              border: `1px solid ${c.borderColor}`,
              borderRadius: '0.75rem',
              padding: '0.875rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              cursor: 'default'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)'
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.06)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none'
              e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.03)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <span className="sec-kpi-label" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', letterSpacing: '-0.01em' }}>
                {c.label}
              </span>
              <div style={{
                width: '24px',
                height: '24px',
                borderRadius: '0.375rem',
                background: c.bgColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <IconComponent size={13} color={c.color} />
              </div>
            </div>

            <div>
              <div className="sec-kpi-value" style={{
                fontSize: '1.25rem',
                fontWeight: 900,
                color: '#0F172A',
                lineHeight: 1.1,
                letterSpacing: '-0.02em',
                marginBottom: '0.2rem'
              }}>
                {c.value}
              </div>
              <div className="sec-kpi-subtext" style={{
                fontSize: '0.6875rem',
                fontWeight: 600,
                color: '#94A3B8',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {c.subtext}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
