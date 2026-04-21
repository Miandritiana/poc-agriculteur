'use client'

import { useEffect, useState } from 'react'
import { getSyncStatus, subscribeSyncStatus, syncToBackend } from '@/lib/sync'
import { db } from '@/lib/db'

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error'

export function useSync() {
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus())

  useEffect(() => {
    // On mount: check if there are actually pending items and correct the displayed status.
    // Without this, the UI always starts as "synced" even when there's pending data.
    const checkInitialState = async () => {
      const counts = await Promise.all([
        db.parcelles.filter(r => !r.synced).count(),
        db.interventions.filter(r => !r.synced).count(),
      ])
      const hasPending = counts.some(c => c > 0)
      if (hasPending) {
        if (navigator.onLine) {
          await syncToBackend() // will broadcast status via subscribers
        } else {
          setStatus('pending')
        }
      }
    }

    checkInitialState()

    // Subscribe to status changes broadcast from sync.ts
    // (startAutoSync is called once at app level from Navbar — no need to restart it here)
    const unsubscribe = subscribeSyncStatus(setStatus)
    return unsubscribe
  }, [])

  return { status }
}
