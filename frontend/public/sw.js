// ============================================================
//  FieldLog Pro — Service Worker
//  Two-phase PWA strategy (as per CDC: "PWA native")
//
//  Phase 1 (install):  pre-cache the app shell
//  Phase 2 (fetch):    cache-first for shell, network-first for API
// ============================================================

const CACHE_NAME = 'fieldlog-shell-v1'
const API_CACHE  = 'fieldlog-api-v1'
const TILE_CACHE = 'fieldlog-tiles-v1'

// App-shell: the minimum files needed to render the app offline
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

// ── Phase 1: Install — pre-cache the app shell ─────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  )
  // Activate immediately, don't wait for old tabs to close
  self.skipWaiting()
})

// ── Activate — clean up old caches ─────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== API_CACHE && k !== TILE_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  )
  // Claim all open tabs immediately
  self.clients.claim()
})

// ── Phase 2: Fetch — intercept every request ───────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // 1. Backend API calls: NetworkFirst (cache for offline fallback)
  if (url.pathname.startsWith('/api/backend/') || url.pathname.startsWith('/api/wfs')) {
    event.respondWith(networkFirst(request, API_CACHE))
    return
  }

  // 2. Map tiles (OSM, IGN): CacheFirst (tiles don't change)
  if (
    url.hostname.includes('openstreetmap.org') ||
    url.hostname.includes('maplibre.org') ||
    url.hostname.includes('geopf.fr')
  ) {
    event.respondWith(cacheFirst(request, TILE_CACHE))
    return
  }

  // 3. Next.js static assets (_next/static): CacheFirst (hashed, immutable)
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request, CACHE_NAME))
    return
  }

  // 4. App pages: NetworkFirst, fall back to cached version
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, CACHE_NAME))
    return
  }

  // 5. Everything else: try network, then cache
  event.respondWith(networkFirst(request, CACHE_NAME))
})

// ── Strategy: NetworkFirst ──────────────────────────────────────────────────
async function networkFirst(request, cacheName) {
  try {
    const networkResponse = await fetch(request)
    // Cache successful GET responses
    if (networkResponse.ok && request.method === 'GET') {
      const cache = await caches.open(cacheName)
      cache.put(request, networkResponse.clone())
    }
    return networkResponse
  } catch {
    // Network failed — try cache
    const cached = await caches.match(request)
    if (cached) return cached
    // For navigation, return the cached root page as fallback
    if (request.mode === 'navigate') {
      const fallback = await caches.match('/')
      if (fallback) return fallback
    }
    return new Response('Hors-ligne — ressource non disponible', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

// ── Strategy: CacheFirst ────────────────────────────────────────────────────
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request)
  if (cached) return cached
  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok) {
      const cache = await caches.open(cacheName)
      cache.put(request, networkResponse.clone())
    }
    return networkResponse
  } catch {
    return new Response('Hors-ligne — ressource non disponible', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}
