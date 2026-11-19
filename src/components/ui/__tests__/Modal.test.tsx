// @vitest-environment jsdom
// src/components/ui/__tests__/Modal.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Modal } from '../Modal'
import { Pagination } from '../Pagination'

describe('Shared Modal', () => {
  it('renders an accessible dialog and closes on Escape', () => {
    const onClose = vi.fn()
    render(<Modal onClose={onClose} title="Logged Call Dates"><p>body</p></Modal>)
    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByText('Logged Call Dates')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('locks background scroll while open and restores it on close', () => {
    document.body.style.overflow = 'auto'
    const { rerender } = render(<Modal onClose={() => {}} open><p>x</p></Modal>)
    expect(document.body.style.overflow).toBe('hidden')
    rerender(<Modal onClose={() => {}} open={false}><p>x</p></Modal>)
    expect(document.body.style.overflow).toBe('auto')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes on backdrop click but not on panel click', () => {
    const onClose = vi.fn()
    render(<Modal onClose={onClose}><p>inside</p></Modal>)
    fireEvent.click(screen.getByText('inside'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Shared Pagination', () => {
  it('shows the range summary and disables boundary buttons', () => {
    const onPageChange = vi.fn()
    render(<Pagination page={1} pageSize={10} total={25} onPageChange={onPageChange} label="Doctors" />)
    expect(screen.getByText('Showing 1 to 10 of 25 Doctors')).toBeTruthy()
    expect((screen.getByLabelText('Previous page') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByLabelText('Next page'))
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('can hide its summary', () => {
    render(<Pagination page={3} pageSize={10} total={25} onPageChange={() => {}} showSummary={false} />)
    expect(screen.queryByText(/Showing/)).toBeNull()
    expect((screen.getByLabelText('Next page') as HTMLButtonElement).disabled).toBe(true)
  })
})
