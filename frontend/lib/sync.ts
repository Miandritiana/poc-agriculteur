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
    const idFields = ['id', 'exploitation_id', 'user_id', 'parcelle_id']
    idFields.forEach(f => {
      if (payload[f] !== undefined && payload[f] !== null) {
        payload[f] = String(payload[f])
      }
    })

    // If ID is numeric (auto-increment legacy), strip it so backend generates UUID
    if (typeof record.id === 'number') delete payload.id

    // parcelle_id must be a valid UUID for Supabase FK
    if (typeof payload.parcelle_id === 'string' && !isUUID(payload.parcelle_id)) {
      payload.parcelle_id = null
    }

    // Remove client-only fields the backend doesn't need
    delete payload.synced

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
    const remote: import('./db').Parcelle[] = await res.json()
    await db.parcelles.bulkPut(remote.map(p => ({ ...p, synced: true })))
    console.log(`Pulled ${remote.length} parcelles.`)
  } catch (e) {
    console.error('Parcelles pull error:', e)
  }
}

async function pullInterventions() {
  try {
    const res = await fetch(`${API_URL}/interventions`)
    if (!res.ok) throw new Error(`Interventions pull failed: ${res.status}`)
    const remote: import('./db').Intervention[] = await res.json()
    await db.interventions.bulkPut(remote.map(i => ({ ...i, synced: true })))
    console.log(`Pulled ${remote.length} interventions.`)
  } catch (e) {
    console.error('Interventions pull error:', e)
  }
}

// async function pullStock() {
//   try {
//     const res = await fetch(`${API_URL}/stock`)
//     if (!res.ok) throw new Error(`Stock pull failed: ${res.status}`)
//     // Type as any[] — backend join adds a nested `produits` field not in Stock
//     // eslint-disable-next-line @typescript-eslint/no-explicit-any
//     const remote: any[] = await res.json()
//     await db.stock.bulkPut(
//       // eslint-disable-next-line @typescript-eslint/no-unused-vars
//       remote.map(({ produits: _produits, ...s }) => ({ ...s, synced: true } as import('./db').Stock))
//     )
//     console.log(`Pulled ${remote.length} stock items.`)
//   } catch (e) {
//     console.error('Stock pull error:', e)
//   }
// }

// Register Background Sync so the SW triggers sync when connectivity returns,
// even if the tab was in the background.
async function registerBackgroundSync() {
  if (typeof navigator === 'undefined') return
  if (!('serviceWorker' in navigator)) return
  try {
    const reg = await navigator.serviceWorker.ready
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ('sync' in reg) await (reg as any).sync.register('fieldlog-sync')
  } catch (_) {
    // Background Sync not supported in this browser — no-op
  }
}

export async function syncToBackend() {
  if (!navigator.onLine) {
    setStatus('pending')
    return
  }

  setStatus('syncing')

  // 1. Push local unsynced records — each table independently so one failure
  //    never blocks the others or the pull phase.
  let pushError = false
  for (const [table, endpoint] of [
    [db.parcelles,    'parcelles'],
    [db.interventions,'interventions'],
    [db.stock,        'stock'],
  ] as const) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await syncTable(table as any, endpoint)
    } catch (e) {
      console.error(`Push ${endpoint} failed:`, e)
      pushError = true
    }
  }

  // 2. Pull latest from backend — always runs, even if push had errors.
  //    Each pull has its own internal try-catch so one failure won't stop others.
  await Promise.all([
    pullParcelles(),
    pullInterventions(),
    // pullStock(),
    syncEphyWithBackend(),
  ])

  setStatus(pushError ? 'error' : 'synced')
}

let _interval: ReturnType<typeof setInterval> | null = null
let _started = false // guard against multiple startAutoSync calls (StrictMode / re-mounts)

export function startAutoSync() {
  if (typeof window === 'undefined' || _started) return
  _started = true

  // Listen to SW messages — Background Sync fires sync event in SW, which
  // then posts BACKGROUND_SYNC to all open clients.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'BACKGROUND_SYNC') {
        syncToBackend()
      }
    })
  }

  syncToBackend()
  _interval = setInterval(syncToBackend, 30_000)

  window.addEventListener('online', () => {
    setStatus('syncing')
    syncToBackend()
  })

  window.addEventListener('offline', () => {
    setStatus('pending')
    // Register background sync so SW notifies us when connectivity returns
    registerBackgroundSync()
  })
}

export function stopAutoSync() {
  if (_interval) clearInterval(_interval)
}