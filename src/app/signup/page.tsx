'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { AlertCircle, Mail, Lock, UserPlus, Users } from 'lucide-react'
import Link from 'next/link'
import { getTenantBranding } from '@/lib/config/tenant'
import { lookupEmployeeForSignupAction } from './actions'

const branding = getTenantBranding()

export default function SignUpPage() {
  const supabase = createClient()
  const [employeeId, setEmployeeId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [needsEmail, setNeedsEmail] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const router = useRouter()

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }

    setLoading(true)
    setError(null)

    // 1. Find the active employee by ID (server-side; the browser cannot read employees)
    const lookup = await lookupEmployeeForSignupAction(employeeId)

    if (!lookup.success) {
      setError(lookup.error || 'Employee ID not found. Please contact your manager.')
      setLoading(false)
      return
    }

    // Use the email entered by the user
    const finalEmail = email
    if (!finalEmail) {
      setError('Please provide your email address.')
      setLoading(false)
      return
    }

    // 2. Sign up with Supabase Auth
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: finalEmail,
      password,
      options: {
        data: {
          employee_id: employeeId.toUpperCase(),
          full_name: lookup.name || ''
        }
      }
    })

    if (signUpError) {
      setError(signUpError.message)
      setLoading(false)
      return
    }

    if (data.user) {
      setSuccess(true)
      setLoading(false)
      setTimeout(() => {
        router.push(`/login?email=${encodeURIComponent(finalEmail)}&signup=success`)
      }, 3000)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', fontFamily: 'Inter, Plus Jakarta Sans, sans-serif', background: 'linear-gradient(145deg, #0D1117 0%, #010409 100%)', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div style={{ position: 'absolute', top: '10%', right: '10%', width: '400px', height: '400px', background: 'radial-gradient(circle, rgba(59,111,255,0.08) 0%, transparent 70%)', zIndex: 0 }} />
      
      <div style={{ width: '100%', maxWidth: '420px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', marginBottom: '2.5rem' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '12px', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', overflow: 'hidden', border: '1px solid rgba(0,0,0,0.05)' }}>
            <Image src="/logo.png" alt="Logo" width={56} height={56} style={{ objectFit: 'contain' }} />
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 900, fontSize: '1.25rem', color: '#FFFFFF', letterSpacing: '-0.02em', lineHeight: 1.1 }}>{branding.name}</div>
            <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#94A3B8', letterSpacing: '0.15em', textTransform: 'uppercase', marginTop: '4px' }}>Intelligence Console</div>
          </div>
        </div>

        <div style={{ background: 'rgba(22, 27, 34, 0.8)', backdropFilter: 'blur(12px)', borderRadius: '2rem', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', padding: '2.5rem', border: '1px solid rgba(255,255,255,0.08)', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', background: 'linear-gradient(90deg, #3B6FFF, #8B5CF6)' }} />
          
          <div style={{ marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.03em', marginBottom: '0.75rem' }}>Create Account</h2>
            <p style={{ fontSize: '1rem', color: '#94A3B8', fontWeight: 400, lineHeight: 1.6 }}>Join the intelligence network today.</p>
          </div>

          {success ? (
            <div style={{ textAlign: 'center', padding: '2rem 0' }}>
              <div style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10B981', padding: '1.5rem', borderRadius: '1rem', border: '1px solid rgba(16, 185, 129, 0.2)', marginBottom: '1.5rem' }}>
                <p style={{ fontSize: '0.9375rem', fontWeight: 700, marginBottom: '0.5rem' }}>Success!</p>
                <p style={{ fontSize: '0.875rem' }}>Check your email and confirm your account before logging in.</p>
              </div>
              <p style={{ fontSize: '0.8125rem', color: '#94A3B8' }}>Redirecting to sign in...</p>
            </div>
          ) : (
            <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94A3B8', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>EMPLOYEE ID</label>
                <div style={{ position: 'relative' }}>
                  <Users size={18} style={{ position: 'absolute', left: '1.125rem', top: '50%', transform: 'translateY(-50%)', color: '#4B5563', pointerEvents: 'none' }} />
                  <input type="text" required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="e.g. MATNABM2" style={{ paddingLeft: '3rem', height: '3.25rem', fontSize: '0.9375rem', width: '100%', border: '1.5px solid rgba(255,255,255,0.1)', background: 'rgba(13, 17, 23, 0.6)', color: '#FFFFFF', borderRadius: '1rem', outline: 'none' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94A3B8', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>EMAIL ADDRESS</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={18} style={{ position: 'absolute', left: '1.125rem', top: '50%', transform: 'translateY(-50%)', color: '#4B5563', pointerEvents: 'none' }} />
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" style={{ paddingLeft: '3rem', height: '3.25rem', fontSize: '0.9375rem', width: '100%', border: '1.5px solid rgba(255,255,255,0.1)', background: 'rgba(13, 17, 23, 0.6)', color: '#FFFFFF', borderRadius: '1rem', outline: 'none' }} />
                </div>
              </div>


              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94A3B8', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>PASSWORD</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '1.125rem', top: '50%', transform: 'translateY(-50%)', color: '#4B5563', pointerEvents: 'none' }} />
                  <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={{ paddingLeft: '3rem', height: '3.25rem', fontSize: '0.9375rem', width: '100%', border: '1.5px solid rgba(255,255,255,0.1)', background: 'rgba(13, 17, 23, 0.6)', color: '#FFFFFF', borderRadius: '1rem', outline: 'none' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94A3B8', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>CONFIRM PASSWORD</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '1.125rem', top: '50%', transform: 'translateY(-50%)', color: '#4B5563', pointerEvents: 'none' }} />
                  <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" style={{ paddingLeft: '3rem', height: '3.25rem', fontSize: '0.9375rem', width: '100%', border: '1.5px solid rgba(255,255,255,0.1)', background: 'rgba(13, 17, 23, 0.6)', color: '#FFFFFF', borderRadius: '1rem', outline: 'none' }} />
                </div>
              </div>

              {error && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', padding: '0.875rem 1rem', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)', borderRadius: '0.875rem' }}>
                  <AlertCircle size={16} style={{ color: '#EF4444', flexShrink: 0 }} />
                  <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#DC2626' }}>{error}</p>
                </div>
              )}

              <button type="submit" disabled={loading} style={{ width: '100%', height: '3.5rem', fontSize: '1rem', fontWeight: 700, background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)', color: '#fff', border: 'none', borderRadius: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.625rem', opacity: loading ? 0.6 : 1, boxShadow: '0 8px 24px rgba(37,99,235,0.25)', marginTop: '0.5rem' }}>
                {loading ? 'Creating Account...' : 'Sign Up'}
                {!loading && <UserPlus size={20} />}
              </button>
            </form>
          )}

          <div style={{ marginTop: '2rem', textAlign: 'center' }}>
            <p style={{ color: '#94A3B8', fontSize: '0.875rem' }}>
              Already have an account?{' '}
              <Link href="/login" style={{ color: '#3B82F6', fontWeight: 700, textDecoration: 'none' }}>Sign In</Link>
            </p>
          </div>
        </div>
        <p style={{ textAlign: 'center', marginTop: '2.5rem', fontSize: '0.6875rem', color: '#4B5563', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 700 }}>© 2026 TetraEdge Technologies</p>
      </div>
    </div>
  )
}
