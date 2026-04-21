import type { NextConfig } from 'next'
// @ts-expect-error — next-pwa has no bundled types
import withPWA from 'next-pwa'

const pwaConfig = withPWA({
  dest: 'public',
  register: true,
  skipWaiting: true,
  // SW generation is disabled here to avoid 404s in dev.
  // The manual public/sw.js is used instead for full control.
  disable: true, 
  runtimeCaching: [
    // ── Navigation (Pages) — NetworkFirst for offline shell ────────────
    {
      urlPattern: ({ SameOrigin, url }: { SameOrigin: boolean; url: URL }) => {
        if (!SameOrigin) return false
        const { pathname } = url
        return pathname === '/' ||
               pathname.startsWith('/map') ||
               pathname.startsWith('/intervention') ||
               pathname.startsWith('/ift') ||
               pathname.startsWith('/export')
      },
      handler: 'NetworkFirst',
      options: {
        cacheName: 'pages',
        expiration: {
          maxEntries: 32,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
    // ── Backend API calls — NetworkFirst, cached for offline fallback ──────
    {
      urlPattern: /\/api\/backend\/.*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'backend-api',
        networkTimeoutSeconds: 10,
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24, // 24 hours
        },
        cacheableResponse: { statuses: [0, 200] },
      },
    },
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
  ],
})


const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:8000'

const nextConfig: NextConfig = {
  // StrictMode intentionally double-mounts effects in dev. Camera/MediaStream APIs
  // cannot survive this: both mounts call getUserMedia concurrently, both try to
  // call play() on the same <video> element → AbortError. Disable for media compat.
  reactStrictMode: false,
  // Required for @undecaf/zbar-wasm:
  //   dist/main.js is the Node.js ESM build — it has a static `import("module")`
  //   / `require("fs")` inside an `if (isNode)` guard.  Those branches are dead
  //   code in the browser (process.versions.node is undefined), but webpack/
  //   TurboPack still try to resolve the specifiers statically at bundle time.
  //   `resolve.fallback: { module: false }` tells webpack to replace the import
  //   with an empty stub so the bundle succeeds; at runtime the Node.js branch
  //   is never entered so the stub is never actually used.
  //   asyncWebAssembly is needed for the WASM binary referenced by zbar-wasm.
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.experiments = { ...config.experiments, asyncWebAssembly: true }
      config.resolve.fallback = {
        ...config.resolve.fallback,
        // Node.js built-ins used by zbar-wasm's Node.js code path — dead code in browser
        module: false,
        fs: false,
        path: false,
        url: false,
      }
    }
    return config
  },
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  allowedDevOrigins: ['192.168.88.99', '192.168.0.103', 'localhost:3000', '*.ngrok-free.dev', '*.ngrok.io', '*.ngrok-free.app'],
  // ↑ wildcard covers any ngrok tunnel (free tier changes subdomain each session)
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: `${BACKEND_URL}/:path*`,
      },
    ]
  },
}

export default pwaConfig(nextConfig)