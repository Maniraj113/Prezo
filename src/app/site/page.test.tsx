import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import SitePage from './page'

const html = renderToStaticMarkup(<SitePage />)
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('public website', () => {
  it('shows both plans with the agreed prices, per rep, excluding GST', () => {
    expect(text).toContain('₹799'); expect(text).toContain('₹1,499')
    expect(text).toMatch(/exclude 18% GST/); expect(text).toMatch(/Minimum 10 reps/)
    expect(text).toMatch(/30-day paid pilot/)
  })
  it('has the sections a visitor expects, each reachable from the menu or the buttons', () => {
    for (const id of ['how', 'features', 'pricing', 'faq', 'cta']) expect(html).toContain(`id="${id}"`)
    expect(html).toContain('href="#cta"'); expect(html).toContain('href="/login"')
  })
  it('follows the house words and never invents proof', () => {
    expect(text).not.toMatch(/physician|territory/i)
    expect(text).not.toMatch(/trusted by|testimonial|customers love|rated|award|ISO ?27001|GDPR|HIPAA|guarantee/i)
    expect(text).toMatch(/Nothing is sent to the doctor/)
    expect(text).toMatch(/early access/i)
  })
  it('has a labelled form with a consent box and a hidden trap field', () => {
    expect(html).toContain('name="consent"'); expect(html).toContain('name="website"'); expect(html).toContain('aria-hidden="true"')
  })
})
