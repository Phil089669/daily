import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from https://<user>.github.io/daily/
const base = '/daily/'

export default defineConfig({
  base,
  define: {
    __APP_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits until the app is closed, so a running session is never reloaded.
      registerType: 'prompt',
      injectRegister: false,
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: 'Daily',
        short_name: 'Daily',
        description: 'Gewohnheiten, Sport, Denktraining und Fokus.',
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
      },
      workbox: {
        // Exercise photos are precached too, so the sport pages work offline.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webp}'],
        runtimeCaching: [
          {
            // Quant Lab: Python (Pyodide, ~10 MB) is versioned in its URL, so a cached copy never goes stale.
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/pyodide\//,
            handler: 'CacheFirst',
            options: { cacheName: 'pyodide', expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            // Lessons and exercises: shown from the cache at once, refreshed in the background.
            urlPattern: ({ url }) => url.pathname.startsWith(`${base}quant/`) && url.pathname.endsWith('.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'quant-content', expiration: { maxEntries: 400 } },
          },
        ],
      },
    }),
  ],
})
