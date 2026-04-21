'use client'

import { useEffect, useState } from 'react'
import { getSyncStatus, subscribeSyncStatus } from '@/lib/sync'

const labels = {
  synced:  { text: 'Synchronisé',  color: 'bg-green-100 text-green-700',  dot: 'bg-green-500' },
  pending: { text: 'En attente',   color: 'bg-yellow-100 text-yellow-700', dot: 'bg-yellow-500' },
  syncing: { text: 'Sync…',        color: 'bg-blue-100 text-blue-700',    dot: 'bg-blue-500 animate-pulse' },
  error:   { text: 'Erreur sync',  color: 'bg-red-100 text-red-700',      dot: 'bg-red-500' },
}

export function SyncStatus() {
  const [status, setStatus] = useState(getSyncStatus())

  useEffect(() => {
    const unsub = subscribeSyncStatus(setStatus)
    return unsub
  }, [])

  const cfg = labels[status]

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${cfg.color}`}>
      <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
      {cfg.text}
    </span>
  )
}