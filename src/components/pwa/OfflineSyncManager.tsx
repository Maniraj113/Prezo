'use client'
// src/components/pwa/OfflineSyncManager.tsx
// =============================================================================
// Replays visits that were logged while offline and shows a compact status pill.
// Mounted once in DashboardShell so it runs on every dashboard screen.
// =============================================================================

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { CloudOff, RefreshCw, AlertTriangle, X } from 'lucide-react'
import { logVisitAction } from '@/app/dashboard/visits/actions'
import {
  isNetworkError,
  listQueuedVisits,
  onQueueChange,
  removeQueuedVisit,
  updateQueuedVisit,
  type QueuedVisit,
} from '@/lib/offline/visitQueue'
import { formatDoctorName } from '@/lib/doctorName'

const RETRY_INTERVAL_MS = 60_000

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}
const getOnline = () => navigator.onLine
const getServerOnline = () => true

export function OfflineSyncManager() {
  const router = useRouter()
  const [queue, setQueue] = useState<QueuedVisit[]>([])
  const online = useSyncExternalStore(subscribeOnline, getOnline, getServerOnline)
  const [syncing, setSyncing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const syncingRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      setQueue(await listQueuedVisits())
    } catch {
      // IndexedDB unavailable (private mode): nothing queued
    }
  }, [])

  const flush = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine) return
    syncingRef.current = true
    setSyncing(true)
    let syncedAny = false

    try {
      const items = await listQueuedVisits()
      for (const item of items) {
        if (item.lastError) continue // rejected by server: needs the user's attention
        try {
          const result = await logVisitAction(item.payload)
          if (result.success) {
            await removeQueuedVisit(item.id)
            syncedAny = true
          } else {
            await updateQueuedVisit({ ...item, attempts: item.attempts + 1, lastError: result.error || 'Rejected by server' })
          }
        } catch (err) {
          if (isNetworkError(err)) break // still offline: stop and retry later
          await updateQueuedVisit({ ...item, attempts: item.attempts + 1, lastError: 'Unexpected error while syncing' })
        }
      }
    } finally {
      syncingRef.current = false
      setSyncing(false)
      await refresh()
      if (syncedAny) router.refresh()
    }
  }, [refresh, router])

  useEffect(() => {
    // Load the persisted queue, then try to sync it (deferred out of the effect body)
    const initial = window.setTimeout(() => { refresh().then(flush) }, 0)

    const handleOnline = () => { flush() }
    window.addEventListener('online', handleOnline)
    const unsubscribe = onQueueChange(refresh)
    const timer = window.setInterval(flush, RETRY_INTERVAL_MS)

    return () => {
      window.removeEventListener('online', handleOnline)
      unsubscribe()
      window.clearInterval(timer)
      window.clearTimeout(initial)
    }
  }, [refresh, flush])

  const failed = queue.filter(q => q.lastError)
  const pending = queue.length - failed.length

  // Connectivity itself is shown by <OfflineBanner />; this pill only reports queued visits
  if (queue.length === 0) return null

  const tone = failed.length > 0 ? 'is-error' : !online ? 'is-offline' : 'is-pending'
  const label = failed.length > 0
    ? `${failed.length} visit${failed.length > 1 ? 's' : ''} need attention`
    : !online
      ? `${pending} visit${pending > 1 ? 's' : ''} saved on phone`
      : `${pending} visit${pending > 1 ? 's' : ''} syncing`

  return (
    <div className="offline-sync" role="status" aria-live="polite">
      <button type="button" className={`offline-sync__pill ${tone}`} onClick={() => setExpanded(v => !v)}>
        {failed.length > 0 ? <AlertTriangle size={14} /> : !online ? <CloudOff size={14} /> : <RefreshCw size={14} className={syncing ? 'spin' : ''} />}
        <span>{label}</span>
      </button>

      {expanded && queue.length > 0 && (
        <div className="offline-sync__panel">
          {queue.map(item => (
            <div key={item.id} className="offline-sync__row">
              <div className="offline-sync__text">
                <div className="offline-sync__name">{formatDoctorName(item.doctorName)}</div>
                <div className="offline-sync__meta">
                  {item.lastError ? item.lastError : `Saved ${new Date(item.queuedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`}
                </div>
              </div>
              {item.lastError && (
                <button type="button" className="offline-sync__discard" aria-label="Discard visit" onClick={() => removeQueuedVisit(item.id)}>
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
          {online && pending > 0 && (
            <button type="button" className="offline-sync__retry" onClick={flush} disabled={syncing}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
