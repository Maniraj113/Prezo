// src/components/secondary-sales/SecondarySalesEntryForm.tsx
'use client'

import { isCoreProduct } from '@/lib/config/tenant'
import React, { useState, useEffect, useMemo } from 'react'
import { Save, CheckCircle2, AlertCircle, RefreshCw, Calendar, Layers, Search, ChevronDown, ChevronUp, Stethoscope } from 'lucide-react'
import { Product, Stockist, Doctor } from '@/types/database'
import { submitStockistSecondaryReport, addNewStockist, getStockistReportEntries } from '@/app/dashboard/secondary-sales/actions'
import { formatIndianCurrency, formatIndianLakhs, formatIndianNumber, formatMonthLabel } from './utils'
import { useOnChange } from '@/lib/hooks'
import { getErrorMessage } from '@/lib/utils'
import { formatDoctorName } from '@/lib/doctorName'

interface ProductRowState {
  productName: string
  category: string
  nrv: number
  secQty: number
  foQty: number
}

interface Props {
  userRole: string
  userDivision?: string
  userHeadquarters?: string
  products: Product[]
  stockists: Stockist[]
  availableMonths: string[]
  initialMonth: string
  onSubmissionSuccess?: () => void
  doctors?: Doctor[]
  doctorPharmacyMap?: Record<string, string[]>
  teamReps?: { id: string; name: string; headquarters?: string | null; territory?: string | null; division: string | null }[]
}

export function SecondarySalesEntryForm({
  userRole,
  userDivision,
  userHeadquarters,
  products,
  stockists,
  availableMonths,
  initialMonth,
  onSubmissionSuccess,
  doctors = [],
  doctorPharmacyMap = {},
  teamReps = []
}: Props) {

  const currentISTMonth = useMemo(() => {
    const nowIST = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
    return `${nowIST.getFullYear()}-${String(nowIST.getMonth() + 1).padStart(2, '0')}`
  }, [])

  // Form State
  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth || currentISTMonth)
  const [selectedRepId, setSelectedRepId] = useState<string>(() => {
    if (teamReps && teamReps.length > 0) {
      return teamReps[0].id
    }
    return ''
  })

  // Filter doctors by selected representative if teamReps is provided
  const availableDoctors = useMemo(() => {
    if (teamReps && teamReps.length > 0 && selectedRepId) {
      const list = doctors.filter(d => (d.assigned_rep_id || d.rep_employee_id) === selectedRepId)
      return list.length > 0 ? list : doctors
    }
    return doctors
  }, [doctors, teamReps, selectedRepId])

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(() => availableDoctors[0]?.id || '')

  useOnChange([availableDoctors, selectedDoctorId], () => {
    if (availableDoctors.length > 0) {
      if (!availableDoctors.some(d => d.id === selectedDoctorId)) {
        setSelectedDoctorId(availableDoctors[0].id)
      }
    } else {
      setSelectedDoctorId('')
    }
  })

  const selectedDoctor = useMemo(() => {
    return availableDoctors.find(d => d.id === selectedDoctorId) || availableDoctors[0] || null
  }, [availableDoctors, selectedDoctorId])

  const [selectedDivision, setSelectedDivision] = useState<string>(() => {
    if (selectedDoctor?.division) {
      return selectedDoctor.division.charAt(0).toUpperCase() + selectedDoctor.division.slice(1).toLowerCase()
    }
    if (userDivision && userDivision.toLowerCase() !== 'meuamor') {
      return userDivision.charAt(0).toUpperCase() + userDivision.slice(1).toLowerCase()
    }
    return 'Alpha'
  })

  // Available headquarters based on division
  const availableHeadquarters = useMemo(() => {
    const list = new Set<string>()
    stockists.forEach(s => {
      if ((s.division || '').toLowerCase() === selectedDivision.toLowerCase()) {
        list.add(s.headquarters)
      }
    })
    return Array.from(list).sort()
  }, [stockists, selectedDivision])

  // Match user's headquarters flexibly (e.g. TIRUNELVELI matching TNLY-NGKL or TIRUNELVELI)
  const resolvedHeadquarters = useMemo(() => {
    if (userHeadquarters) {
      const match = availableHeadquarters.find(
        t => t.toUpperCase() === userHeadquarters.toUpperCase() ||
             (userHeadquarters.toUpperCase().includes('TIRUNEL') && (t.includes('TIRUNEL') || t.includes('TNLY'))) ||
             (userHeadquarters.toUpperCase().includes('MADURAI') && t.includes('MADURAI')) ||
             (userHeadquarters.toUpperCase().includes('ERODE') && t.includes('ERODE')) ||
             (userHeadquarters.toUpperCase().includes('COIM') && t.includes('COIM')) ||
             (userHeadquarters.toUpperCase().includes('THANJ') && (t.includes('THANJ') || t.includes('TANJ')))
      )
      if (match) return match
    }
    return availableHeadquarters[0] || 'CHENNAI'
  }, [availableHeadquarters, userHeadquarters])

  const [selectedHeadquarters, setSelectedHeadquarters] = useState<string>(resolvedHeadquarters)

  // Stockists for selected division & headquarters (flexible matching for alias HQ names)
  const filteredStockists = useMemo(() => {
    const list = stockists.filter(s => {
      const divMatch = (s.division || '').toLowerCase() === selectedDivision.toLowerCase()
      if (!divMatch) return false
      const sHq = s.headquarters.toUpperCase()
      const selHq = selectedHeadquarters.toUpperCase()
      return sHq === selHq ||
        (selHq.includes('TIRUNEL') && (sHq.includes('TIRUNEL') || sHq.includes('TNLY'))) ||
        (selHq.includes('MADURAI') && sHq.includes('MADURAI')) ||
        (selHq.includes('ERODE') && sHq.includes('ERODE')) ||
        (selHq.includes('COIM') && sHq.includes('COIM')) ||
        (selHq.includes('THANJ') && (sHq.includes('THANJ') || sHq.includes('TANJ')))
    })

    // Deduplicate by stockist name
    const unique = new Map<string, Stockist>()
    list.forEach(s => {
      if (!unique.has(s.name.toUpperCase())) {
        unique.set(s.name.toUpperCase(), s)
      }
    })
    return Array.from(unique.values())
  }, [stockists, selectedDivision, selectedHeadquarters])

  const [selectedStockist, setSelectedStockist] = useState<string>(() => {
    return filteredStockists[0]?.name || ''
  })

  // Ensure default stockist is selected once loaded
  useOnChange([filteredStockists, selectedStockist], () => {
    if (!selectedStockist && filteredStockists.length > 0) {
      setSelectedStockist(filteredStockists[0].name)
    }
  })

  // Sync initialMonth from parent header if it changes
  useOnChange([initialMonth], () => {
    if (initialMonth && initialMonth !== selectedMonth) {
      setSelectedMonth(initialMonth)
    }
  })

  // Auto-populate division and headquarters from selected doctor (Requirement #11.a)
  useOnChange([selectedDoctor], () => {
    if (selectedDoctor) {
      if (selectedDoctor.division) {
        const divFormatted = selectedDoctor.division.charAt(0).toUpperCase() + selectedDoctor.division.slice(1).toLowerCase()
        setSelectedDivision(divFormatted)
      }
      const docHq = selectedDoctor.headquarters || selectedDoctor.territory
      if (docHq) {
        setSelectedHeadquarters(docHq)
      }
    }
  })

  // Update selected headquarters when division changes
  useOnChange([selectedDivision, resolvedHeadquarters], () => {
    setSelectedHeadquarters(resolvedHeadquarters)
  })

  // Keep selectedStockist valid without infinite loop: depend on stockist names string
  const stockistNamesKey = useMemo(() => {
    return filteredStockists.map(s => s.name).join('|')
  }, [filteredStockists])

  useOnChange([stockistNamesKey], () => {
    if (selectedStockist === '__ALL__') return
    const exists = filteredStockists.some(s => s.name === selectedStockist)
    if (!exists) {
      const fallback = filteredStockists[0]?.name || '__ALL__'
      if (fallback !== selectedStockist) {
        setSelectedStockist(fallback)
      }
    }
  })

  // Products for selected division
  const divisionProducts = useMemo(() => {
    return products.filter(p => (p.division || '').toLowerCase() === selectedDivision.toLowerCase())
  }, [products, selectedDivision])

  // Entry Table State: Map product_name -> { secQty, foQty }
  const [rowStates, setRowStates] = useState<Record<string, { secQty: number; foQty: number }>>({})
  const [notes, setNotes] = useState('')
  const [isLoadingExisting, setIsLoadingExisting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [inspectingProduct, setInspectingProduct] = useState<{
    name: string
    nrv: number
    secQty: number
    foQty: number
    secValue: number
    foValue: number
    totalValue: number
  } | null>(null)

  // Stockist Modal State
  const [isAddStockistModalOpen, setIsAddStockistModalOpen] = useState(false)
  const [newStockistName, setNewStockistName] = useState('')
  const [newStockistPhone, setNewStockistPhone] = useState('')

  // Pharmacy / Chemist State (Scoped strictly to the selected doctor)
  const [sessionAddedPharmacies, setSessionAddedPharmacies] = useState<Record<string, string[]>>({})

  const doctorPharmacies = useMemo(() => {
    if (!selectedDoctorId) return []
    const fromDb = doctorPharmacyMap[selectedDoctorId] || []
    const fromSession = sessionAddedPharmacies[selectedDoctorId] || []
    return Array.from(new Set([...fromDb, ...fromSession]))
  }, [selectedDoctorId, doctorPharmacyMap, sessionAddedPharmacies])

  const [selectedPharmacy, setSelectedPharmacy] = useState<string>(() => {
    return doctorPharmacies[0] || ''
  })

  // Whenever selected doctor changes, auto-populate the pharmacy linked to that doctor
  useOnChange([selectedDoctorId, doctorPharmacies], () => {
    if (doctorPharmacies.length > 0) {
      if (!selectedPharmacy || !doctorPharmacies.includes(selectedPharmacy)) {
        setSelectedPharmacy(doctorPharmacies[0])
      }
    } else {
      setSelectedPharmacy('')
    }
  })

  const [isAddPharmacyModalOpen, setIsAddPharmacyModalOpen] = useState(false)
  const [newPharmacyName, setNewPharmacyName] = useState('')

  // Normalization matcher for Excel product name variations
  const matchCatalogProduct = (entryName: string, catalogProducts: Product[]): Product | undefined => {
    const normalize = (s: string) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    const normEntry = normalize(entryName)

    // 1. Exact catalog name or normalized name
    const exact = catalogProducts.find(p => p.name === entryName || normalize(p.name) === normEntry)
    if (exact) return exact

    // 2. Specialized fuzzy aliases for known pharma variations in Excel
    return catalogProducts.find(p => {
      const normP = normalize(p.name)
      if (normEntry.startsWith('REJUMINSSY') && normP.startsWith('REJUMINSSY')) return true
      if (normEntry.startsWith('FSAF') && normP.startsWith('FSAF')) return true
      if (normEntry.startsWith('3DFORTEDROP') && normP.startsWith('3DFORTEDROP')) return true
      if (normEntry.startsWith('3DFORTESYR') && normP.startsWith('3DFORTESYR')) return true
      if (normEntry.startsWith('ALTAMOXXDUO') && normP.startsWith('ALTAMOXXDUO')) return true
      if (normEntry.startsWith('FERMAXXTAB') && normP.startsWith('FERMAXXTAB')) return true
      if (normEntry.startsWith('FERMAXXSUS') && normP.startsWith('FERMAXXSUS')) return true
      if (normEntry.startsWith('FERMAXXDROP') && normP.startsWith('FERMAXXDROP')) return true
      if (normEntry.startsWith('BONESALIC') && normP.startsWith('BONESALIC')) return true
      if (normEntry.startsWith('NEUROTIDE') && normP.startsWith('NEUROTIDE') && normEntry.slice(-2) === normP.slice(-2)) return true
      return false
    })
  }

  // Load existing entries ONLY when stockist, headquarters, division or month primitive values change
  useEffect(() => {
    if (!selectedStockist) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the saved report when the stockist/month changes (async fetch with cancellation)
      setRowStates({})
      return
    }

    let isMounted = true
    setIsLoadingExisting(true)

    getStockistReportEntries(selectedDivision, selectedHeadquarters, selectedStockist, selectedMonth)
      .then(res => {
        if (!isMounted) return
        if (res.success && res.entries.length > 0) {
          const map: Record<string, { secQty: number; foQty: number }> = {}
          res.entries.forEach((e) => {
            const matched = matchCatalogProduct(e.product_name, divisionProducts)
            const key = matched ? matched.name : e.product_name
            if (!map[key]) {
              map[key] = { secQty: 0, foQty: 0 }
            }
            map[key].secQty += (e.sec_qty || 0)
            map[key].foQty += (e.fo_qty || 0)
          })
          setRowStates(map)
          setNotes(res.entries[0]?.notes || '')
        } else {
          setRowStates({})
          setNotes('')
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingExisting(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedDivision, selectedHeadquarters, selectedStockist, selectedMonth, divisionProducts])

  // Handle cell input change
  const handleQtyChange = (productName: string, field: 'secQty' | 'foQty', valueStr: string) => {
    const val = Math.max(0, parseInt(valueStr || '0', 10) || 0)
    setRowStates(prev => ({
      ...prev,
      [productName]: {
        secQty: field === 'secQty' ? val : (prev[productName]?.secQty || 0),
        foQty: field === 'foQty' ? val : (prev[productName]?.foQty || 0)
      }
    }))
  }

  // Live Calculations
  const calculatedRows = useMemo(() => {
    return divisionProducts.map(p => {
      const state = rowStates[p.name] || { secQty: 0, foQty: 0 }
      const nrv = Number(p.mrp) || 0
      // Core brands per division come from tenant settings (coreProducts)
      const isCore = isCoreProduct(p.division, p.name, p.notes === 'core' || p.notes === 'core_product')
      const secValue = Math.round(state.secQty * nrv * 100) / 100
      const foValue = Math.round(state.foQty * nrv * 100) / 100
      const totalValue = Math.round((secValue + foValue) * 100) / 100

      return {
        product: p,
        category: isCore ? 'Core Brands' : 'Non Core Brands',
        nrv,
        secQty: state.secQty,
        foQty: state.foQty,
        secValue,
        foValue,
        totalValue
      }
    })
  }, [divisionProducts, rowStates])

  // Group by category: Core Brands first, then Non Core Brands
  const coreRows = useMemo(() => calculatedRows.filter(r => r.category === 'Core Brands'), [calculatedRows])
  const nonCoreRows = useMemo(() => calculatedRows.filter(r => r.category === 'Non Core Brands'), [calculatedRows])

  // Brand search filter & mutual accordion state (one expanded, other collapsed, or none)
  const [productFilter, setProductFilter] = useState('')
  const [activeBrandTab, setActiveBrandTab] = useState<'core' | 'non_core' | 'none'>('core')

  const filteredCoreRows = useMemo(() => {
    if (!productFilter.trim()) return coreRows
    const q = productFilter.toLowerCase().trim()
    return coreRows.filter(r => r.product.name.toLowerCase().includes(q))
  }, [coreRows, productFilter])

  const filteredNonCoreRows = useMemo(() => {
    if (!productFilter.trim()) return nonCoreRows
    const q = productFilter.toLowerCase().trim()
    return nonCoreRows.filter(r => r.product.name.toLowerCase().includes(q))
  }, [nonCoreRows, productFilter])

  // Summary totals
  const totals = useMemo(() => {
    let totSecQ = 0, totFoQ = 0, totSecV = 0, totFoV = 0
    let coreSecV = 0, nonCoreSecV = 0

    calculatedRows.forEach(r => {
      totSecQ += r.secQty
      totFoQ += r.foQty
      totSecV += r.secValue
      totFoV += r.foValue
      if (r.category === 'Core Brands') coreSecV += r.secValue
      else nonCoreSecV += r.secValue
    })

    return {
      totSecQ,
      totFoQ,
      totSecV: Math.round(totSecV * 100) / 100,
      totFoV: Math.round(totFoV * 100) / 100,
      grandTotal: Math.round((totSecV + totFoV) * 100) / 100,
      coreSecV: Math.round(coreSecV * 100) / 100,
      nonCoreSecV: Math.round(nonCoreSecV * 100) / 100,
      hasData: totSecQ > 0 || totFoQ > 0
    }
  }, [calculatedRows])

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    let stockistToSubmit = selectedStockist
    if (!stockistToSubmit || stockistToSubmit === '__ALL__') {
      stockistToSubmit = filteredStockists[0]?.name || 'DIRECT'
      setSelectedStockist(stockistToSubmit)
    }

    setIsSaving(true)
    setToast(null)

    try {
      const payloadEntries = calculatedRows.map(r => ({
        product_name: r.product.name,
        category: r.category,
        nrv: r.nrv,
        sec_qty: r.secQty,
        fo_qty: r.foQty
      }))

      const res = await submitStockistSecondaryReport({
        division: selectedDivision,
        headquarters: selectedHeadquarters,
        stockist_name: stockistToSubmit || selectedStockist,
        month_year: selectedMonth,
        entries: payloadEntries,
        notes,
        doctor_id: selectedDoctorId || undefined,
        pharmacy_name: selectedPharmacy || undefined,
        rep_id: selectedRepId || selectedDoctor?.assigned_rep_id || undefined
      })

      if (res.success) {
        setToast({
          message: `✓ Secondary sales report for ${selectedStockist} (${selectedPharmacy || 'Chemist'}) successfully submitted! Total: ${formatIndianLakhs(totals.totSecV)} SEC`,
          type: 'success'
        })
        if (onSubmissionSuccess) onSubmissionSuccess()
      } else {
        setToast({ message: res.error || 'Failed to submit report', type: 'error' })
      }
    } catch (err) {
      setToast({ message: getErrorMessage(err) || 'Submission error', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  // Quick Add Pharmacy / Chemist (Retail)
  const handleAddNewPharmacy = () => {
    if (!newPharmacyName.trim()) return
    const name = newPharmacyName.trim().toUpperCase()
    if (selectedDoctorId) {
      setSessionAddedPharmacies(prev => ({
        ...prev,
        [selectedDoctorId]: Array.from(new Set([...(prev[selectedDoctorId] || []), name]))
      }))
    }
    setSelectedPharmacy(name)
    setNewPharmacyName('')
    setIsAddPharmacyModalOpen(false)
    setToast({ message: `✓ Added and linked pharmacy: ${name} to ${selectedDoctor?.name || 'doctor'}`, type: 'success' })
  }

  // Quick Add Stockist (Wholesale Distributor)
  const handleAddNewStockist = async () => {
    if (!newStockistName.trim()) return
    const res = await addNewStockist({
      name: newStockistName,
      headquarters: selectedHeadquarters,
      division: selectedDivision,
      phone: newStockistPhone
    })

    if (res.success && res.stockist) {
      const createdName = res.stockist.name.toUpperCase()
      setSelectedStockist(createdName)
      setIsAddStockistModalOpen(false)
      setNewStockistName('')
      setNewStockistPhone('')
      setToast({ message: `✓ Added new stockist: ${createdName}`, type: 'success' })
      if (onSubmissionSuccess) onSubmissionSuccess()
    } else {
      alert(res.error || 'Failed to add stockist')
    }
  }

  // Native Mobile Product Row Card (Zero Horizontal Scroll, Pixel-Perfect Layout)
  const renderProductMobileCard = (r: typeof calculatedRows[0], index: number) => {
    return (
      <div
        key={r.product.name}
        style={{
          padding: '0.625rem 0.75rem',
          borderBottom: '1px solid #F1F5F9',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem',
          background: '#fff'
        }}
      >
        {/* Top: Product Name + NRV on same line + Live Calculated Line Total */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ minWidth: 0, flex: 1, display: 'flex', alignItems: 'baseline', gap: '0.35rem' }}>
            <span style={{
              fontSize: '0.875rem',
              fontWeight: 800,
              color: '#0F172A',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }} title={r.product.name}>
              {r.product.name}
            </span>
            <span style={{ fontSize: '0.6875rem', color: '#64748B', fontWeight: 700, flexShrink: 0 }}>
              ₹{r.nrv.toFixed(2)}
            </span>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 800, color: r.totalValue > 0 ? '#059669' : '#94A3B8' }}>
              {r.totalValue > 0 ? formatIndianCurrency(r.totalValue) : '—'}
            </span>
          </div>
        </div>

        {/* Bottom: Touch Inputs for SEC & FO + Value Breakdown Button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
            {/* SEC Units Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flex: 1 }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#1D4ED8', minWidth: '24px' }}>SEC</span>
              <input
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="0"
                disabled={selectedStockist === '__ALL__'}
                value={r.secQty || ''}
                onChange={(e) => handleQtyChange(r.product.name, 'secQty', e.target.value)}
                placeholder="0"
                aria-label={`${r.product.name} SEC quantity`}
                style={{
                  width: '100%',
                  height: '40px',
                  minHeight: '40px',
                  borderRadius: '0.5rem',
                  border: '1.5px solid #93C5FD',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  color: '#1E3A8A',
                  outline: 'none',
                  background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.secQty > 0 ? '#EFF6FF' : '#fff'),
                  cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                }}
              />
            </div>

            {/* Free Offer Units Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flex: 1 }}>
              <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#6D28D9', minWidth: '20px' }}>FO</span>
              <input
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="0"
                disabled={selectedStockist === '__ALL__'}
                value={r.foQty || ''}
                onChange={(e) => handleQtyChange(r.product.name, 'foQty', e.target.value)}
                placeholder="0"
                aria-label={`${r.product.name} FO quantity`}
                style={{
                  width: '100%',
                  height: '40px',
                  minHeight: '40px',
                  borderRadius: '0.5rem',
                  border: '1.5px solid #C4B5FD',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  color: '#5B21B6',
                  outline: 'none',
                  background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.foQty > 0 ? '#F5F3FF' : '#fff'),
                  cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                }}
              />
            </div>
          </div>

          {/* Quick Value Breakdown Popup Button */}
          <button
            type="button"
            onClick={() => setInspectingProduct({
              name: r.product.name,
              nrv: r.nrv,
              secQty: r.secQty,
              foQty: r.foQty,
              secValue: r.secValue,
              foValue: r.foValue,
              totalValue: r.totalValue
            })}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '0.375rem',
              border: '1px solid #CBD5E1',
              background: '#F8FAFC',
              color: '#2563EB',
              fontWeight: 800,
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
            title="View Product Value Details"
          >
            ₹
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Toast Alert */}
      {toast && (
        <div style={{
          padding: '0.875rem 1rem',
          borderRadius: '0.5rem',
          background: toast.type === 'success' ? '#ECFDF5' : '#FEF2F2',
          border: `1px solid ${toast.type === 'success' ? '#A7F3D0' : '#FECACA'}`,
          color: toast.type === 'success' ? '#065F46' : '#991B1B',
          fontSize: '0.8125rem',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 900 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Control Bar: Division, HQ, Stockist, Month */}
      <div style={{
        background: '#fff',
        borderRadius: '0.875rem',
        padding: '1.25rem',
        border: '1px solid #E2E8F0',
        boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        {/* S-02: Exactly three controls: Month, Stockist, Doctor */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.75rem'
        }}>
          {/* 1. Month Control */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.375rem' }}>
              <Calendar size={14} color="#3B82F6" />
              Month
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 700,
                color: '#0F172A',
                outline: 'none',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              {availableMonths.map(m => (
                <option key={m} value={m}>{formatMonthLabel(m)}</option>
              ))}
            </select>
          </div>

          {/* 2. Stockist Control */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.375rem' }}>
              <Layers size={14} color="#6366F1" />
              Stockist ({filteredStockists.length})
            </label>
            <select
              value={selectedStockist}
              onChange={(e) => setSelectedStockist(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 800,
                color: '#0F172A',
                outline: 'none',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              <option value="__ALL__">★ All Stockists (Consolidated HQ View)</option>
              {filteredStockists.map(s => (
                <option key={s.id || s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* 3. Doctor Control */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.375rem' }}>
              <Stethoscope size={14} color="#3B82F6" />
              Doctor ({availableDoctors.length})
            </label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #CBD5E1',
                fontSize: '0.8125rem',
                fontWeight: 700,
                color: selectedDoctor?.converted_date ? '#EA580C' : '#0F172A',
                outline: 'none',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              {availableDoctors.length === 0 ? (
                <option value="">No doctors assigned</option>
              ) : (
                availableDoctors.map(d => (
                  <option key={d.id} value={d.id}>
                    {formatDoctorName(d.name)}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* S-02: Auto-fill stockist and pharmacy; inline default prompt if none exists */}
        {selectedDoctorId && (!selectedPharmacy || doctorPharmacies.length === 0) && (
          <div style={{
            fontSize: '0.75rem',
            color: '#92400E',
            background: '#FEF3C7',
            border: '1px solid #FDE68A',
            padding: '0.5rem 0.75rem',
            borderRadius: '0.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem'
          }}>
            <span>Choose stockist and pharmacy once to remember defaults for Dr. {selectedDoctor?.name}:</span>
            <button
              type="button"
              onClick={() => setIsAddPharmacyModalOpen(true)}
              style={{
                background: '#D97706',
                color: '#fff',
                border: 'none',
                padding: '0.25rem 0.6rem',
                borderRadius: '0.35rem',
                fontWeight: 800,
                fontSize: '0.72rem',
                cursor: 'pointer'
              }}
            >
              + Link Pharmacy
            </button>
          </div>
        )}
      </div>

      {/* Responsive Styles for Sales Entry: Mobile Card List vs Desktop Table */}
      <style>{`
        @media (max-width: 768px) {
          .sec-sales-desktop-table {
            display: none !important;
          }
          .sec-sales-mobile-list {
            display: flex !important;
            flex-direction: column !important;
          }
        }
        @media (min-width: 769px) {
          .sec-sales-desktop-table {
            display: block !important;
          }
          .sec-sales-mobile-list {
            display: none !important;
          }
        }
      `}</style>

      {/* Main Grid: Core Brands & Non-Core Brands */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Brand Search Filter Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: '#fff',
          border: '1.5px solid #CBD5E1',
          borderRadius: '0.625rem',
          padding: '0.45rem 0.75rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <Search size={15} color="#64748B" style={{ flexShrink: 0 }} />
          <input
            type="text"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            placeholder="Filter products by brand name..."
            style={{
              border: 'none',
              outline: 'none',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#0F172A',
              width: '100%',
              background: 'transparent'
            }}
          />
          {productFilter && (
            <button
              type="button"
              onClick={() => setProductFilter('')}
              style={{
                border: 'none',
                background: '#E2E8F0',
                borderRadius: '50%',
                width: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.6875rem',
                color: '#475569',
                cursor: 'pointer',
                padding: 0
              }}
            >
              ×
            </button>
          )}
        </div>

        {/* Core Brands Card */}
        <div style={{
          background: '#fff',
          borderRadius: '0.875rem',
          border: activeBrandTab === 'core' ? '1.5px solid #93C5FD' : '1px solid #E2E8F0',
          overflow: 'hidden',
          boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
        }}>
          <div
            onClick={() => setActiveBrandTab(prev => prev === 'core' ? 'none' : 'core')}
            style={{
              background: activeBrandTab === 'core'
                ? 'linear-gradient(90deg, #EFF6FF 0%, #DBEAFE 100%)'
                : '#F8FAFC',
              padding: '0.625rem 0.875rem',
              borderBottom: activeBrandTab === 'core' ? '1px solid #BFDBFE' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              userSelect: 'none',
              gap: '0.5rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{
                background: '#2563EB',
                color: '#fff',
                padding: '0.2rem 0.5rem',
                borderRadius: '0.25rem',
                fontSize: '0.6875rem',
                fontWeight: 900
              }}>
                CORE BRANDS ({filteredCoreRows.length})
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1E40AF' }}>
                Subtotal: {formatIndianLakhs(totals.coreSecV)} SEC
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', color: '#2563EB' }}>
              {activeBrandTab === 'core' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </div>
          </div>

          {activeBrandTab === 'core' && (
            <>
              {filteredCoreRows.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
                  No core brand products match &quot;{productFilter}&quot;
                </div>
              ) : (
                <>
                  {/* Mobile List View (Pixel-Perfect, Zero Whitespace Gap) */}
                  <div className="sec-sales-mobile-list">
                    {filteredCoreRows.map((r, i) => renderProductMobileCard(r, i))}
                  </div>

          {/* Desktop Table View */}
          <div className="sec-sales-desktop-table" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', position: 'relative' }}>
            <table className="sec-sales-table" style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{
                    padding: '0.45rem 0.5rem',
                    fontWeight: 800,
                    color: '#475569',
                    width: '28px',
                    position: 'sticky',
                    left: 0,
                    background: '#F8FAFC',
                    zIndex: 3
                  }}>#</th>
                  <th style={{
                    padding: '0.45rem 0.5rem',
                    fontWeight: 800,
                    color: '#475569',
                    position: 'sticky',
                    left: '28px',
                    background: '#F8FAFC',
                    zIndex: 3,
                    minWidth: '110px',
                    maxWidth: '160px',
                    boxShadow: '2px 0 5px rgba(0,0,0,0.06)'
                  }}>Product Name</th>
                  <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '60px' }}>NRV (₹)</th>
                  <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#1D4ED8', textAlign: 'center', width: '72px' }}>SEC Units</th>
                  <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#6D28D9', textAlign: 'center', width: '72px' }}>FO Units</th>
                  <th className="sec-sales-info-col" style={{ padding: '0.45rem 0.25rem', fontWeight: 800, color: '#2563EB', textAlign: 'center', width: '36px' }}>₹</th>
                  <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '90px' }}>SEC Value</th>
                  <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '90px' }}>FO Value</th>
                  <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '95px' }}>Total (₹)</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoreRows.map((r, i) => (
                  <tr key={r.product.name} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{
                      padding: '0.45rem 0.5rem',
                      fontWeight: 600,
                      color: '#94A3B8',
                      position: 'sticky',
                      left: 0,
                      background: '#fff',
                      zIndex: 2
                    }}>{i + 1}</td>
                    <td style={{
                      padding: '0.45rem 0.5rem',
                      fontWeight: 800,
                      color: '#0F172A',
                      position: 'sticky',
                      left: '28px',
                      background: '#fff',
                      zIndex: 2,
                      minWidth: '110px',
                      maxWidth: '160px',
                      boxShadow: '2px 0 5px rgba(0,0,0,0.06)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }} title={r.product.name}>
                      {r.product.name}
                    </td>
                    <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 600, color: '#475569', fontSize: '0.75rem' }}>
                      ₹{r.nrv.toFixed(2)}
                    </td>
                    <td style={{ padding: '0.3rem 0.35rem', textAlign: 'center' }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min="0"
                        disabled={selectedStockist === '__ALL__'}
                        value={r.secQty || ''}
                        onChange={(e) => handleQtyChange(r.product.name, 'secQty', e.target.value)}
                        placeholder="0"
                        aria-label={`${r.product.name} SEC quantity`}
                        style={{
                          width: '64px',
                          height: '40px',
                          minHeight: '40px',
                          padding: '0 0.5rem',
                          borderRadius: '0.5rem',
                          border: '1.5px solid #93C5FD',
                          textAlign: 'right',
                          fontWeight: 700,
                          fontSize: '0.875rem',
                          color: '#1E3A8A',
                          outline: 'none',
                          background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.secQty > 0 ? '#EFF6FF' : '#fff'),
                          cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                        }}
                      />
                    </td>
                    <td style={{ padding: '0.3rem 0.35rem', textAlign: 'center' }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min="0"
                        disabled={selectedStockist === '__ALL__' || selectedStockist === 'All Stockists (Consolidated)'}
                        value={r.foQty || ''}
                        onChange={(e) => handleQtyChange(r.product.name, 'foQty', e.target.value)}
                        placeholder="0"
                        aria-label={`${r.product.name} FO quantity`}
                        style={{
                          width: '64px',
                          height: '40px',
                          minHeight: '40px',
                          padding: '0 0.5rem',
                          borderRadius: '0.5rem',
                          border: '1.5px solid #C4B5FD',
                          textAlign: 'right',
                          fontWeight: 700,
                          fontSize: '0.875rem',
                          color: '#5B21B6',
                          outline: 'none',
                          background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.foQty > 0 ? '#F5F3FF' : '#fff'),
                          cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                        }}
                      />
                    </td>
                    <td className="sec-sales-info-col" style={{ padding: '0.3rem 0.25rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setInspectingProduct({
                          name: r.product.name,
                          nrv: r.nrv,
                          secQty: r.secQty,
                          foQty: r.foQty,
                          secValue: r.secValue,
                          foValue: r.foValue,
                          totalValue: r.totalValue
                        })}
                        style={{
                          background: '#EFF6FF',
                          border: '1px solid #BFDBFE',
                          borderRadius: '0.25rem',
                          padding: '0.25rem 0.4rem',
                          color: '#2563EB',
                          fontSize: '0.6875rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                        title="View Value Details"
                      >
                        ₹
                      </button>
                    </td>
                    <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 800, color: '#2563EB' }}>
                      {formatIndianCurrency(r.secValue)}
                    </td>
                    <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 700, color: '#7C3AED' }}>
                      {formatIndianCurrency(r.foValue)}
                    </td>
                    <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 900, color: '#0F172A' }}>
                      {formatIndianCurrency(r.totalValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )}
</div>

        {/* Non-Core Brands Card */}
        {nonCoreRows.length > 0 && (
          <div style={{
            background: '#fff',
            borderRadius: '0.875rem',
            border: activeBrandTab === 'non_core' ? '1.5px solid #CBD5E1' : '1px solid #E2E8F0',
            overflow: 'hidden',
            boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
          }}>
            <div
              onClick={() => setActiveBrandTab(prev => prev === 'non_core' ? 'none' : 'non_core')}
              style={{
                background: activeBrandTab === 'non_core'
                  ? 'linear-gradient(90deg, #F8FAFC 0%, #F1F5F9 100%)'
                  : '#F8FAFC',
                padding: '0.625rem 0.875rem',
                borderBottom: activeBrandTab === 'non_core' ? '1px solid #E2E8F0' : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                userSelect: 'none',
                gap: '0.5rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{
                  background: '#64748B',
                  color: '#fff',
                  padding: '0.2rem 0.5rem',
                  borderRadius: '0.25rem',
                  fontSize: '0.6875rem',
                  fontWeight: 900
                }}>
                  NON-CORE BRANDS ({filteredNonCoreRows.length})
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569' }}>
                  Subtotal: {formatIndianLakhs(totals.nonCoreSecV)} SEC
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', color: '#64748B' }}>
                {activeBrandTab === 'non_core' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </div>

            {activeBrandTab === 'non_core' && (
              <>
                {filteredNonCoreRows.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B', fontSize: '0.8125rem' }}>
                    No non-core brand products match &quot;{productFilter}&quot;
                  </div>
                ) : (
                  <>
                    {/* Mobile List View (Pixel-Perfect, Zero Whitespace Gap) */}
                    <div className="sec-sales-mobile-list">
                      {filteredNonCoreRows.map((r, i) => renderProductMobileCard(r, i))}
                    </div>

                    {/* Desktop Table View */}
                    <div className="sec-sales-desktop-table" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', position: 'relative' }}>
                      <table className="sec-sales-table" style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
                        <thead>
                          <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                            <th style={{
                              padding: '0.45rem 0.5rem',
                              fontWeight: 800,
                              color: '#475569',
                              width: '28px',
                              position: 'sticky',
                              left: 0,
                              background: '#F8FAFC',
                              zIndex: 3
                            }}>#</th>
                            <th style={{
                              padding: '0.45rem 0.5rem',
                              fontWeight: 800,
                              color: '#475569',
                              position: 'sticky',
                              left: '28px',
                              background: '#F8FAFC',
                              zIndex: 3,
                              minWidth: '110px',
                              maxWidth: '160px',
                              boxShadow: '2px 0 5px rgba(0,0,0,0.06)'
                            }}>Product Name</th>
                            <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '60px' }}>NRV (₹)</th>
                            <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#1D4ED8', textAlign: 'center', width: '72px' }}>SEC Units</th>
                            <th style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#6D28D9', textAlign: 'center', width: '72px' }}>FO Units</th>
                            <th className="sec-sales-info-col" style={{ padding: '0.45rem 0.25rem', fontWeight: 800, color: '#2563EB', textAlign: 'center', width: '36px' }}>₹</th>
                            <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '90px' }}>SEC Value</th>
                            <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '90px' }}>FO Value</th>
                            <th className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', fontWeight: 800, color: '#475569', textAlign: 'right', width: '95px' }}>Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredNonCoreRows.map((r, i) => (
                            <tr key={r.product.name} style={{ borderBottom: '1px solid #F1F5F9' }}>
                              <td style={{
                                padding: '0.45rem 0.5rem',
                                fontWeight: 600,
                                color: '#94A3B8',
                                position: 'sticky',
                                left: 0,
                                background: '#fff',
                                zIndex: 2
                              }}>{i + 1}</td>
                              <td style={{
                                padding: '0.45rem 0.5rem',
                                fontWeight: 800,
                                color: '#0F172A',
                                position: 'sticky',
                                left: '28px',
                                background: '#fff',
                                zIndex: 2,
                                minWidth: '110px',
                                maxWidth: '160px',
                                boxShadow: '2px 0 5px rgba(0,0,0,0.06)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                              }} title={r.product.name}>
                                {r.product.name}
                              </td>
                              <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 600, color: '#475569', fontSize: '0.75rem' }}>
                                ₹{r.nrv.toFixed(2)}
                              </td>
                              <td style={{ padding: '0.3rem 0.35rem', textAlign: 'center' }}>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  min="0"
                                  disabled={selectedStockist === '__ALL__'}
                                  value={r.secQty || ''}
                                  onChange={(e) => handleQtyChange(r.product.name, 'secQty', e.target.value)}
                                  placeholder="0"
                                  aria-label={`${r.product.name} SEC quantity`}
                                  style={{
                                    width: '64px',
                                    height: '40px',
                                    minHeight: '40px',
                                    padding: '0 0.5rem',
                                    borderRadius: '0.5rem',
                                    border: '1.5px solid #CBD5E1',
                                    textAlign: 'right',
                                    fontWeight: 800,
                                    fontSize: '0.875rem',
                                    color: '#1E3A8A',
                                    outline: 'none',
                                    background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.secQty > 0 ? '#EFF6FF' : '#fff'),
                                    cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                                  }}
                                />
                              </td>
                              <td style={{ padding: '0.3rem 0.35rem', textAlign: 'center' }}>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  min="0"
                                  disabled={selectedStockist === '__ALL__'}
                                  value={r.foQty || ''}
                                  onChange={(e) => handleQtyChange(r.product.name, 'foQty', e.target.value)}
                                  placeholder="0"
                                  aria-label={`${r.product.name} FO quantity`}
                                  style={{
                                    width: '64px',
                                    height: '40px',
                                    minHeight: '40px',
                                    padding: '0 0.5rem',
                                    borderRadius: '0.5rem',
                                    border: '1.5px solid #CBD5E1',
                                    textAlign: 'right',
                                    fontWeight: 800,
                                    fontSize: '0.875rem',
                                    color: '#5B21B6',
                                    outline: 'none',
                                    background: selectedStockist === '__ALL__' ? '#F1F5F9' : (r.foQty > 0 ? '#F5F3FF' : '#fff'),
                                    cursor: selectedStockist === '__ALL__' ? 'not-allowed' : 'text'
                                  }}
                                />
                              </td>
                              <td className="sec-sales-info-col" style={{ padding: '0.3rem 0.25rem', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => setInspectingProduct({
                                    name: r.product.name,
                                    nrv: r.nrv,
                                    secQty: r.secQty,
                                    foQty: r.foQty,
                                    secValue: r.secValue,
                                    foValue: r.foValue,
                                    totalValue: r.totalValue
                                  })}
                                  style={{
                                    background: '#EFF6FF',
                                    border: '1px solid #BFDBFE',
                                    borderRadius: '0.25rem',
                                    padding: '0.25rem 0.4rem',
                                    color: '#2563EB',
                                    fontSize: '0.6875rem',
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                  title="View Value Details"
                                >
                                  ₹
                                </button>
                              </td>
                              <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 800, color: '#2563EB' }}>
                                {formatIndianCurrency(r.secValue)}
                              </td>
                              <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 700, color: '#7C3AED' }}>
                                {formatIndianCurrency(r.foValue)}
                              </td>
                              <td className="sec-sales-val-col" style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 900, color: '#0F172A' }}>
                                {formatIndianCurrency(r.totalValue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

{/* Remarks input removed per requirement */}

        {/* S-03: Totals & Save bar, placed at the end of the form (not floating) */}
        <div style={{
          position: 'relative',
          marginTop: '0.25rem',
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
          borderRadius: '1rem',
          padding: '0.875rem 1.25rem',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.875rem',
          boxShadow: '0 2px 8px rgba(15,23,42,0.12)',
          border: '1px solid rgba(255,255,255,0.15)'
        }}>
          {/* Summary Metric Strip */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
            flexGrow: 1
          }}>
            <div style={{ minWidth: '100px' }} title={`Exact SEC: ${formatIndianCurrency(totals.totSecV)}`}>
              <span style={{ fontSize: '0.6875rem', color: '#94A3B8', fontWeight: 700, display: 'block' }}>
                TOTAL SEC (PAID)
              </span>
              <span style={{ fontSize: '1.125rem', fontWeight: 900, color: '#60A5FA' }}>
                {formatIndianLakhs(totals.totSecV)}
              </span>
              <span style={{ fontSize: '0.6875rem', color: '#CBD5E1', display: 'block', marginTop: '2px' }}>
                ({formatIndianNumber(totals.totSecQ)} units)
              </span>
            </div>

            <div style={{ height: '28px', width: '1px', background: 'rgba(255,255,255,0.15)' }} />

            <div style={{ minWidth: '100px' }} title={`Exact FO: ${formatIndianCurrency(totals.totFoV)}`}>
              <span style={{ fontSize: '0.6875rem', color: '#94A3B8', fontWeight: 700, display: 'block' }}>
                FREE OFFER (FO)
              </span>
              <span style={{ fontSize: '1.125rem', fontWeight: 900, color: '#C084FC' }}>
                {formatIndianLakhs(totals.totFoV)}
              </span>
              <span style={{ fontSize: '0.6875rem', color: '#CBD5E1', display: 'block', marginTop: '2px' }}>
                ({formatIndianNumber(totals.totFoQ)} units)
              </span>
            </div>

          </div>

          {/* Action Button or Consolidated Notice */}
          {selectedStockist === '__ALL__' ? (
            <div style={{
              background: 'rgba(59,130,246,0.15)',
              border: '1px solid rgba(59,130,246,0.3)',
              borderRadius: '0.5rem',
              padding: '0.5rem 0.75rem',
              fontSize: '0.75rem',
              color: '#93C5FD',
              fontWeight: 700,
              textAlign: 'center',
              flexGrow: 1
            }}>
              Consolidated HQ View (Read-Only)
            </div>
          ) : (
            <button
              type="submit"
              disabled={isSaving}
              aria-label="Save secondary sales record"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0 1.25rem',
                height: '48px',
                minHeight: '48px',
                borderRadius: '0.625rem',
                border: 'none',
                background: isSaving ? '#64748B' : 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                color: '#fff',
                fontSize: '0.875rem',
                fontWeight: 800,
                cursor: isSaving ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px rgba(37,99,235,0.4)',
                minWidth: '150px'
              }}
            >
              {isSaving ? (
                <>
                  <RefreshCw size={14} className="animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save Record
                </>
              )}
            </button>
          )}
        </div>
      </form>

      {/* Product Value Breakdown Popup (Mobile-First) */}
      {inspectingProduct && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 110,
          padding: '1rem'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '1rem',
            padding: '1.25rem',
            maxWidth: '340px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.875rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.3 }}>
                {inspectingProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setInspectingProduct(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.25rem', color: '#64748B' }}
              >
                ✕
              </button>
            </div>

            <div style={{ background: '#F8FAFC', borderRadius: '0.5rem', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.8125rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>NRV Rate:</span>
                <span style={{ fontWeight: 800, color: '#0F172A' }}>₹{inspectingProduct.nrv.toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#2563EB', fontWeight: 700 }}>SEC (Paid):</span>
                <span style={{ fontWeight: 800, color: '#2563EB' }}>
                  {inspectingProduct.secQty} units = {formatIndianCurrency(inspectingProduct.secValue)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#7C3AED', fontWeight: 700 }}>Free Offer (FO):</span>
                <span style={{ fontWeight: 800, color: '#7C3AED' }}>
                  {inspectingProduct.foQty} units = {formatIndianCurrency(inspectingProduct.foValue)}
                </span>
              </div>

            </div>

            <button
              type="button"
              onClick={() => setInspectingProduct(null)}
              style={{
                width: '100%',
                padding: '0.5rem',
                borderRadius: '0.5rem',
                background: '#0F172A',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.8125rem',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Add New Stockist (Distributor) Modal */}
      {isAddStockistModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '1rem'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '1rem',
            padding: '1.5rem',
            maxWidth: '420px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: '#0F172A' }}>
              Register New Stockist
            </h3>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748B' }}>
              Add a new wholesale stockist / distributor under {selectedHeadquarters} ({selectedDivision} Division).
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                Stockist Name
              </label>
              <input
                type="text"
                placeholder="e.g. MEENAKSHI AGENCIES or VISHAL PHARMA"
                value={newStockistName}
                onChange={(e) => setNewStockistName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                Phone Number (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={newStockistPhone}
                onChange={(e) => setNewStockistPhone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  outline: 'none'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setIsAddStockistModalOpen(false)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  background: '#fff',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewStockist}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: '#2563EB',
                  color: '#fff',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Save Stockist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Pharmacy / Chemist (Retail) Modal */}
      {isAddPharmacyModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '1rem'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '1rem',
            padding: '1.5rem',
            maxWidth: '420px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: '#0F172A' }}>
              Register New Pharmacy / Chemist
            </h3>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748B' }}>
              Add a new retail pharmacy or medical shop account near the clinic.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                Pharmacy / Chemist Name
              </label>
              <input
                type="text"
                placeholder="e.g. APOLLO PHARMACY, SAKTHI MEDICALS"
                value={newPharmacyName}
                onChange={(e) => setNewPharmacyName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setIsAddPharmacyModalOpen(false)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  border: '1px solid #CBD5E1',
                  background: '#fff',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewPharmacy}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: '#10B981',
                  color: '#fff',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Save Pharmacy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
