'use client'
// src/components/ui/Modal.tsx
// =============================================================================
// Shared modal behaviour and shell.
//
// useModalBehavior(): Escape closes, background scroll is locked while open,
// and focus returns to the element that opened the modal. Every modal in the
// app calls it, including those with bespoke layouts.
//
// <Modal>: the standard overlay + panel for new modals. Bottom sheet on
// phones, centred card on larger screens (see .modal-* in globals.css).
// =============================================================================

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

let openModalCount = 0

export function useModalBehavior(onClose: () => void, open: boolean = true) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const previouslyFocused = document.activeElement as HTMLElement | null

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)

    // Lock background scroll; nested modals share one lock
    openModalCount += 1
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      openModalCount = Math.max(0, openModalCount - 1)
      if (openModalCount === 0) document.body.style.overflow = previousOverflow
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open])
}

type ModalProps = {
  open?: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Max panel width on larger screens (default 480px) */
  maxWidth?: number
  /** Clicking the backdrop closes the modal (default true) */
  closeOnBackdrop?: boolean
  footer?: ReactNode
}

export function Modal({ open = true, onClose, title, subtitle, children, maxWidth = 480, closeOnBackdrop = true, footer }: ModalProps) {
  useModalBehavior(onClose, open)
  const titleId = useId()
  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        style={{ maxWidth }}
        onClick={e => e.stopPropagation()}
      >
        {(title || subtitle) && (
          <div className="modal-header">
            <div style={{ minWidth: 0 }}>
              {title && <h2 id={titleId} className="modal-title">{title}</h2>}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}
