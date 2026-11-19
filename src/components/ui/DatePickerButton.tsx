'use client'
// src/components/ui/DatePickerButton.tsx
// A pill button that opens the native date picker on every tap.
// Why not an invisible <input type="date"> stretched over a label: desktop Chrome
// only opens the calendar when the click lands on the input's tiny icon area,
// and iOS Safari ignores the stretched size, so taps often missed.

import React, { useRef } from 'react'
import { CalendarDays } from 'lucide-react'

interface DatePickerButtonProps {
  value: string
  onChange: (date: string) => void
  label: React.ReactNode
  active?: boolean
  ariaLabel?: string
  min?: string
  max?: string
  style?: React.CSSProperties
  activeStyle?: React.CSSProperties
}

export function DatePickerButton({ value, onChange, label, active = false, ariaLabel = 'Pick a date', min, max, style, activeStyle }: DatePickerButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  const open = () => {
    const el = inputRef.current
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') { el.showPicker(); return }
    } catch {
      // showPicker can throw (e.g. inside a cross-origin frame): fall back below
    }
    el.focus()
    el.click()
  }

  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <button
        type="button"
        onClick={open}
        aria-label={ariaLabel}
        aria-pressed={active}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer',
          whiteSpace: 'nowrap', ...style, ...(active ? activeStyle : null),
        }}
      >
        <CalendarDays size={14} />
        <span>{label}</span>
      </button>
      <input
        ref={inputRef}
        type="date"
        value={value}
        min={min}
        max={max}
        tabIndex={-1}
        aria-hidden="true"
        onChange={e => e.target.value && onChange(e.target.value)}
        style={{
          position: 'absolute', left: 0, bottom: 0, width: '100%', height: '100%',
          opacity: 0, pointerEvents: 'none', border: 0, padding: 0, margin: 0,
        }}
      />
    </span>
  )
}
