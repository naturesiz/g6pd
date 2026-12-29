import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Kaydı src/lib/update.ts yapar.
      injectRegister: false,
      workbox: {
        // Yeni sürüm beklemeden devreye girer; açık sayfa bunu görüp "Güncelle" düğmesini gösterir.
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,gz}', '**/zxing*.wasm', 'oku/*', 'assets/*.json'],
        // Okuma motoru yaklaşık 45 MB; ilk açılışta indirilir, sonra internet gerekmez.
        globIgnores: ['asya/**'],
        // Asya dilleri yaklaşık 15 MB; yalnız seçen cihaza iner, sonra internetsiz çalışır.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/asya/'),
            handler: 'CacheFirst',
            options: { cacheName: 'asya-v1', cacheableResponse: { statuses: [200] } },
          },
        ],
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
      },
      manifest: {
        name: 'G6PD Kontrol',
        short_name: 'G6PD',
        description: 'G6PD eksikliği için gıda, ilaç ve takviye kontrolü',
        lang: 'tr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f3eefb',
        theme_color: '#f3eefb',
        icons: [
          { src: 'simge-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'simge-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'simge-maske-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
