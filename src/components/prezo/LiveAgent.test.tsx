// @vitest-environment jsdom
// The live voice screen: what the rep sees before and after a failed start. (The microphone and Gemini need a real browser.)
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import { LiveAgent } from './LiveAgent'

const props = { repId: 'r1', repName: 'Karthik S', doctorId: 'd1', doctorName: 'Dr. Priya', specialty: 'Paediatrics', language: 'ta' }
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('LiveAgent screen', () => {
  it('starts idle: language choices, a Start button, visible reply time and interruption count, a safety hint', () => {
    render(<LiveAgent {...props} />)
    expect(screen.getByRole('button', { name: /Start talking/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'தமிழ்' })).toBeInTheDocument()
    expect(screen.getByText('Interrupted ×0')).toBeInTheDocument()
    expect(screen.getByText('Reply time')).toBeInTheDocument()
    expect(screen.getByText(/not while riding/)).toBeInTheDocument()
  })

  it('shows the reason in plain words when voice cannot start, and lets the rep try again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'The AI service is in demo mode, so live voice is not available.' }), { status: 502 })))
    render(<LiveAgent {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Start talking/ }))
    await waitFor(() => expect(screen.getByText(/demo mode/)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Talk again/ })).toBeInTheDocument()
  })

  it('does not call the token route until the rep taps Start', () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    render(<LiveAgent {...props} />)
    expect(f).not.toHaveBeenCalled()
  })
})
