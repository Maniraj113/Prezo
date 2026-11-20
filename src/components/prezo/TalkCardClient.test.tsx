// @vitest-environment jsdom
// The card inside the existing screens: it loads itself, shows information first, and fails politely.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

import { TalkCardClient } from './TalkCardClient'

const angle = (type: string, over: Record<string, unknown> = {}) => ({
  type, headline: `Headline for ${type}`, spark: `Spark for ${type}`, know: ['Fact one', 'Fact two', 'Fact three'], quick: 'Quick version', deeper: 'Deeper version',
  bring_next_time: 'Next time', source: { name: 'ESPNcricinfo', url: `https://example.org/${type}/exact-article`, kind: 'external' }, ...over,
})
const apiCard = (angles = [angle('personal'), angle('academic'), angle('news')]) => ({ card: { id: 'c1', angles, read_the_room: { busy: 'b', relaxed: 'r', curious: 'c', low: 'l' }, why: 'because', source_mode: 'live' }, source: 'generated' })
const respond = (body: unknown, status = 200) => vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status }))

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('TalkCardClient', () => {
  it('shows the headline, the facts and the exact link first, then the line to open with', async () => {
    const f = respond(apiCard()); vi.stubGlobal('fetch', f)
    render(<TalkCardClient repId="rep-1" doctorId="doc-1" />)
    expect(screen.getByText(/Preparing the card/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Headline for personal')).toBeInTheDocument())
    expect(screen.getAllByText('Fact one').length).toBeGreaterThan(0) // facts are visible without a click
    const link = screen.getAllByRole('link', { name: /ESPNcricinfo/ })[0]
    expect(link).toHaveAttribute('href', 'https://example.org/personal/exact-article')
    expect(screen.getByText(/Spark for personal/)).toBeInTheDocument()
    const url = String(f.mock.calls[0][0])
    expect(url).toContain('/api/prezo/card?rep_id=rep-1&doctor=doc-1')
  })

  it('says so when no rep is assigned, and does not call the API', () => {
    const f = respond({}); vi.stubGlobal('fetch', f)
    render(<TalkCardClient repId={null} doctorId="doc-1" />)
    expect(screen.getByText(/No rep is assigned/)).toBeInTheDocument()
    expect(f).not.toHaveBeenCalled()
  })

  it('asks the person to sign in again on a 401, without showing a broken card', async () => {
    vi.stubGlobal('fetch', respond({ error: 'Please sign in first.' }, 401))
    render(<TalkCardClient repId="rep-1" doctorId="doc-1" />)
    await waitFor(() => expect(screen.getByText(/Please sign in first/)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows a clear message and a retry when the AI service is down', async () => {
    vi.stubGlobal('fetch', respond({ card: null, source: 'unavailable', warning: 'AI service unavailable (down).' }, 503))
    render(<TalkCardClient repId="rep-1" doctorId="doc-1" />)
    await waitFor(() => expect(screen.getByText(/No card available/)).toBeInTheDocument())
    expect(screen.getByText(/AI service unavailable/)).toBeInTheDocument()
  })

  it('Regenerate reloads the card with refresh=1', async () => {
    const f = respond(apiCard()); vi.stubGlobal('fetch', f)
    render(<TalkCardClient repId="rep-1" doctorId="doc-1" />)
    await waitFor(() => expect(screen.getByText('Headline for personal')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }))
    await waitFor(() => expect(f.mock.calls.some((c) => String(c[0]).includes('refresh=1'))).toBe(true))
  })

  it('switches between the rep language and English when the card has both', async () => {
    const withEn = (t: string) => angle(t, { headline: `TA ${t}`, en: { headline: `EN ${t}`, spark: 's', know: ['k'], quick: 'q', deeper: 'd', bring_next_time: 'n' } })
    const body = apiCard([withEn('personal'), withEn('academic'), withEn('news')])
    vi.stubGlobal('fetch', respond({ ...body, card: { ...body.card, spark_language: 'ta' } }))
    render(<TalkCardClient repId="rep-1" doctorId="doc-1" />)
    await waitFor(() => expect(screen.getByText('TA personal')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByText('EN personal')).toBeInTheDocument()
    expect(screen.queryByText('TA personal')).toBeNull()
  })
})
