import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** node_modules/<패키지>/ 경로 매칭 (Windows 경로 구분자 포함) */
const nodeModule = (...names) =>
  new RegExp(`[\\\\/]node_modules[\\\\/](?:${names.join('|')})[\\\\/]`)

/** firebase/<모듈>/ 또는 @firebase/<모듈>/ — firebase/* 진입점은 @firebase/* 스코프 패키지를 재수출한다 */
const firebasePkg = (...names) =>
  new RegExp(`[\\\\/]node_modules[\\\\/](?:@firebase|firebase)[\\\\/](?:${names.join('|')})[\\\\/]`)

/** PWA 설치 시 프리캐시하지 않는 대형·저빈도 지연 청크 이름(빌드 산출물 assets/<이름>-<해시>.js) */
const RARE_LAZY_CHUNKS = ['xlsx', 'firebase-ai', 'AiModelComparison', 'AiPatternDialog', 'ValidationPanel']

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
        // globPatterns의 **/*.png가 잡아가므로 명시적으로 배제해야 프리캐시에서 빠진다.
        // 드물게 쓰는 대형 지연 청크도 설치 시 프리캐시에서 뺀다(약 550KB) — 엑셀 가져오기·내보내기(xlsx),
        // AI 패턴 생성·모델 비교(firebase-ai와 그것만 쓰는 화면). 처음 쓸 때 받아 아래 runtimeCaching에 둔다.
        // 새 배포로 옛 해시 파일이 사라진 경우는 lazyWithRetry가 새로고침으로 복구한다.
        globIgnores: ['og-image.png', ...RARE_LAZY_CHUNKS.map((name) => `assets/${name}-*.js`)],
        runtimeCaching: [
          {
            // 해시가 붙은 불변 파일이므로 CacheFirst
            urlPattern: new RegExp(`/assets/(?:${RARE_LAZY_CHUNKS.join('|')})-[\\w-]+\\.js$`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'rare-lazy-chunks',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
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
        // 청크 분할 — rolldown의 codeSplitting 그룹(우선순위 높은 그룹이 모듈을 먼저 가져간다).
        //
        // manualChunks(함수)를 쓰지 않는 이유: vite 8(rolldown)은 manualChunks를 그룹 하나로 바꿔
        // 처리하는데, 먼저 방문한 청크가 자기 의존성까지 통째로 가져간다. 그 결과 모든 firebase 모듈이
        // 공유하는 코어(@firebase/util·component·logger, idb)가 firebase-ai 청크에 들어갔고, 첫 화면의
        // firebase-auth가 firebase-ai를 import해 index.html이 AI 청크(약 60KB)까지 modulepreload했다.
        // 코어는 첫 화면에 필요한 firebase-auth 그룹이 가장 높은 우선순위로 먼저 잡게 한다.
        codeSplitting: {
          groups: [
            { name: 'firebase-auth', priority: 100, test: firebasePkg('auth', 'app', 'app-check', 'util', 'component', 'logger') },
            { name: 'firebase-auth', priority: 100, test: nodeModule('idb') },
            { name: 'firebase-db', priority: 90, test: firebasePkg('firestore', 'webchannel-wrapper') },
            // Storage는 기관 신청·의견 보내기 첨부에서만 쓰므로 firebase-db와 분리한다(src/lib/firebaseStorage.ts).
            { name: 'firebase-storage', priority: 85, test: firebasePkg('storage') },
            { name: 'firebase-messaging', priority: 80, test: firebasePkg('messaging', 'installations') },
            { name: 'firebase-ai', priority: 70, test: firebasePkg('ai') },
            { name: 'react-vendor', priority: 60, test: nodeModule('react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler') },
            { name: 'xlsx', priority: 50, test: nodeModule('xlsx') },
            { name: 'sentry', priority: 50, test: /[\\/]node_modules[\\/]@sentry(?:-internal)?[\\/]/ },
          ],
        },
      },
    },
  },
})
