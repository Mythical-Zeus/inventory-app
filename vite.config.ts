import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Served from https://<user>.github.io/inventory-app/
export default defineConfig({
  base: '/inventory-app/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Parts & Inventory',
        short_name: 'Parts',
        description: 'Offline parts lookup, cycle counting and labels',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Android's Share menu lists the app for PDFs and photos (handled by share-target.js in the service worker).
        share_target: {
          action: './share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: ['application/pdf', '.pdf', 'image/*'] }] },
        },
        // Long-press the home-screen icon for these.
        shortcuts: [
          { name: 'Scan a part', short_name: 'Scan', url: './#/scan', icons: [{ src: 'shortcut-scan.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Add a part', short_name: 'Add part', url: './#/new', icons: [{ src: 'shortcut-add.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Due for count', short_name: 'Due', url: './#/due', icons: [{ src: 'shortcut-due.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Put away parts', short_name: 'Put away', url: './#/putaway', icons: [{ src: 'shortcut-putaway.png', sizes: '96x96', type: 'image/png' }] },
        ],
      },
      workbox: {
        importScripts: ['share-target.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // jsPDF's optional HTML-rendering helpers; never used, so don't store them offline.
        globIgnores: ['**/html2canvas-*', '**/purify.es-*', '**/index.es-*', 'ocr/**', 'embed/**', '**/assets/pdf-*', '**/pdf.worker.min-*.mjs'],
        // OCR engine (~4 MB) is cached on first use, not on install; the app warms it up once.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr', expiration: { maxEntries: 10 } },
          },
          {
            // Photo matching engine + model (~19 MB), cached the first time Find by photo is used.
            urlPattern: ({ url }) => url.pathname.includes('/embed/'),
            handler: 'CacheFirst',
            options: { cacheName: 'embed', expiration: { maxEntries: 6 } },
          },
          {
            // PDF reader (~1.8 MB) for "From a manual…", cached the first time it is used.
            urlPattern: ({ url }) => /\/assets\/pdf(\.worker\.min)?-/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pdf', expiration: { maxEntries: 6 } },
          },
        ],
      },
    }),
  ],
})
