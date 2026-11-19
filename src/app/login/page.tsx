'use client'
import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { AlertCircle, Users, Activity, TrendingUp, Mail, LogIn, FlaskConical, ArrowLeft, Send, KeyRound } from 'lucide-react'
import { getTenantBranding } from '@/lib/config/tenant'
import { captureOpsEvent, OPS_EVENTS } from '@/lib/telemetry'

const branding = getTenantBranding()

const STATS = [
  { icon: Users, label: 'Doctors Managed', value: '2,400+' },
  { icon: Activity, label: 'Monthly Visits', value: '18,000' },
  { icon: TrendingUp, label: 'Conversion Rate', value: '94%' },
]

// Test employee IDs used in dev mode for instant role switching
const DEV_ROLES = [
  { role: 'rep', label: '👤 Field Rep', employeeId: 'MEU0065' },
  { role: 'area_manager', label: '📋 Area Manager (Udayan)', employeeId: 'MEU0020' },
  { role: 'division_manager', label: '🗺️ Division Manager (G.Mohan)', employeeId: 'MEU0003' },
  { role: 'admin', label: '🏢 CEO / Admin', employeeId: 'MEU0001' },
]

function LoginContent() {
  const supabase = createClient()
  const [activeTab, setActiveTab] = useState<'otp' | 'dev'>('otp')
  const [step, setStep] = useState<'email' | 'otp'>('email')
  const [inputVal, setInputVal] = useState('') // stores either Employee ID or Email
  const [otpToken, setOtpToken] = useState('')
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  const [employeeId, setEmployeeId] = useState('') // kept for dev mode compatibility
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [signupSuccess, setSignupSuccess] = useState(false)
  const [isDevMode, setIsDevMode] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    // Detect dev mode only on the client after hydration
    const host = window.location.hostname;
    // Dev mode is strictly enabled ONLY when NEXT_PUBLIC_ALLOW_DEV_LOGIN === 'true' (never in production releases)
    const isLocalOrLan = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.') || host.endsWith('.local') || host.includes('trycloudflare.com') || host.includes('loca.lt');
    const devMode = process.env.NEXT_PUBLIC_ALLOW_DEV_LOGIN === 'true' && (isLocalOrLan || searchParams.get('devMode') === 'true');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window.location is only available on the client after hydration
    setIsDevMode(devMode)
    if (devMode && !searchParams.get('email')) {
      setActiveTab('dev')
    } else {
      setActiveTab('otp')
    }

    const emailParam = searchParams.get('email')
    const signupParam = searchParams.get('signup')
    const errorParam = searchParams.get('error')
    if (emailParam) {
      setInputVal(emailParam)
      setEmployeeId(emailParam)
    }
    if (signupParam === 'success') setSignupSuccess(true)

    // Ops Monitor: landing here after being bounced from the app (not a sign-out) is a lost session
    const redirectedFrom = searchParams.get('redirectedFrom')
    const reason = searchParams.get('reason')
    if ((redirectedFrom || reason === 'session_expired') && !searchParams.get('signedOut')) {
      captureOpsEvent(OPS_EVENTS.sessionLost, { from: redirectedFrom, reason: reason || 'no_session' })
    }
    if (errorParam) {
      captureOpsEvent(OPS_EVENTS.loginError, { stage: 'callback', code: errorParam, input: emailParam })
    }

    if (errorParam === 'no_employee_record') {
      const email = searchParams.get('email') || ''
      setError(`Your email/employee record (${email}) is not registered in the system. Please contact your Admin to register.`)
    } else if (errorParam === 'auth_failed') {
      setError('Authentication failed. Please try again.')
    }
  }, [searchParams])

  useEffect(() => {
    if (resendCooldown === 0) return
    const timer = setInterval(() => {
      setResendCooldown((prev) => prev - 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const maskEmail = (email: string) => {
    const parts = email.split('@')
    if (parts.length !== 2) return email
    const name = parts[0]
    const domain = parts[1]
    if (name.length <= 2) return `${name[0]}*@${domain}`
    return `${name[0]}${'*'.repeat(Math.min(name.length - 2, 5))}${name[name.length - 1]}@${domain}`
  }

  /* ─── Method A: Magic OTP Sign-In (Production) ─── */
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setInfo(null)

    const trimmedInput = inputVal.trim()
    if (!trimmedInput) {
      setError('Please enter your Employee ID or Email.')
      setLoading(false)
      return
    }

    // 1. SEC-10 & SEC-08: Verify employee via server action to prevent client data scraping & wildcard injection
    const { lookupEmployeeForLoginAction } = await import('./actions')
    const lookup = await lookupEmployeeForLoginAction(trimmedInput)

    if (!lookup.success || !lookup.email) {
      captureOpsEvent(OPS_EVENTS.loginError, { stage: 'lookup', input: trimmedInput, message: lookup.error || null })
      setError(lookup.error || 'Employee lookup failed. Please contact your Admin.')
      setLoading(false)
      return
    }

    const emailToSend = lookup.email
    setRegisteredEmail(emailToSend)

    // 2. Call Supabase auth to send OTP
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: emailToSend,
      options: {
        shouldCreateUser: true, // Auto-create if not yet registered in auth schema
      }
    })

    if (otpError) {
      console.error('OTP sending error:', otpError)
      captureOpsEvent(OPS_EVENTS.loginError, { stage: 'send_otp', input: trimmedInput, message: otpError.message })
      setError(otpError.message)
      setLoading(false)
      return
    }

    setInfo(`Secure code sent successfully! Check your inbox.`)
    setStep('otp')
    setLoading(false)
    setResendCooldown(60)
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setInfo(null)

    const token = otpToken.trim()
    if (!token || (token.length !== 6 && token.length !== 8)) {
      setError('Please enter the 6 or 8-digit verification code.')
      setLoading(false)
      return
    }

    // Call Supabase verification
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: registeredEmail,
      token,
      type: 'email'
    })

    if (verifyError) {
      console.error('OTP verification error:', verifyError)
      captureOpsEvent(OPS_EVENTS.loginError, { stage: 'verify_otp', input: registeredEmail, message: verifyError.message })
      setError(verifyError.message || 'Invalid or expired verification code. Please try again.')
      setLoading(false)
      return
    }

    setInfo('✅ Verification successful! Redirecting to your dashboard...')

    // SEC-10: Determine employee record via server action for clean routing
    const { lookupEmployeeForLoginAction } = await import('./actions')
    const empLookup = await lookupEmployeeForLoginAction(registeredEmail)
    const role = empLookup.role

    setTimeout(() => {
      if (role === 'rep' || role === 'area_manager') {
        router.push('/dashboard/doctors')
      } else {
        router.push('/dashboard')
      }
    }, 1000)
  }

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return
    setLoading(true)
    setError(null)
    setInfo(null)

    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: registeredEmail,
      options: {
        shouldCreateUser: true
      }
    })

    if (otpError) {
      setError(otpError.message)
      setLoading(false)
      return
    }

    setInfo('A new secure code has been sent.')
    setResendCooldown(60)
    setLoading(false)
  }

  /* ─── Method B: Dev Mode — Employee ID instant session ─── */
  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    if (!employeeId.trim()) {
      setError('Enter your Employee ID to continue in dev mode.')
      setLoading(false)
      return
    }

    // Look up the employee record via server action
    const { lookupEmployeeForLoginAction } = await import('./actions')
    const lookup = await lookupEmployeeForLoginAction(employeeId.trim())

    if (!lookup.success || !lookup.id) {
      setError(lookup.error || `No employee found for "${employeeId.trim()}".`)
      setLoading(false)
      return
    }

    setInfo(`✅ Signing in as ${lookup.name} (${lookup.role})...`)
    // Redirect through the dev-login endpoint which authenticates via Supabase in non-prod
    window.location.href = `/api/auth/dev-login?id=${encodeURIComponent(lookup.id)}`
  }


  return (
    <div className="auth-page">
      {/* ── Brand Hero (desktop left panel) ── */}
      <div className="auth-hero" style={{ position: 'relative', zIndex: 1 }}>
        <div className="auth-hero-blob auth-hero-blob-top" />

        {/* Logo */}
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(59,111,255,0.35)', overflow: 'hidden' }}>
            <Image src="/logo.png" alt={`${branding.name} Logo`} width={48} height={48} priority style={{ objectFit: 'contain', width: 48, height: 48 }} />
          </div>
          <div>
            <div style={{ fontWeight: 900, fontSize: '1.125rem', color: '#fff', letterSpacing: '-0.01em' }}>{branding.name}</div>
            <div style={{ fontSize: '0.625rem', fontWeight: 700, color: 'rgba(255,255,255,0.35)', letterSpacing: '0.2em', textTransform: 'uppercase', marginTop: 1 }}>Intelligence Console</div>
          </div>
        </div>

        {/* Tagline */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1 className="auth-hero-title">
            Your headquarters,<br /><span>at a glance.</span>
          </h1>
          <p className="auth-hero-subtitle">
            Track doctor relationships, log visits, and drive sales conversion — all from one intelligent dashboard.
          </p>
        </div>

        {/* Stats */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="auth-hero-stats">
            {STATS.map((s) => (
              <div key={s.label}>
                <div className="auth-hero-stat-value">{s.value}</div>
                <div className="auth-hero-stat-label">{s.label}</div>
              </div>
            ))}
          </div>
          <p style={{ fontSize: '0.6875rem', textAlign: 'center', color: 'rgba(255,255,255,0.2)', marginTop: '1.25rem', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>
            © 2026 TetraEdge Technologies
          </p>
        </div>
      </div>

      {/* ── Auth Form Panel ── */}
      <div className="auth-panel">
        <div className="auth-panel-blob" />
        <div className="auth-panel-inner">

          {/* Mobile logo (hidden on desktop) */}
          <div className="auth-logo">
            <div className="auth-logo-mark">
              <Image src="/logo.png" alt={`${branding.name} Logo`} width={56} height={56} style={{ objectFit: 'contain', width: 56, height: 56 }} />
            </div>
            <div>
              <div className="auth-logo-name">{branding.name}</div>
              <div className="auth-logo-tagline">Intelligence Console</div>
            </div>
          </div>

          <div className="auth-card">
            <div className="auth-card-accent-bar" />

            <div style={{ marginBottom: '1.75rem' }}>
              <h2 className="auth-card-title">Welcome back</h2>
              <p className="auth-card-subtitle">Access your field intelligence dashboard.</p>
            </div>

            {/* Success banner from signup */}
            {signupSuccess && (
              <div className="alert alert-success" style={{ marginBottom: '1.5rem' }}>
                <Activity size={16} className="alert-icon" />
                <span>Account created! Check your email to verify before signing in.</span>
              </div>
            )}

            {/* Tab switcher (dev mode only) */}
            {isDevMode && (
              <div className="auth-tabs">
                <button
                  className={`auth-tab ${activeTab === 'otp' ? 'active' : ''}`}
                  onClick={() => setActiveTab('otp')}
                  type="button"
                >
                  ✉️ OTP Sign-In
                </button>
                <button
                  className={`auth-tab ${activeTab === 'dev' ? 'active' : ''}`}
                  onClick={() => setActiveTab('dev')}
                  type="button"
                >
                  🧪 Dev Mode
                </button>
              </div>
            )}

            {/* ── TAB: OTP Sign-In ── */}
            {activeTab === 'otp' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {step === 'email' ? (
                  <form onSubmit={handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div>
                      <label className="form-label-dark">EMPLOYEE ID OR EMAIL</label>
                      <div className="input-icon-wrap">
                        <Mail size={18} className="input-icon" />
                        <input
                          type="text"
                          className="input-dark"
                          value={inputVal}
                          onChange={(e) => setInputVal(e.target.value)}
                          placeholder="e.g. MEU0002 or name@prezo.example.com"
                          required
                        />
                      </div>
                      <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', marginTop: '0.5rem', lineHeight: 1.5 }}>
                        Enter your Employee ID or registered email. We will verify your account and send a 6-digit secure code to your email.
                      </p>
                    </div>

                    {error && (
                      <div className="alert alert-error">
                        <AlertCircle size={16} className="alert-icon" />
                        <span>{error}</span>
                      </div>
                    )}
                    {info && (
                      <div className="alert alert-success">
                        <Activity size={16} className="alert-icon" />
                        <span>{info}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-auth-primary"
                    >
                      {loading ? 'Sending code...' : 'Send Verification Code'}
                      {!loading && <Send size={18} />}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <label className="form-label-dark">SECURE VERIFICATION CODE</label>
                        <button
                          type="button"
                          onClick={() => { setStep('email'); setError(null); setInfo(null); }}
                          style={{ background: 'none', border: 'none', color: '#3B6FFF', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          <ArrowLeft size={12} /> Edit Email/ID
                        </button>
                      </div>

                      <p style={{ fontSize: '0.8125rem', color: 'rgba(255,255,255,0.5)', marginBottom: '0.875rem', lineHeight: 1.5 }}>
                        Enter the secure code sent to <strong style={{ color: '#fff' }}>{maskEmail(registeredEmail)}</strong>.
                      </p>

                      <div className="input-icon-wrap">
                        <KeyRound size={18} className="input-icon" />
                        <input
                          type="text"
                          maxLength={8}
                          pattern="[0-9]{6,8}"
                          inputMode="numeric"
                          className="input-dark"
                          value={otpToken}
                          onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, ''))}
                          placeholder="00000000"
                          required
                          style={{ letterSpacing: '0.25rem', textAlign: 'center', fontSize: '1.125rem', fontWeight: 'bold' }}
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="alert alert-error">
                        <AlertCircle size={16} className="alert-icon" />
                        <span>{error}</span>
                      </div>
                    )}
                    {info && (
                      <div className="alert alert-success">
                        <Activity size={16} className="alert-icon" />
                        <span>{info}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-auth-primary"
                    >
                      {loading ? 'Verifying...' : 'Verify & Sign In'}
                      {!loading && <LogIn size={18} />}
                    </button>

                    <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.5rem' }}>
                      {resendCooldown > 0 ? (
                        <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)' }}>
                          Resend code in {resendCooldown}s
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={loading}
                          style={{ background: 'none', border: 'none', color: '#3B6FFF', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                        >
                          Resend Verification Code
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ── TAB: Dev Mode ── */}
            {activeTab === 'dev' && isDevMode && (
              <form onSubmit={handleDevLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="dev-mode-panel">
                  <div className="dev-mode-badge">
                    <FlaskConical size={11} />
                    Dev / Test Mode
                  </div>
                  <p style={{ fontSize: '0.8125rem', color: 'rgba(255,255,255,0.5)', lineHeight: 1.6, margin: '0 0 0.5rem 0' }}>
                    Select a role preset or enter an Employee ID below to test:
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.375rem' }}>
                    {[
                      { label: '👤 Rep (Manoj)', id: 'MEU0065' },
                      { label: '📋 Area Mgr (Udayan)', id: 'MEU0020' },
                      { label: '🗺️ Div Mgr (G. Mohan)', id: 'MEU0003' },
                      { label: '🏢 CEO (Balaji)', id: 'MEU0001' }
                    ].map(preset => (
                      <a
                        key={preset.id}
                        href={`/api/auth/dev-login?id=${preset.id}`}
                        style={{
                          background: '#1E293B',
                          border: '1px solid #3B82F6',
                          borderRadius: '0.5rem',
                          padding: '0.625rem 0.75rem',
                          color: '#FFFFFF',
                          fontSize: '0.8125rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'center',
                          textDecoration: 'none',
                          display: 'block'
                        }}
                      >
                        {preset.label}
                      </a>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="form-label-dark">EMPLOYEE ID</label>
                  <div className="input-icon-wrap">
                    <Users size={18} className="input-icon" />
                    <input
                      type="text"
                      className="input-dark"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="e.g. MR-001 or MATNABM2"
                      required
                    />
                  </div>
                </div>

                {error && (
                  <div className="alert alert-error">
                    <AlertCircle size={16} className="alert-icon" />
                    <span>{error}</span>
                  </div>
                )}
                {info && (
                  <div className="alert alert-success">
                    <Activity size={16} className="alert-icon" />
                    <span>{info}</span>
                  </div>
                )}

                <button type="submit" disabled={loading} className="btn-auth-primary">
                  {loading ? 'Signing in...' : 'Sign In as This Employee'}
                  {!loading && <LogIn size={20} />}
                </button>
              </form>
            )}

            <div className="auth-footer-text">
              New user?{' '}
              <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.875rem' }}>
                Contact your Admin — accounts are pre-registered.
              </span>
            </div>
          </div>

          <p className="auth-copyright">© 2026 TetraEdge Technologies</p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0D1117', color: '#fff', fontFamily: 'Inter, sans-serif' }}>
        Loading...
      </div>
    }>
      <LoginContent />
    </Suspense>
  )
}
