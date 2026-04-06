'use client'

import { useState, useEffect, useCallback } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let _deferredPrompt: BeforeInstallPromptEvent | null = null

export function usePWA() {
  const [canInstall, setCanInstall] = useState(false)
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    // Set initial state on mount
    if (typeof navigator !== 'undefined') {
      // Delay state update to avoid synchronous cascading render warning
      Promise.resolve().then(() => setIsOffline(!navigator.onLine))
    }
    // --- Install prompt ---
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      _deferredPrompt = e as BeforeInstallPromptEvent
      setCanInstall(true)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)

    // Hide button after install
    const onInstalled = () => setCanInstall(false)
    window.addEventListener('appinstalled', onInstalled)

    // --- Online/offline ---
    const goOffline = () => setIsOffline(true)
    const goOnline = () => setIsOffline(false)
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    }
  }, [])

  const install = useCallback(async () => {
    if (!_deferredPrompt) return
    await _deferredPrompt.prompt()
    const { outcome } = await _deferredPrompt.userChoice
    if (outcome === 'accepted') setCanInstall(false)
    _deferredPrompt = null
  }, [])

  return { canInstall, install, isOffline }
}
