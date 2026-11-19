// src/lib/offline/visitQueue.ts
// =============================================================================
// Offline Visit Queue (IndexedDB)
//
// Field reps often lose signal inside clinics. When logVisitAction cannot reach
// the server, the visit payload is stored here and replayed by
// <OfflineSyncManager /> as soon as the device is back online.
//
// Each queued visit carries a client-generated UUID (client_visit_id) that the
// server uses as the visit's primary key, so a replay after a lost response is
// inserted exactly once.
// =============================================================================

const DB_NAME = 'meu-amor-offline'
const DB_VERSION = 1
const STORE = 'pendingVisits'
const CHANGE_EVENT = 'meu-amor:visit-queue-changed'

export type QueuedVisitPayload = {
  doctor_id: string
  rep_id?: string
  reaction: 'interested' | 'neutral' | 'resistant'
  products_pushed: string[] | null
  promises: string | null
  next_action: string | null
  personal_notes?: string | null
  follow_up_days: number
  follow_up_time?: string | null
  visit_date?: string | null
  committed?: boolean
  commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
  committed_product_ids?: string[] | null
  logged_by_role?: 'rep' | 'manager'
  client_visit_id: string
  /** Personal details changed in the visit form (only changed keys) */
  doctor_updates?: { dob?: string | null; anniversary?: string | null; behavior_notes?: string | null }
}

export type QueuedVisit = {
  id: string
  payload: QueuedVisitPayload
  doctorName: string
  queuedAt: string
  attempts: number
  /** Set when the server rejected the visit (not a network failure). */
  lastError: string | null
}

function isSupported(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

/** Generates a RFC 4122 v4 UUID (crypto.randomUUID needs a secure context). */
export function newClientVisitId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * True when an error thrown by a server action means "could not reach the
 * server" (offline, DNS failure, dropped connection) rather than a rejection.
 */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (err instanceof TypeError) return true
  const message = err instanceof Error ? err.message : String(err ?? '')
  return /failed to fetch|network|load failed|fetch failed|connection/i.test(message)
}

export async function enqueueVisit(payload: QueuedVisitPayload, doctorName: string): Promise<void> {
  if (!isSupported()) throw new Error('Offline storage is not available on this device.')
  const item: QueuedVisit = {
    id: payload.client_visit_id,
    payload,
    doctorName,
    queuedAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  }
  await withStore('readwrite', store => store.put(item))
  notifyChange()
}

export async function listQueuedVisits(): Promise<QueuedVisit[]> {
  if (!isSupported()) return []
  const items = await withStore<QueuedVisit[]>('readonly', store => store.getAll() as IDBRequest<QueuedVisit[]>)
  return items.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
}

export async function updateQueuedVisit(item: QueuedVisit): Promise<void> {
  if (!isSupported()) return
  await withStore('readwrite', store => store.put(item))
  notifyChange()
}

export async function removeQueuedVisit(id: string): Promise<void> {
  if (!isSupported()) return
  await withStore('readwrite', store => store.delete(id))
  notifyChange()
}

/** Subscribes to queue changes (in this tab). Returns an unsubscribe function. */
export function onQueueChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CHANGE_EVENT, listener)
  return () => window.removeEventListener(CHANGE_EVENT, listener)
}
