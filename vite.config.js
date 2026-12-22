import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from https://<user>.github.io/daily/.
// "npm run build" keeps the root path for the local server (start.cmd).
// "npm run build:web" (mode "web") builds for the hosted path /daily/ and
// switches the app into the static online mode without the local server.
const WEB_BASE = '/daily/';

export default defineConfig(({ mode }) => {
  const hosted = mode === 'web';
  const base = hosted ? WEB_BASE : '/';
  return {
    base,
    define: {
      __TAGESKLAR_STATIC__: JSON.stringify(hosted),
    },
    // Preact's React-compatible layer keeps the phone start small and fast.
    resolve: {
      alias: [
        { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
        { find: /^react-dom\/test-utils$/, replacement: 'preact/test-utils' },
        { find: /^react-dom$/, replacement: 'preact/compat' },
        { find: /^react$/, replacement: 'preact/compat' },
        { find: /^react\/jsx-runtime$/, replacement: 'preact/jsx-runtime' },
        { find: /^react\/jsx-dev-runtime$/, replacement: 'preact/jsx-dev-runtime' },
      ],
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        manifest: {
          name: 'Tagesklar – Dein Alltag. Ein Ort.',
          short_name: 'Tagesklar',
          description:
            'Dein persönlicher Alltagshub für Stundenplan, Aufgaben, Lernen und Trading.',
          lang: 'de',
          id: base,
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'any',
          background_color: '#1c1c1d',
          theme_color: '#1c1c1d',
          categories: ['productivity', 'education'],
          icons: [
            {
              src: `${base}icons/tagesklar-icon-192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/tagesklar-icon-512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/tagesklar-icon-1024.png`,
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/tagesklar-icon-maskable-512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2}'],
          // Big icons and theme backgrounds stay online-only; the app shell, fonts and
          // small install icons are precached so background loading stays light.
          globIgnores: [
            'icons/tagesklar-icon-1024.png',
            'icons/tagesklar-icon-512.png',
            'icons/tagesklar-icon-maskable-512.png',
            'icons/tagesklar-icon-hell-1024.png',
            'icons/tagesklar-icon-hell-512.png',
            'icons/tagesklar-icon-hell-192.png',
            'assets/liquid-painting-*.webp',
          ],
          navigateFallback: 'index.html',
          // The public app lives under /app/ and has its own service worker.
          navigateFallbackDenylist: [/^\/api\//, /\/app(\/|$)/],
          cleanupOutdatedCaches: true,
          importScripts: ['sw-notifications.js'],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      // In development run "npm run api" (local API server on 4174) next to Vite.
      proxy: { '/api': 'http://127.0.0.1:4174' },
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:4174' },
    },
  };
});
