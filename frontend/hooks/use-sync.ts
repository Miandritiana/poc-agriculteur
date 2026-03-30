import { useEffect, useState } from 'react'
import { syncToBackend } from '@/lib/sync'

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error'

export function useSync() {
  const [status, setStatus] = useState<SyncStatus>('synced')

  useEffect(() => {
    const handleOnline = async () => {
      setStatus('syncing')
      try {
        await syncToBackend()
        setStatus('synced')
      } catch (e) {
        setStatus('error')
      }
    }

    const handleOffline = () => {
      setStatus('pending')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // Sync every 30 seconds if online
    const interval = setInterval(() => {
      if (navigator.onLine) handleOnline()
    }, 30000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(interval)
    }
  }, [])

  return { status }
}