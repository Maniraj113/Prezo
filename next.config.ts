import { readFileSync } from 'node:fs'
import type { NextConfig } from 'next'

// Build identifier used to version the service worker cache. It is computed
// at build time and inlined into the client bundle, so every deploy registers
// /service-worker.js?v=<build> and old caches are cleared — without rewriting
// the tracked public/service-worker.js file during the build.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string }
const APP_BUILD_ID = `${pkg.version || '0.0.0'}-${Date.now().toString(36)}`

const nextConfig: NextConfig = {
  output: 'standalone',
  typescript: {
    ignoreBuildErrors: false,
  },
  devIndicators: false,
  env: {
    NEXT_PUBLIC_APP_BUILD_ID: APP_BUILD_ID,
  },
  async headers() {
    return [
      {
        // The service worker must always be revalidated so updates roll out immediately
        source: '/service-worker.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/offline.html',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ]
  },
}

export default nextConfig
