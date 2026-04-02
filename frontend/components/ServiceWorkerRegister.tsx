'use client'

import { useEffect } from 'react'

/**
 * Registers /public/sw.js as the Service Worker.
 * Placed in layout.tsx so it runs once on every page load.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          console.log('[SW] Registered — scope:', reg.scope)
          // Check for updates every time the page loads
          reg.update()
        })
        .catch((err) => console.error('[SW] Registration failed:', err))
    }
  }, [])

  return null
}
