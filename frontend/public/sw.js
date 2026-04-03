// ============================================================
//  FieldLog Pro — Service Worker (Manual Robust version)
//  Ensures offline functionality for Next.js App Router
// ============================================================

const CACHE_NAME = 'fieldlog-app-v2'
const STATIC_CACHE = 'fieldlog-static-v2'
const API_CACHE = 'fieldlog-api-v2'

const APP_SHELL = [
  '/',
  '/map',
  '/intervention',
  '/ift',
  '/export',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== STATIC_CACHE && k !== API_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // 1. Next.js Static Assets: StaleWhileRevalidate
  // Crucial to avoid ChunkLoadError offline
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE))
    return
  }

  // 2. Map tiles and IGN API: CacheFirst
  if (
    url.hostname.includes('maplibre.org') ||
    url.hostname.includes('geopf.fr') ||
    url.hostname.includes('openstreetmap.org')
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE))
    return
  }

  // 3. Backend API: NetworkFirst with offline cache fallback
  if (url.pathname.startsWith('/api/backend/')) {
    event.respondWith(networkFirst(request, API_CACHE))
    return
  }

  // 4. Navigation (HTML): NetworkFirst, fallback to cached App Shell
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, CACHE_NAME, true))
    return
  }

  // 5. Default: NetworkFirst
  event.respondWith(networkFirst(request, CACHE_NAME))
})

// --- Caching Strategies ---

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone())
    return res
  }).catch(() => null)
  return cached || network
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request)
  if (cached) return cached
  try {
    const res = await fetch(request)
    if (res.ok) {
        const cache = await caches.open(cacheName)
        cache.put(request, res.clone())
    }
    return res
  } catch (e) {
    return new Response('Offline', { status: 503 })
  }
}

async function networkFirst(request, cacheName, isNav = false) {
  try {
    const res = await fetch(request)
    if (res.ok) {
      const cache = await caches.open(cacheName)
      cache.put(request, res.clone())
    }
    return res
  } catch (e) {
    const cached = await caches.match(request)
    if (cached) return cached
    if (isNav) {
      const fallback = await caches.match('/')
      if (fallback) return fallback
    }
    return new Response('Offline', { status: 503 })
  }
}
