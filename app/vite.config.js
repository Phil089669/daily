import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// Public Tagesklar app, served as a sub-page of the same GitHub Pages site:
// https://<user>.github.io/daily/app/
//
// It has its own entry, manifest, service worker (scope /daily/app/), build
// folder and storage prefix. The private app at /daily/ is built separately by
// the root vite.config.js and keeps its historical storage keys.
const PUBLIC_BASE = '/daily/app/';
const appRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  const hosted = mode !== 'development';
  const base = hosted ? PUBLIC_BASE : '/';
  return {
    root: appRoot,
    base,
    publicDir: fileURLToPath(new URL('../public', import.meta.url)),
    define: {
      __TAGESKLAR_STATIC__: JSON.stringify(true),
      __TAGESKLAR_VARIANT__: JSON.stringify('public'),
    },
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
          name: 'Tagesklar – Schule einfach im Griff',
          short_name: 'Tagesklar',
          description:
            'Aufgaben, Stundenplan, Lernen und Prüfungsvorbereitung für Schüler. Ohne Konto, Daten bleiben auf deinem Gerät.',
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
          globIgnores: [
            'icons/tagesklar-icon-1024.png',
            'icons/tagesklar-icon-512.png',
            'icons/tagesklar-icon-maskable-512.png',
            'icons/tagesklar-icon-hell-1024.png',
            'icons/tagesklar-icon-hell-512.png',
            'icons/tagesklar-icon-hell-192.png',
          ],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          importScripts: ['sw-notifications.js'],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      // Keep the private build in dist/ untouched; the public app gets dist/app/.
      outDir: fileURLToPath(new URL('../dist/app', import.meta.url)),
      emptyOutDir: true,
      rollupOptions: {
        input: fileURLToPath(new URL('./index.html', import.meta.url)),
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5174,
      strictPort: true,
      fs: { allow: [repoRoot] },
    },
    preview: {
      host: '127.0.0.1',
      port: 4175,
      strictPort: true,
    },
  };
});
