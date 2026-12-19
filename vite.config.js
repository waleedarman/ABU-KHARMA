import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import { fileURLToPath } from 'url'
import { groqChatPlugin } from './scripts/groqChatPlugin.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    groqChatPlugin(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'offline.html',
        'pwa/icon-192.png',
        'pwa/icon-512.png',
        'pwa/icon-maskable-512.png',
        'pwa/apple-touch-icon.png',
      ],
      manifest: {
        name: 'ABU KHARMA',
        short_name: 'Abu Kharma',
        description: 'Abu Kharma — Palestinian black seed oil from Nablus since 1918.',
        theme_color: '#791326',
        background_color: '#faf3e8',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        lang: 'de',
        dir: 'ltr',
        categories: ['shopping', 'food'],
        icons: [
          {
            src: '/pwa/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/offline\.html$/],
        // Shell + fonts/icons only — product photos are runtime-cached when visited
        globPatterns: [
          '**/*.{js,css,html,ico,svg,woff2,webmanifest}',
          'pwa/*.png',
          'offline.html',
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.hostname.includes('supabase.co') ||
              url.hostname.includes('supabase.in') ||
              url.pathname.includes('/auth/v1') ||
              url.pathname.includes('/rest/v1') ||
              url.pathname.includes('/functions/v1'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ak-google-fonts-styles',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ak-google-fonts-files',
              expiration: { maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ request, url }) =>
              url.origin === self.location.origin &&
              (request.destination === 'image' ||
                /\.(?:png|jpg|jpeg|webp|svg|gif)$/i.test(url.pathname)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ak-public-images',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ request, url }) =>
              url.origin === self.location.origin && request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ak-pages',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@ak-account': path.resolve(__dirname, 'src/assets/shared/account'),
      '@ak-login': path.resolve(__dirname, 'src/assets/auth'),
      '@ak-game': path.resolve(__dirname, 'src/assets/game'),
      '@ak-shop': path.resolve(__dirname, 'src/assets/products/catalog'),
      '@ak-shop-products': path.resolve(__dirname, 'src/assets/products/shop'),
      '@ak-home': path.resolve(__dirname, 'src/assets/home'),
      '@ak-welcome': path.resolve(__dirname, 'src/assets/referrals'),
      '@ak-ai': path.resolve(__dirname, 'src/assets/shared/ai-chat'),
      '@ak-loyalty': path.resolve(__dirname, 'src/assets/loyalty'),
      '@ak-site': path.resolve(__dirname, 'src/assets'),
    },
  },
  server: {
    open: '/treueprogramm',
  },
})
