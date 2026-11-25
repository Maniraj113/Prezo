import Link from 'next/link'
import { PilotForm } from './PilotForm'
import './site.css'

export const metadata = {
  title: 'Prezo | Voice-first field-force app for pharma reps',
  description: 'Speak your doctor visit in Tamil, Malayalam, Hindi or English. Get a sourced talk card before you walk in. Built for Indian pharma field teams.',
}

const STEPS = [
  { n: '1', h: 'Prepare', p: 'Open a doctor and get a short talk card: a real headline, the facts, the exact source link and a line to open with.' },
  { n: '2', h: 'Meet', p: 'Listen to the card in your headset, or ask Prezo about the doctor by voice. Nothing is ever sent to the doctor.' },
  { n: '3', h: 'Log', p: 'Right after the visit, speak. Prezo fills the notes, products, promise and next step. You check it and tap Save.' },
]

const FEATURES = [
  { h: 'Speak your visit', p: 'Say it in Tamil, Malayalam, Hindi, English or a mix. No typing, no menus.' },
  { h: 'Talk cards with sources', p: 'Up to five angles per doctor. Every one carries a link to its source. No source, no card.' },
  { h: 'Your own language', p: 'Cards, voice log and spoken briefing in the rep’s language, with a one-tap switch to English.' },
  { h: 'Doctors, plan and visits', p: 'Doctor list, daily plan, visit and sales logging in one mobile app made for reps on the move.' },
  { h: 'Manager view', p: 'See which angles reps use, how doctors respond, commitments, and doctors who have stalled.' },
  { h: 'Rep stays in control', p: 'AI content is labelled. The rep confirms before anything is saved, and decisions stay with the rep.', tag: '' },
]

const CORE = ['Doctor list, daily plan, visit and sales logging', 'Speak your visit in 4 languages', 'AI talk cards with source links', 'Listen to the card in your headset', 'Manager view of prep results', 'Rep confirms before anything is saved']
const PRO = ['Everything in Core', 'Live voice: talk to Prezo about a doctor and interrupt any time', '5 live minutes per rep per working day included', 'Extra live minutes billed at usage', 'Hands the decision back to the rep when it needs judgement']

const FAQ = [
  { q: 'Does Prezo contact doctors?', a: 'No. Talk cards are for the rep only. Nothing is sent to a doctor.' },
  { q: 'Is the AI always right?', a: 'No AI is. That is why every talk-card angle shows its source link, AI-written content is labelled, and the rep checks the visit record before it is saved.' },
  { q: 'Which languages work?', a: 'Tamil, Malayalam, Hindi and English, including mixed speech such as Tamil with English. Quality in each language is checked with real reps during the pilot.' },
  { q: 'Can reps use voice while riding?', a: 'Use it when stopped, not while riding. A headset helps in noisy places.' },
  { q: 'How is Prezo priced?', a: 'Per rep per month, billed annually, excluding 18% GST. Minimum 10 reps. A 30-day paid pilot at the Core price is credited against your first invoice.' },
  { q: 'What do the demo screens show?', a: 'Synthetic doctors and visits only. No real doctor or customer data appears on this site.' },
]

export default function SitePage() {
  return (
    <div className="ps">
      <header className="ps-head">
        <div className="ps-wrap ps-head-in">
          <a href="#top" className="ps-brand"><span className="ps-logo">P</span>Prezo</a>
          <nav className="ps-nav" aria-label="Main">
            <a href="#how">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
          </nav>
          <div className="ps-head-cta">
            <Link href="/login" className="ps-link">Log in</Link>
            <a href="#cta" className="ps-btn ps-btn-primary ps-btn-sm">Book a pilot</a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="ps-hero">
          <div className="ps-wrap ps-hero-in">
            <div>
              <p className="ps-eyebrow">For pharma field teams in India</p>
              <h1>Talk it. Log it. Walk into every doctor visit ready.</h1>
              <p className="ps-lead">Prezo is a voice-first field-force app. Speak your visit in your own language and get a sourced talk card before you walk in. Reps stop typing. Managers see the full picture.</p>
              <div className="ps-cta-row">
                <a href="#cta" className="ps-btn ps-btn-primary">Book a 30-day pilot</a>
                <a href="#pricing" className="ps-btn ps-btn-ghost">See pricing</a>
              </div>
              <ul className="ps-chips" aria-label="Languages">
                <li>தமிழ்</li><li>മലയാളം</li><li>हिन्दी</li><li>English</li>
              </ul>
            </div>
            <div className="ps-phones" aria-hidden="false">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ps-phone ps-phone-a" src="/site/phone-doctors.webp" width={420} height={909} alt="Prezo doctor list on a phone, with a Prep button on every doctor" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ps-phone ps-phone-b" src="/site/phone-card.webp" width={420} height={909} alt="A talk card in Tamil with Listen and Regenerate buttons" />
            </div>
          </div>
        </section>

        <section className="ps-trust" aria-label="Principles">
          <div className="ps-wrap ps-trust-in">
            <span>Nothing is sent to the doctor</span><span>The rep confirms before saving</span><span>AI content is labelled</span><span>Every angle has a source link</span>
          </div>
        </section>

        <section className="ps-sec" id="problem">
          <div className="ps-wrap">
            <h2>Field software fails when reps have to type</h2>
            <div className="ps-grid3">
              <div className="ps-card"><h3>Visit notes come late, or never</h3><p>Reps ride between clinics with one hand free. Typing waits until the evening, then gets skipped.</p></div>
              <div className="ps-card"><h3>Managers see a thin record</h3><p>Without notes, promises and next steps, coaching and follow-up become guesswork.</p></div>
              <div className="ps-card"><h3>Reps walk in with a product pitch</h3><p>Doctors tune out. A relevant, sourced reason to talk works better than another brochure.</p></div>
            </div>
          </div>
        </section>

        <section className="ps-sec ps-alt" id="how">
          <div className="ps-wrap">
            <h2>How it works</h2>
            <ol className="ps-steps">
              {STEPS.map((s) => <li key={s.n} className="ps-card"><span className="ps-num">{s.n}</span><h3>{s.h}</h3><p>{s.p}</p></li>)}
            </ol>
          </div>
        </section>

        <section className="ps-sec" id="features">
          <div className="ps-wrap">
            <h2>Everything a rep and a manager need</h2>
            <div className="ps-grid3">
              {FEATURES.map((f) => <div key={f.h} className="ps-card"><h3>{f.h}</h3><p>{f.p}</p></div>)}
            </div>
          </div>
        </section>

        <section className="ps-sec ps-alt" id="voice">
          <div className="ps-wrap ps-split">
            <div>
              <h2>Speak, then check, then save</h2>
              <p className="ps-lead-sm">The rep talks. Prezo drafts the visit: notes, products discussed, the doctor’s promise and the next step. The rep edits if needed and taps Save. Unclear audio? The form stays empty and the rep types.</p>
              <ul className="ps-ticks">
                <li>Works with mixed speech, such as Tamil with English</li>
                <li>Browser noise and echo cleaning on, for streets and clinic corridors</li>
                <li>Live voice (early access): ask about a doctor and interrupt any time</li>
              </ul>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="ps-shot" src="/site/log-visit-voice.webp" width={520} height={616} alt="Log visit screen with a Speak your visit button" loading="lazy" />
          </div>
        </section>

        <section className="ps-sec" id="pricing">
          <div className="ps-wrap">
            <h2>Simple pricing, per rep</h2>
            <p className="ps-sub">Per rep per month, billed annually. Prices exclude 18% GST. Minimum 10 reps.</p>
            <div className="ps-plans">
              <article className="ps-plan">
                <h3>Core</h3>
                <p className="ps-price"><span>₹799</span> / rep / month</p>
                <p className="ps-plan-for">The field-force app with voice logging and talk cards.</p>
                <ul>{CORE.map((x) => <li key={x}>{x}</li>)}</ul>
                <a href="#cta" className="ps-btn ps-btn-ghost">Start with Core</a>
              </article>
              <article className="ps-plan ps-plan-hi">
                <h3>Pro <span className="ps-badge">Live voice, early access</span></h3>
                <p className="ps-price"><span>₹1,499</span> / rep / month</p>
                <p className="ps-plan-for">Everything in Core, plus a live spoken conversation.</p>
                <ul>{PRO.map((x) => <li key={x}>{x}</li>)}</ul>
                <a href="#cta" className="ps-btn ps-btn-primary">Start with Pro</a>
              </article>
            </div>
            <div className="ps-pilot">
              <b>30-day paid pilot.</b> 5 to 10 reps at the Core price, credited against your first invoice. We agree the success measures in writing first: same-day visit logging, time to log, and reps still using it in week four.
            </div>
          </div>
        </section>

        <section className="ps-sec ps-alt" id="faq">
          <div className="ps-wrap ps-narrow">
            <h2>Questions</h2>
            {FAQ.map((f) => <details key={f.q} className="ps-faq"><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </section>

        <section className="ps-sec ps-cta" id="cta">
          <div className="ps-wrap ps-split">
            <div>
              <h2>Start a 30-day pilot</h2>
              <p className="ps-lead-sm">Tell us about your team. We will contact you to agree the pilot and how success is measured.</p>
            </div>
            <PilotForm />
          </div>
        </section>
      </main>

      <footer className="ps-foot">
        <div className="ps-wrap ps-foot-in">
          <span>© 2026 Tetraedge Tech. All rights reserved.</span>
          <span><Link href="/login">Log in</Link></span>
        </div>
      </footer>
    </div>
  )
}
