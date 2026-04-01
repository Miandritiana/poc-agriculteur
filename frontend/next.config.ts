import type { NextConfig } from 'next'
// @ts-expect-error — next-pwa has no bundled types
import withPWA from 'next-pwa'

const pwaConfig = withPWA({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [
    // ── MapLibre demo tiles ───────────────────────────────────────────
    {
      urlPattern: /^https:\/\/demotiles\.maplibre\.org\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'maplibre-tiles',
        expiration: {
          maxEntries: 2000,
          maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
        },
        cacheableResponse: { statuses: [0, 200] },
      },
    },
    // ── IGN WFS API (parcelles RPG) — network first, fallback cache ───
    {
      urlPattern: /^https:\/\/data\.geopf\.fr\/.*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'ign-wfs',
        networkTimeoutSeconds: 8,
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24, // 24 hours
        },
        cacheableResponse: { statuses: [0, 200] },
      },
    },
    // ── Next.js static assets ─────────────────────────────────────────
    {
      urlPattern: /^https?.*\.(js|css|woff2?)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-assets',
        expiration: { maxEntries: 200 },
      },
    },
    // ── API calls — network first, fallback to cache ──────────────────
    {
      urlPattern: /\/api\/.*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'api-cache',
        networkTimeoutSeconds: 5,
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24,
        },
        cacheableResponse: { statuses: [0, 200] },
      },
    },
  ],
})

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Silence the Turbopack/webpack conflict warning from next-pwa
  turbopack: {},
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  // In Next.js 15+, this might be at the top level or renamed.
  // The warning suggests 'allowedDevOrigins', let's try top level first.
  allowedDevOrigins: ['192.168.0.103', 'localhost:3000'],
}

export default pwaConfig(nextConfig)