// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DatePickerButton } from '../DatePickerButton'

describe('DatePickerButton', () => {
  it('opens the native picker on every click', () => {
    const showPicker = vi.fn()
    Object.defineProperty(HTMLInputElement.prototype, 'showPicker', { value: showPicker, configurable: true })
    render(<DatePickerButton value="2026-11-04" onChange={() => {}} label="Date" />)
    const btn = screen.getByRole('button', { name: 'Pick a date' })
    fireEvent.click(btn); fireEvent.click(btn)
    expect(showPicker).toHaveBeenCalledTimes(2)
  })
  it('reports the picked date', () => {
    const onChange = vi.fn()
    const { container } = render(<DatePickerButton value="2026-11-04" onChange={onChange} label="Date" />)
    fireEvent.change(container.querySelector('input[type="date"]')!, { target: { value: '2026-10-20' } })
    expect(onChange).toHaveBeenCalledWith('2026-10-20')
  })
})
