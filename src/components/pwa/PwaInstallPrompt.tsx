'use client'

import React, { useEffect, useState } from 'react'
import Image from 'next/image'
import { X, ArrowDownToLine, Share, PlusSquare } from 'lucide-react'
import { getTenantBranding } from '@/lib/config/tenant'

/** Chrome's install prompt event (not in the standard DOM typings) */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export default function PwaInstallPrompt() {
  const branding = getTenantBranding()
  const [showAndroidPrompt, setShowAndroidPrompt] = useState(false)
  const [showIosPrompt, setShowIosPrompt] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // 1. Check if the app is already running in Standalone (Installed) Mode
    const isStandalone = 
      window.matchMedia('(display-mode: standalone)').matches || 
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true

    if (isStandalone) return

    // 2. Strict Desktop Filter: Only show PWA prompts on mobile/tablet devices (both UA and viewport width must match)
    const ua = window.navigator.userAgent
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)
    const isSmallScreen = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 768px)').matches

    if (!isMobileUA || !isSmallScreen) return

    // 3. Detect iOS details
    const isiOS = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window)

    // 4. Helper to verify if user dismissed prompt recently (within 7 days)
    const checkDismissed = () => {
      const dismissedTime = localStorage.getItem('pwa_prompt_dismissed')
      if (dismissedTime) {
        const daysDiff = (Date.now() - parseInt(dismissedTime, 10)) / (1000 * 60 * 60 * 24)
        return daysDiff < 7 // don't show again if dismissed within 7 days
      }
      return false
    }

    if (checkDismissed()) return

    // 5. Automatic prompt capture (Android / Chrome mobile)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      setShowAndroidPrompt(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)

    // 6. iOS fallback prompt check (Safari/Chrome on iOS do not have beforeinstallprompt)
    if (isiOS) {
      // Show iOS prompt after a short delay to feel native and not interrupt page load
      const timer = setTimeout(() => {
        setShowIosPrompt(true)
      }, 3000)
      return () => clearTimeout(timer)
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    }
  }, [])

  const handleDismissAndroid = () => {
    localStorage.setItem('pwa_prompt_dismissed', Date.now().toString())
    setShowAndroidPrompt(false)
  }

  const handleDismissIos = () => {
    localStorage.setItem('pwa_prompt_dismissed', Date.now().toString())
    setShowIosPrompt(false)
  }

  const handleInstallAndroid = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      console.log('User accepted the PWA install prompt')
    }
    setDeferredPrompt(null)
    setShowAndroidPrompt(false)
  }

  // --- RENDERING ---

  // 1. Android/Chrome Mobile Banner (Sleek Centered Modal with Giant Buttons)
  if (showAndroidPrompt) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-[6px] animate-fade-in p-4">
        <style>{`
          @keyframes scale-up {
            0% { transform: scale(0.9) translateY(10px); opacity: 0; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
          }
          @keyframes fade-in {
            0% { opacity: 0; }
            100% { opacity: 1; }
          }
          .animate-scale-up {
            animation: scale-up 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
          }
          .animate-fade-in {
            animation: fade-in 0.25s ease-out forwards;
          }
        `}</style>
        
        <div 
          className="relative w-full max-w-[400px] rounded-[28px] p-7 flex flex-col gap-6 overflow-hidden animate-scale-up"
          style={{
            background: 'rgba(22, 27, 34, 0.98)',
            backdropFilter: 'blur(24px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
            textAlign: 'center',
          }}
        >
          {/* Subtle Close X button in top right */}
          <button 
            onClick={handleDismissAndroid}
            className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', outline: 'none' }}
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Logo container - Centered and Enlarged */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem', marginTop: '0.5rem' }}>
            <div style={{
              width: '76px',
              height: '76px',
              background: '#FFFFFF',
              borderRadius: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 30px rgba(59, 111, 255, 0.25)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              overflow: 'hidden',
            }}>
              <Image src="/icon.png" alt={`${branding.name} Logo`} width={56} height={56} className="w-14 h-14 object-contain" />
            </div>
            
            <div>
              <h3 className="font-extrabold text-xl text-white font-sans" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.4rem', letterSpacing: '-0.02em', margin: 0 }}>
                Install {branding.name}
              </h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed" style={{ maxWidth: '300px', margin: '0.5rem auto 0 auto' }}>
                Add to your home screen for a fast, native full-screen experience.
              </p>
            </div>
          </div>

          {/* Large Vertical Stacked Buttons for Extreme Ease of Use */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', marginTop: '0.5rem' }}>
            <button 
              onClick={handleInstallAndroid}
              className="w-full rounded-2xl font-extrabold text-white transition-all active:scale-[0.97] flex items-center justify-center gap-2.5 hover:brightness-110 active:brightness-95"
              style={{
                background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)',
                fontSize: '1.0625rem',
                height: '3.75rem',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <ArrowDownToLine size={20} strokeWidth={2.5} />
              Install App Now
            </button>
            
            <button 
              onClick={handleDismissAndroid}
              className="w-full rounded-2xl font-bold text-slate-400 hover:text-white transition-all active:scale-[0.97]"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1.5px solid rgba(255, 255, 255, 0.08)',
                fontSize: '0.9375rem',
                height: '3.25rem',
                cursor: 'pointer',
              }}
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    )
  }

  // 2. iOS Safari Instruction Banner (Sleek Centered Modal with Giant Buttons)
  if (showIosPrompt) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-[6px] animate-fade-in p-4">
        <style>{`
          @keyframes scale-up {
            0% { transform: scale(0.9) translateY(10px); opacity: 0; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
          }
          @keyframes fade-in {
            0% { opacity: 0; }
            100% { opacity: 1; }
          }
          .animate-scale-up {
            animation: scale-up 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
          }
          .animate-fade-in {
            animation: fade-in 0.25s ease-out forwards;
          }
        `}</style>

        <div 
          className="relative w-full max-w-[420px] rounded-[28px] p-7 flex flex-col gap-6 overflow-hidden animate-scale-up"
          style={{
            background: 'rgba(22, 27, 34, 0.98)',
            backdropFilter: 'blur(24px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          }}
        >
          {/* Subtle Close X button in top right */}
          <button 
            onClick={handleDismissIos}
            className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', outline: 'none' }}
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Logo container - Centered and Enlarged */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem', marginTop: '0.5rem' }}>
            <div style={{
              width: '76px',
              height: '76px',
              background: '#FFFFFF',
              borderRadius: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 30px rgba(59, 111, 255, 0.25)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              overflow: 'hidden',
            }}>
              <Image src="/icon.png" alt={`${branding.name} Logo`} width={56} height={56} className="w-14 h-14 object-contain" />
            </div>
            
            <div>
              <h3 className="font-extrabold text-xl text-white font-sans" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.4rem', letterSpacing: '-0.02em', margin: 0 }}>
                Install {branding.name}
              </h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed" style={{ maxWidth: '300px', margin: '0.5rem auto 0 auto' }}>
                Use it as a native full-screen app on your iPhone.
              </p>
            </div>
          </div>

          {/* Instruction Box */}
          <div style={{
            background: 'rgba(1, 4, 9, 0.6)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '16px',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            color: '#cbd5e1',
            fontSize: '0.875rem',
            textAlign: 'left',
          }}>
            <div className="flex items-center gap-3">
              <div style={{
                width: '26px',
                height: '26px',
                background: 'rgba(59, 111, 255, 0.15)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#3B6FFF',
                fontWeight: 'bold',
                flexShrink: 0,
              }}>1</div>
              <span className="flex items-center gap-1.5 flex-wrap">
                Tap the <span style={{ background: 'rgba(255,255,255,0.08)', padding: '4px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}><Share size={14} /></span> share button in Safari.
              </span>
            </div>
            <div style={{ height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />
            <div className="flex items-center gap-3">
              <div style={{
                width: '26px',
                height: '26px',
                background: 'rgba(59, 111, 255, 0.15)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#3B6FFF',
                fontWeight: 'bold',
                flexShrink: 0,
              }}>2</div>
              <span className="flex items-center gap-1.5 flex-wrap">
                Scroll down and select <span style={{ background: 'rgba(255,255,255,0.08)', padding: '2px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fff', fontWeight: 600 }}><PlusSquare size={14} /> Add to Home Screen</span>.
              </span>
            </div>
          </div>

          <button 
            onClick={handleDismissIos}
            className="w-full rounded-2xl font-extrabold text-white transition-all active:scale-[0.97] flex items-center justify-center hover:brightness-110 active:brightness-95"
            style={{
              background: 'linear-gradient(135deg, #3B6FFF 0%, #1D4ED8 100%)',
              boxShadow: '0 8px 24px rgba(59, 111, 255, 0.35)',
              fontSize: '1.0625rem',
              height: '3.75rem',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Got it
          </button>
        </div>
      </div>
    )
  }

  return null
}
