import type { Metadata, Viewport } from 'next'
import './globals.css'

import Script from 'next/script'
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt'
import { PostHogProvider } from '@/providers/PostHogProvider'

import { getTenantBranding } from '@/lib/config/tenant'

export const viewport: Viewport = {
  themeColor: '#0051A1',
  width: 'device-width',
  initialScale: 1,
  // Pinch-zoom stays enabled (WCAG 1.4.4). On iOS only, a beforeInteractive
  // script adds maximum-scale=1 to stop Safari auto-zooming into small fields
  // on focus (iOS ignores it for pinch-zoom; Android never auto-zooms).
  // 'cover' lets env(safe-area-inset-*) work on notched phones in standalone mode.
  viewportFit: 'cover',
}

const branding = getTenantBranding()

export const metadata: Metadata = {
  title: branding.appTitle || 'Field Intelligence System',
  description: `${branding.name} Field Intelligence System`,
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: branding.name || 'Field Intelligence',
  },
  icons: {
    icon: [
      { url: '/favicon.ico?v=3', sizes: 'any' },
      { url: '/icon.png?v=3', sizes: '192x192' },
      { url: '/icon-512.png?v=3', sizes: '512x512' },
    ],
    apple: [
      { url: '/icon.png?v=3', sizes: '192x192' },
    ],
  },
  openGraph: {
    title: branding.appTitle || 'Field Intelligence System',
    description: `${branding.name} Field Intelligence System`,
    type: 'website',
    images: [
      {
        url: '/icon-512.png?v=2',
        width: 512,
        height: 512,
        alt: `${branding.name} Logo`,
      }
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: branding.appTitle || 'Field Intelligence System',
    description: `${branding.name} Field Intelligence System`,
    images: ['/icon-512.png?v=2'],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <PostHogProvider>
          {children}
          <PwaInstallPrompt />
        </PostHogProvider>
        <Script
          id="ios-no-focus-zoom"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                var ua = navigator.userAgent || '';
                var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
                if (!iOS) return;
                var m = document.querySelector('meta[name="viewport"]');
                if (m && m.content.indexOf('maximum-scale') === -1) m.content += ', maximum-scale=1';
              })();
            `,
          }}
        />
        <Script
          id="pwa-service-worker"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            // Development: never run the service worker. Dev chunk URLs are not
            // content-hashed, so its cache-first rule served OLD JavaScript after a
            // pull (old screens, server/client mismatch). Remove any left over.
            __html: process.env.NODE_ENV === 'production' ? `
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/service-worker.js?v=${process.env.NEXT_PUBLIC_APP_BUILD_ID || 'dev'}', { scope: '/' }).catch(function(err) {
                  console.error('PWA Service Worker registration failed:', err);
                });
              }
            ` : `
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(regs) {
                  var had = regs.length > 0;
                  regs.forEach(function(r) { r.unregister(); });
                  var done = window.caches ? caches.keys().then(function(names) {
                    return Promise.all(names.filter(function(n) { return n.indexOf('meu-amor-') === 0; }).map(function(n) { return caches.delete(n); }));
                  }) : Promise.resolve();
                  done.then(function() { if (had && !sessionStorage.getItem('sw-cleared')) { sessionStorage.setItem('sw-cleared', '1'); location.reload(); } });
                });
              }
            `,
          }}
        />
      </body>
    </html>
  )
}
