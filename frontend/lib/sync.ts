import { db } from './db'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error'

let _status: SyncStatus = 'synced'
let _listeners: ((s: SyncStatus) => void)[] = []

export function getSyncStatus() {
  return _status
}

export function subscribeSyncStatus(fn: (s: SyncStatus) => void) {
  _listeners.push(fn)
  return () => { _listeners = _listeners.filter(l => l !== fn) }
}

function setStatus(s: SyncStatus) {
  _status = s
  _listeners.forEach(l => l(s))
}

async function syncTable<T extends { id?: string; synced: boolean }>(
  table: import('dexie').Table<T, import('dexie').IndexableType>,
  endpoint: string
) {
  // Use filter() instead of where().equals(0) — Dexie stores booleans as booleans,
  // not numbers, so equals(0) never matches false.
  const unsynced = await table.filter(r => !r.synced).toArray()
  for (const record of unsynced) {
    // Strip the local Dexie auto-increment integer id from the payload.
    // The backend generates its own UUID; sending an integer id here caused 422
    // because Pydantic rejected int where it expected Optional[str].
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _localId, ...payload } = record as typeof record & { id?: unknown }
    const res = await fetch(`${API_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const errBody = await res.text().catch(() => '(no body)')
      console.error(`${endpoint} 422 detail:`, errBody, 'payload:', JSON.stringify(payload))
      throw new Error(`${endpoint} sync failed: ${res.status}`)
    }
    // Cast to `any` — Dexie's UpdateSpec generic doesn't accept Partial<T> directly
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (table.update as any)(record.id!, { synced: true })
  }
}

export async function syncToBackend() {
  if (!navigator.onLine) {
    setStatus('pending')
    return
  }

  const counts = await Promise.all([
    db.parcelles.filter(r => !r.synced).count(),
    db.interventions.filter(r => !r.synced).count(),
  ])

  if (counts.every(c => c === 0)) {
    setStatus('synced')
    return
  }

  setStatus('syncing')

  try {
    await syncTable(db.parcelles, 'parcelles')
    await syncTable(db.interventions, 'interventions')
    // produits + stock backend endpoints come in Chantier 3 — skip for now
    setStatus('synced')
  } catch (e) {
    console.error('Sync failed', e)
    setStatus('error')
  }
}

let _interval: ReturnType<typeof setInterval> | null = null
let _started = false // guard against multiple startAutoSync calls (StrictMode / re-mounts)

export function startAutoSync() {
  if (typeof window === 'undefined' || _started) return
  _started = true

  syncToBackend()
  _interval = setInterval(syncToBackend, 30_000)

  window.addEventListener('online', () => {
    setStatus('syncing')
    syncToBackend()
  })
  window.addEventListener('offline', () => setStatus('pending'))
}

export function stopAutoSync() {
  if (_interval) clearInterval(_interval)
}