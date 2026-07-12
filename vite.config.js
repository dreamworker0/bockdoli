import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/icon-512.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: false, // public/manifest.json 직접 사용
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/__\/auth\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webp}'],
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
        // firebase는 firebase/* 진입점이 @firebase/* 스코프 패키지로 재수출되므로 두 경로를 모두 매칭한다.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('node_modules/@firebase/firestore/') || id.includes('node_modules/@firebase/storage/') ||
              id.includes('node_modules/firebase/firestore/') || id.includes('node_modules/firebase/storage/')) return 'firebase-db'
          if (id.includes('node_modules/@firebase/messaging/') || id.includes('node_modules/firebase/messaging/')) return 'firebase-messaging'
          if (id.includes('node_modules/@firebase/ai/') || id.includes('node_modules/firebase/ai/')) return 'firebase-ai'
          if (id.includes('node_modules/@firebase/auth/') || id.includes('node_modules/firebase/auth/') ||
              id.includes('node_modules/@firebase/app/') || id.includes('node_modules/firebase/app/') ||
              id.includes('node_modules/@firebase/app-check/')) return 'firebase-auth'
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/react-router-dom/') || id.includes('node_modules/react-router/')) return 'react-vendor'
          if (id.includes('node_modules/xlsx/')) return 'xlsx'
          if (id.includes('node_modules/@sentry/')) return 'sentry'
          return undefined
        },
      },
    },
  },
})
