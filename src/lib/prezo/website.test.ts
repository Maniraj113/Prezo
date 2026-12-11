import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(resolve(process.cwd(), 'website/index.html'), 'utf8')
const css = readFileSync(resolve(process.cwd(), 'website/styles.css'), 'utf8')
const tracker = readFileSync(resolve(process.cwd(), 'website/tracker.js'), 'utf8')
const text = html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')

describe('standalone public website (website/)', () => {
  it('shows Core ₹799 and Pro ₹1,499 pricing with GST and pilot terms', () => {
    expect(text).toContain('₹799')
    expect(text).toContain('₹1,499')
    expect(text).toMatch(/Excludes 18% GST/i)
    expect(text).toMatch(/Minimum 10 reps/i)
    expect(text).toMatch(/30-Day Paid Pilot/i)
  })

  it('includes the interactive day timeline separating Rep vs Manager views and core fundamentals', () => {
    for (const id of ['views', 'voice-demo', 'demo', 'wedge', 'pricing', 'faq', 'cta']) {
      expect(html).toContain(`id="${id}"`)
    }
    expect(html).toContain('data-role-filter="rep"')
    expect(html).toContain('data-role-filter="mgr"')
    expect(text).toMatch(/Morning Daily Plan/i)
    expect(text).toMatch(/My Days/i)
    expect(text).toMatch(/Follow-up Tracking/i)
    expect(text).toMatch(/Doctor 360/i)
    expect(text).toMatch(/Command Center/i)
    expect(html).not.toMatch(/\/login|data-product-link|Product Login/i)
    expect(html).toContain('prezo_commercial_demo.mp4')
  })

  it('uses mobile screenshots, positions AI as optional Pro, and never displays demo-data disclaimers', () => {
    expect(text).toMatch(/Optional AI Upgrade/i)
    expect(text).not.toMatch(/physician|territory/i)
    expect(text).not.toMatch(/demo data|synthetic/i)
    expect(text).not.toMatch(/trusted by|testimonial|customers love|award|ISO ?27001|GDPR|HIPAA/i)
    expect(text).toMatch(/Nothing is ever sent to a doctor/i)
    expect(html).toContain('assets/mobile/rep-planner.png')
    expect(html).toContain('assets/mobile/mgr-followups.png')
  })

  it('keeps #pilot-done hidden by default via [hidden] CSS rule and integrates tracking', () => {
    expect(css).toContain('[hidden] { display: none !important; }')
    expect(html).toContain('id="pilot-done"')
    expect(html).toContain('id="pilot-form"')
    expect(html).toContain('name="consent"')
    expect(html).toContain('name="website"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('application/ld+json')
    expect(tracker).toContain('/api/site/track')
    expect(tracker).toContain('/api/site/pilot')
  })

  it('is mobile-friendly with drawer nav, playsinline video, 16px inputs, and sticky mobile CTA', () => {
    expect(html).toContain('viewport-fit=cover')
    expect(html).toContain('id="mobile-menu-btn"')
    expect(html).toContain('id="mobile-drawer"')
    expect(html).toContain('id="mobile-bar"')
    expect(html).toContain('playsinline')
    expect(css).toContain('font-size: 16px;')
    expect(css).toContain('scroll-margin-top:')
    expect(css).toContain('safe-area-inset-bottom')
  })
})
