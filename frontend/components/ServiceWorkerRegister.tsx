'use client'

import { useEffect } from 'react'

/**
 * Registers /public/sw.js as the Service Worker.
 * Placed in layout.tsx so it runs once on every page load.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    // When the SW takes control of this page (first install or update),
    // reload so every CSS/JS chunk is fetched through the SW and gets cached.
    // Without this, resources loaded before the SW was active are never cached,
    // so the page loses styles when going offline.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload()
    })

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        console.log('[SW] Registered — scope:', reg.scope)
        reg.update()
      })
      .catch((err) => console.error('[SW] Registration failed:', err))
  }, [])

  return null
}
