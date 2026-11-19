'use client'
// src/components/ui/CustomSelect.tsx — Premium Custom Searchable Select Box for Mobile Viewports
import { useState, useMemo, useRef } from 'react'
import { useOnChange } from '@/lib/hooks'

interface Option {
  value: string
  label: string
}

interface CustomSelectProps {
  value: string
  onChange: (value: string) => void
  options: Option[]
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select option...',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No results found',
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [alignRight, setAlignRight] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Reset search query and calculate viewport alignment when dropdown opens
  useOnChange([isOpen], () => {
    if (!isOpen) {
      setSearchQuery('')
    } else if (containerRef.current && typeof window !== 'undefined') {
      const rect = containerRef.current.getBoundingClientRect()
      // If expanding 300px to the right would overshoot window width, align to right edge
      setAlignRight(rect.left + 300 > window.innerWidth)
    }
  })

  // Filter options based on search query
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options
    const query = searchQuery.toLowerCase()
    return options.filter(opt => opt.label.toLowerCase().includes(query))
  }, [options, searchQuery])

  // Find active selected label
  const activeLabel = useMemo(() => {
    const active = options.find(opt => opt.value === value)
    return active ? active.label : placeholder
  }, [value, options, placeholder])

  return (
    <div 
      ref={containerRef}
      style={{
        position: 'relative',
        flex: 1,
        minWidth: 0,
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {/* Selector Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        title={activeLabel}
        style={{
          width: '100%',
          height: '2.5rem',
          borderRadius: '0.75rem',
          border: '1.5px solid #E2E8F0',
          background: '#F8FAFC',
          color: '#0D1117',
          fontSize: '0.875rem',
          fontWeight: 700,
          padding: '0 2.5rem 0 0.875rem',
          textAlign: 'left',
          display: 'flex',
          alignItems: 'center',
          cursor: 'pointer',
          outline: 'none',
          userSelect: 'none',
          boxSizing: 'border-box',
          position: 'relative',
          transition: 'border-color 0.15s ease, background 0.15s ease',
        }}
      >
        <span 
          style={{ 
            overflow: 'hidden', 
            textOverflow: 'ellipsis', 
            whiteSpace: 'nowrap',
            flex: 1,
            marginRight: '0.5rem'
          }}
        >
          {activeLabel}
        </span>
        {/* Chevron Dropdown Arrow */}
        <span 
          style={{
            position: 'absolute',
            right: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#94A3B8',
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        >
          <svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
            <polyline points='6 9 12 15 18 9'></polyline>
          </svg>
        </span>
      </button>

      {/* Floating Menu Popover */}
      {isOpen && (
        <>
          {/* Backdrop Click-out Shield */}
          <div 
            onClick={() => setIsOpen(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 9998,
              background: 'transparent',
            }}
          />
          {/* Menu Dropdown Panel */}
          <div 
            style={{
              position: 'absolute',
              top: '2.85rem',
              ...(alignRight ? { right: 0 } : { left: 0 }),
              minWidth: 'max(100%, 300px)',
              maxWidth: 'min(92vw, 420px)',
              width: 'max-content',
              background: 'rgba(255, 255, 255, 0.98)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid rgba(0, 0, 0, 0.12)',
              borderRadius: '1rem',
              boxShadow: '0 12px 28px -4px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
              zIndex: 9999,
              maxHeight: '280px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            {/* Search Input Box */}
            <div 
              style={{
                padding: '0.625rem 0.625rem 0.375rem 0.625rem',
                borderBottom: '1px solid rgba(0, 0, 0, 0.04)',
                background: '#FFFFFF',
              }}
            >
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                onClick={e => e.stopPropagation()}
                style={{
                  width: '100%',
                  height: '2rem',
                  padding: '0 0.75rem',
                  borderRadius: '0.625rem',
                  border: '1.5px solid #F1F5F9',
                  background: '#F8FAFC',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: '#0D1117',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Options List */}
            <div 
              style={{
                overflowY: 'auto',
                padding: '0.375rem 0.5rem 0.5rem 0.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.125rem',
                flex: 1,
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {filteredOptions.length === 0 ? (
                <div 
                  style={{
                    padding: '1.5rem 1rem',
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    color: '#94A3B8',
                    fontWeight: 600,
                  }}
                >
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map(opt => {
                  const isSelected = opt.value === value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value)
                        setIsOpen(false)
                      }}
                      title={opt.label}
                      style={{
                        width: '100%',
                        padding: '0.625rem 0.75rem',
                        borderRadius: '0.625rem',
                        background: isSelected ? 'rgba(59, 111, 255, 0.08)' : 'transparent',
                        color: isSelected ? '#3B6FFF' : '#334155',
                        fontSize: '0.8125rem',
                        fontWeight: isSelected ? 800 : 600,
                        textAlign: 'left',
                        cursor: 'pointer',
                        border: 'none',
                        outline: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        boxSizing: 'border-box',
                        transition: 'background 0.1s ease, color 0.1s ease',
                      }}
                    >
                      <span 
                        style={{ 
                          whiteSpace: 'nowrap',
                          flex: 1,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {opt.label}
                      </span>
                      {isSelected && (
                        <span style={{ color: '#3B6FFF', flexShrink: 0, display: 'flex', alignItems: 'center' }}>
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                          </svg>
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
