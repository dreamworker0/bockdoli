import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      // og-image.png은 제외 — SNS 크롤러가 서버에서 가져가는 자산이라 앱이 렌더하지 않는다
      includeAssets: [
        'favicon.svg',
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
      ],
      manifest: false, // public/manifest.json 직접 사용
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/__\/auth\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webp}'],
        // globPatterns의 **/*.png가 잡아가므로 명시적으로 배제해야 프리캐시에서 빠진다
        globIgnores: ['og-image.png'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
  },
  build: {
    reportCompressedSize: true,
    chunkSizeWarningLimit: 500,
    // vite 8은 CSS 미니파이어 기본값을 lightningcss로 변경했으나, esbuild(vite 7까지의 기본)를
    // 유지해 기존 CSS 처리 동작을 그대로 보존한다. lightningcss는 더 엄격해 별도 검증이 필요.
    cssMinify: 'esbuild',
    rollupOptions: {
      output: {
        // vite 8(rolldown)은 manualChunks 객체 형태를 더 이상 지원하지 않아 함수 형태로 매핑.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined
          // firebase는 firebase/* 진입점이 @firebase/* 스코프 패키지로 재수출되므로 두 경로를 모두 매칭.
          const fb = (...names) => names.some((n) =>
            id.includes(`node_modules/firebase/${n}/`) || id.includes(`node_modules/@firebase/${n}/`))
          // 최상위 패키지
          const pkg = (...names) => names.some((n) => id.includes(`node_modules/${n}/`))
          if (fb('firestore', 'storage')) return 'firebase-db'
          if (fb('messaging')) return 'firebase-messaging'
          if (fb('ai')) return 'firebase-ai'
          if (fb('auth', 'app', 'app-check')) return 'firebase-auth'
          if (pkg('react', 'react-dom', 'react-router-dom', 'react-router')) return 'react-vendor'
          if (pkg('xlsx')) return 'xlsx'
          if (id.includes('node_modules/@sentry/')) return 'sentry'
          return undefined
        },
      },
    },
  },
})
