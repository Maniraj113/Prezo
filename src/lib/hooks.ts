'use client'
// src/lib/hooks.ts
// =============================================================================
// Small shared React hooks.
//
// useOnChange: React's recommended "adjust state when a prop changes" pattern
// (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes).
// The update happens during render, so the screen never paints the stale
// state first and there is no second commit, unlike useEffect + setState.
//
// Dependencies must be stable between renders (primitives, props, state, or
// useMemo results) — exactly like a useEffect dependency list.
// =============================================================================

import { useState, useSyncExternalStore } from 'react'

function sameDeps(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false
  }
  return true
}

/**
 * Runs `fn` during render whenever any value in `deps` changes, and on the
 * first render (mirroring useEffect). `fn` may only update this component's state.
 */
export function useOnChange(deps: readonly unknown[], fn: () => void): void {
  const [prev, setPrev] = useState<readonly unknown[] | null>(null)
  if (prev === null || !sameDeps(prev, deps)) {
    setPrev(deps)
    fn()
  }
}

const noopSubscribe = () => () => {}

/** True after hydration on the client, false during SSR and the hydration render. */
export function useHasMounted(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false)
}

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

/** navigator.onLine as React state (true during SSR). */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
}
