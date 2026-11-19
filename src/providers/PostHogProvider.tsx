'use client'

import posthog from 'posthog-js'
import { PostHogProvider as PHProvider } from 'posthog-js/react'
import { useEffect } from 'react'

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
    const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com'

    if (posthogKey && typeof window !== 'undefined' && !posthog.__loaded) {
      posthog.init(posthogKey, {
        api_host: posthogHost,
        person_profiles: 'always',
        capture_pageview: true,
        capture_pageleave: true,
        session_recording: {
          recordCrossOriginIframes: false,
          maskAllInputs: false,
          maskInputOptions: {
            password: true,
          },
        },
        autocapture: true,
        // Uncaught errors and unhandled promise rejections -> PostHog error tracking (Ops Monitor)
        capture_exceptions: true,
        loaded: (ph) => {
          ph.register({
            app: 'meu_amor',
            platform: 'meu_amor_web'
          })
        }
      })

    }
  }, [])

  return <PHProvider client={posthog}>{children}</PHProvider>
}
