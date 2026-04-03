import { db } from './db'

const API_URL = '/api/backend'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function isUUID(val: string): boolean {
  return UUID_RE.test(val)
}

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
    const payload: Record<string, unknown> = { ...record } as Record<string, unknown>
    
    // Ensure all ID fields are strings (UUIDs) for Supabase/Pydantic
    // Backend to_str() will also handle it, but better on source.
    const idFields = ['id', 'exploitation_id', 'user_id', 'parcelle_id']
    idFields.forEach(f => {
      if (payload[f] !== undefined && payload[f] !== null) {
        payload[f] = String(payload[f])
      }
    })

    // If ID is numeric (auto-increment legacy), strip it so backend generates UUID
    if (typeof record.id === 'number') delete payload.id

    // parcelle_id must be a valid UUID for Supabase FK — if it's a Dexie
    // auto-increment integer ('1', '2', ...) null it out to avoid 500 FK violation.
    if (typeof payload.parcelle_id === 'string' && !isUUID(payload.parcelle_id)) {
      payload.parcelle_id = null
    }

    let res;
    try {
      res = await fetch(`${API_URL}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    } catch (fetchErr: any) {
      console.error(`Sync fetch failed to ${API_URL}/${endpoint}:`, fetchErr.message)
      throw fetchErr
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => '(no body)')
      console.error(`${endpoint} ${res.status} detail:`, errBody, 'payload:', JSON.stringify(payload))
      throw new Error(`${endpoint} sync failed: ${res.status}`)
    }
    // Cast to `any` — Dexie's UpdateSpec generic doesn't accept Partial<T> directly
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (table.update as any)(record.id!, { synced: true })
  }
}

import { syncEphyWithBackend } from './ephy-products'

async function pullParcelles() {
  try {
    const res = await fetch(`${API_URL}/parcelles`)
    if (!res.ok) throw new Error(`Parcelles pull failed: ${res.status}`)
    const remoteParcelles: import('./db').Parcelle[] = await res.json()
    
    // Merge into local Dexie. Since we use UUIDs from backend, 
    // bulkPut will update existing or add new.
    await db.parcelles.bulkPut(remoteParcelles.map((p: import('./db').Parcelle) => ({ ...p, synced: true })))
    console.log(`Synced ${remoteParcelles.length} parcelles.`)
  } catch (e) {
    console.error('Parcelles pull error:', e)
  }
}

export async function syncToBackend() {
  if (!navigator.onLine) {
    setStatus('pending')
    return
  }

  // Always sync when online
  setStatus('syncing')

  try {
    // 1. Push local changes
    await syncTable(db.parcelles, 'parcelles')
    await syncTable(db.interventions, 'interventions')
    
    // 2. Pull global data
    await Promise.all([
      pullParcelles(),
      syncEphyWithBackend()
    ])
    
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