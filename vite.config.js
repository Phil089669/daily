import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from https://<user>.github.io/daily/.
// "npm run build" keeps the root path for the local server (start.cmd).
// "npm run build:web" (mode "web") builds for the hosted path /daily/ and
// switches the app into the static online mode without the local server.
const WEB_BASE = '/daily/';

// app/src/publicSetup.js is also imported by the private store sanitizer.
// Public-only exam-day persistence lives there, so the private build strips
// those three additions again. This keeps the private /daily/ bytes identical
// to the live build.
const PUBLIC_SETUP_IMPORT = `import { normalizeExamDayState } from './examDay.js';\n`;
const PUBLIC_SETUP_FIELD = `\n    examDay: normalizeExamDayState(source.examDay),`;
const PUBLIC_SETUP_CHANGES = `      ...normalizePublicProfileFields({\n        ...(setup || {}),\n        examDay: setup?.examDay ?? previous?.meta?.examDay,\n      }),`;
const PRIVATE_SETUP_CHANGES = `      ...normalizePublicProfileFields(setup || {}),`;

function privatePublicSetup() {
  return {
    name: 'private-public-setup',
    enforce: 'pre',
    transform(code, id) {
      const file = String(id || '').split('?')[0];
      if (!/[\\/]app[\\/]src[\\/]publicSetup\.js$/.test(file)) return null;
      let next = code;
      if (next.includes(PUBLIC_SETUP_IMPORT)) next = next.replace(PUBLIC_SETUP_IMPORT, '');
      if (next.includes(PUBLIC_SETUP_FIELD)) next = next.replace(PUBLIC_SETUP_FIELD, '');
      if (next.includes(PUBLIC_SETUP_CHANGES)) next = next.replace(PUBLIC_SETUP_CHANGES, PRIVATE_SETUP_CHANGES);
      if (next === code) {
        if (code.includes(PRIVATE_SETUP_CHANGES) && !code.includes('normalizeExamDayState')) return null;
        throw new Error('Private publicSetup transform did not match. Update vite.config.js.');
      }
      return { code: next, map: null };
    },
  };
}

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
      privatePublicSetup(),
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
            'start/**',
          ],
          navigateFallback: 'index.html',
          // The public app lives under /app/ and has its own service worker; the
          // public landing at /start/ is plain static HTML without the private SW.
          navigateFallbackDenylist: [/^\/api\//, /\/app(\/|$)/, /\/start(\/|$)/],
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
