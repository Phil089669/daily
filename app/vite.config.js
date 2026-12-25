import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchPublicGrades, patchPublicLearnLibrary } from './examHistoryPatch.js';
import { PUBLIC_VIEW_PATCHES } from './publicViewPatch.js';

// Public Dayclear app, served as a sub-page of the same GitHub Pages site:
// https://<user>.github.io/daily/app/
//
// It has its own entry, manifest, service worker (scope /daily/app/), build
// folder and storage prefix. The private app at /daily/ is built separately by
// the root vite.config.js and keeps its historical name, storage keys and
// assets untouched.
const PUBLIC_BASE = '/daily/app/';
const appRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/**
 * Local OCR assets (worker, WASM core, German traineddata) come from the
 * installed npm packages and are copied next to the app on build. They are
 * served from the app's own origin only, loaded on demand when the user
 * starts a local text recognition, and never precached by the service worker.
 */
const LOCAL_OCR_FILES = {
  'worker.min.js': path.join(repoRoot, 'node_modules/tesseract.js/dist/worker.min.js'),
  'tesseract-core-simd-lstm.wasm.js': path.join(
    repoRoot,
    'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  ),
  'deu.traineddata.gz': path.join(
    repoRoot,
    'node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz',
  ),
};

function dayclearLocalOcrAssets() {
  const check = () => {
    for (const [name, source] of Object.entries(LOCAL_OCR_FILES)) {
      if (!existsSync(source)) {
        throw new Error(`Dayclear local OCR: missing asset ${name} (${source}). Run npm ci.`);
      }
    }
  };
  return {
    name: 'dayclear-local-ocr-assets',
    buildStart() {
      check();
    },
    writeBundle(options) {
      const outDir = options.dir || path.resolve(appRoot, '../dist/app');
      const target = path.join(outDir, 'ocr');
      mkdirSync(target, { recursive: true });
      for (const [name, source] of Object.entries(LOCAL_OCR_FILES)) {
        copyFileSync(source, path.join(target, name));
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = String(request.url || '').split('?')[0];
        if (!url.startsWith('/ocr/')) {
          next();
          return;
        }
        const file = LOCAL_OCR_FILES[url.slice('/ocr/'.length)];
        if (!file || !existsSync(file)) {
          response.statusCode = 404;
          response.end('not found');
          return;
        }
        response.setHeader(
          'Content-Type',
          url.endsWith('.gz') ? 'application/gzip' : 'text/javascript; charset=utf-8',
        );
        response.end(readFileSync(file));
      });
    },
  };
}

/**
 * Rebrands shared Tagesklar text for the public bundle only ("Dayclear").
 * Only js/jsx modules inside src/ or app/src/ are touched; storage keys use
 * lowercase identifiers and remain unaffected. Private builds never use this
 * config, so /daily/ stays byte-for-byte the same.
 */
function dayclearBrand() {
  const files = /[\\/](src|app[\\/]src)[\\/].*\.[cm]?[jt]sx?$/;
  return {
    name: 'dayclear-brand',
    enforce: 'pre',
    transform(code, id) {
      if (!files.test(id) || id.includes('node_modules') || !code.includes('Tagesklar')) {
        return null;
      }
      return { code: code.replaceAll('Tagesklar', 'Dayclear'), map: null };
    },
  };
}

/**
 * Public-only exam history labels for real exam results. The shared
 * LearnLibrary and grades helpers stay untouched for the private build.
 */
const EXAM_HISTORY_PATCHES = [
  {
    file: 'src/components/learn/LearnLibrary.jsx',
    name: 'LearnLibrary.jsx',
    patch: patchPublicLearnLibrary,
    applied: (code) => String(code).includes("startsWith('exam-result')"),
    marker: 'exam-result',
  },
  {
    file: 'src/lib/grades.js',
    name: 'grades.js',
    patch: patchPublicGrades,
    applied: (code) => String(code).includes("startsWith('exam-result')"),
    marker: 'exam-result',
  },
];

/**
 * Single source-patch pipeline for the public build: same lookup, same guard,
 * same loud failure for all public-only edits (views, exam history, topics).
 */
function dayclearSourcePatches() {
  const normalize = (value) => {
    const resolved = path.resolve(String(value || '').split('?')[0]);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  const patches = [...PUBLIC_VIEW_PATCHES, ...EXAM_HISTORY_PATCHES];
  const targets = new Map();
  for (const entry of patches) {
    const key = normalize(path.resolve(repoRoot, entry.file));
    const existing = targets.get(key);
    if (!existing) {
      targets.set(key, entry);
      continue;
    }
    // Several public-only transforms may target the same shared file. Compose
    // them instead of letting a later Map entry silently replace an earlier one.
    targets.set(key, {
      ...existing,
      name: `${existing.name} + ${entry.name}`,
      patch: (code) => entry.patch(existing.patch(code)),
      applied: (code) => existing.applied(code) && entry.applied(code),
      marker: existing.marker || entry.marker,
    });
  }
  return {
    name: 'dayclear-source-patches',
    enforce: 'pre',
    transform(code, id) {
      const target = targets.get(normalize(id));
      if (!target) return null;
      const next = target.patch(code);
      if (next === code) {
        if (target.applied(code)) return null;
        if (target.marker && !String(code).includes(target.marker)) return null;
        throw new Error(
          `Dayclear source patch did not match ${target.name}. Update app/publicViewPatch.js or app/examHistoryPatch.js.`,
        );
      }
      return { code: next, map: null };
    },
  };
}

/**
 * Keeps the frame-src/child-src CSP meta directly after </head> in the built
 * HTML. Vite's HTML processing moves or drops meta tags outside <head>;
 * local antivirus HTML filters skip metas there instead of inserting foreign
 * hosts before 'none' (which triggers a Firefox console warning).
 */
function dayclearFrameCsp() {
  const frameMeta =
    "<meta\n    http-equiv=\"Content-Security-Policy\"\n    content=\"frame-src 'none'; child-src 'none'; worker-src 'self'\"\n  />";
  const frameMetaRe =
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="frame-src 'none'; child-src 'none'; worker-src 'self'"\s*\/?>/gi;
  const normalize = (html) => {
    const without = html.replace(frameMetaRe, '');
    const headEnd = without.toLowerCase().lastIndexOf('</head>');
    if (headEnd === -1) {
      throw new Error('Dayclear frame CSP: closing head tag missing.');
    }
    const insert = `\n  ${frameMeta.replace(/\n/g, '\n  ')}`;
    return (
      without.slice(0, headEnd + '</head>'.length) +
      insert +
      without.slice(headEnd + '</head>'.length)
    );
  };
  return {
    name: 'dayclear-frame-csp',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return normalize(html);
      },
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === 'asset' && item.fileName === 'index.html') {
          item.source = normalize(String(item.source));
        }
      }
    },
    writeBundle(options) {
      const outDir = options.dir || path.resolve(appRoot, '../dist/app');
      const file = path.join(outDir, 'index.html');
      if (!existsSync(file)) return;
      const html = readFileSync(file, 'utf8');
      const next = normalize(html);
      if (next !== html) writeFileSync(file, next, 'utf8');
    },
  };
}

/**
 * Fails the public build if the shipped HTML loses its strict CSP or gains
 * inline scripts, inline styles or inline event handlers.
 */
function dayclearSecurityCheck() {
  let outDir = '';
  let buildFailed = false;
  return {
    name: 'dayclear-security-check',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    buildEnd(error) {
      if (error) buildFailed = true;
    },
    closeBundle() {
      if (buildFailed) return;
      const html = readFileSync(path.join(outDir, 'index.html'), 'utf8');
      const cspMetaRe = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/gi;
      const cspMetas = [...html.matchAll(cspMetaRe)].map((match) => ({
        content: match[1],
        index: match.index || 0,
      }));
      if (cspMetas.length !== 2) {
        throw new Error('Dayclear security check: expected the split CSP meta tags (early + frame/child).');
      }
      const headEnd = html.toLowerCase().lastIndexOf('</head>');
      const [earlyMeta, frameMeta] = cspMetas;
      if (!(headEnd > 0) || earlyMeta.index > headEnd) {
        throw new Error('Dayclear security check: early CSP meta must be inside <head>.');
      }
      // frame-src/child-src sit after </head> (the HTML parser moves the meta
      // into <head>); local antivirus HTML filters skip metas there instead of
      // inserting foreign hosts before 'none'.
      if (frameMeta.index < headEnd) {
        throw new Error('Dayclear security check: frame/child CSP meta must stand after </head>.');
      }
      const expectedCsp = {
        'default-src': ["'self'"],
        // Local OCR runs a WebAssembly module from the app's own files.
        'script-src': ["'self'", "'wasm-unsafe-eval'"],
        'style-src': ["'self'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https:', 'https://generativelanguage.googleapis.com'],
        'worker-src': ["'self'"],
        'manifest-src': ["'self'"],
        'media-src': ["'self'", 'blob:'],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-src': ["'none'"],
        'child-src': ["'none'"],
      };
      const frameNames = ['frame-src', 'child-src'];
      const expectedEarly = Object.fromEntries(
        Object.entries(expectedCsp).filter(([name]) => !frameNames.includes(name)),
      );
      // The late policy needs its own worker-src 'self': without it, workers
      // would fall back to child-src 'none' and the service worker is blocked.
      const expectedFrame = {
        ...Object.fromEntries(
          Object.entries(expectedCsp).filter(([name]) => frameNames.includes(name)),
        ),
        'worker-src': ["'self'"],
      };
      const parsePolicy = (policy, label) => {
        const parsed = {};
        for (const part of policy.split(';')) {
          const tokens = part.trim().split(/\s+/).filter(Boolean);
          if (!tokens.length) continue;
          const name = tokens[0].toLowerCase();
          if (Object.hasOwn(parsed, name)) {
            throw new Error(`Dayclear security check: duplicate CSP directive "${name}" in ${label}.`);
          }
          parsed[name] = tokens.slice(1);
        }
        return parsed;
      };
      const comparePolicy = (actualPolicy, expectedPolicy, label) => {
        // Must match the locked allowlist exactly: no extra hosts, no
        // 'unsafe-inline', no 'unsafe-eval', no data: scripts/styles.
        for (const [name, expected] of Object.entries(expectedPolicy)) {
          const actual = actualPolicy[name];
          if (!actual) {
            throw new Error(`Dayclear security check: CSP directive "${name}" is missing in ${label}.`);
          }
          if (
            actual.length !== expected.length ||
            [...actual].sort().join(' ') !== [...expected].sort().join(' ')
          ) {
            throw new Error(
              `Dayclear security check: CSP directive "${name}" differs from the locked policy in ${label}.`,
            );
          }
        }
        for (const name of Object.keys(actualPolicy)) {
          if (!Object.hasOwn(expectedPolicy, name)) {
            throw new Error(`Dayclear security check: unexpected CSP directive "${name}" in ${label}.`);
          }
        }
      };
      const earlyDirectives = parsePolicy(earlyMeta.content, 'early CSP');
      const frameDirectives = parsePolicy(frameMeta.content, 'frame/child CSP');
      comparePolicy(earlyDirectives, expectedEarly, 'early CSP');
      comparePolicy(frameDirectives, expectedFrame, 'frame/child CSP');
      const directives = { ...earlyDirectives, ...frameDirectives };
      if (/<style[\s>]/i.test(html)) {
        throw new Error('Dayclear security check: inline <style> found.');
      }
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) {
        throw new Error('Dayclear security check: inline <script> found.');
      }
      if (/\son[a-z]+\s*=/i.test(html)) {
        throw new Error('Dayclear security check: inline event handler found.');
      }
      if (/\sstyle\s*=/i.test(html)) {
        throw new Error('Dayclear security check: inline style attribute found.');
      }
      const withoutCanonical = html.replace(/<link[^>]+rel="canonical"[^>]*>/gi, '');
      if (/(?:src|href)\s*=\s*["'](?:https?:)?\/\//i.test(withoutCanonical)) {
        throw new Error('Dayclear security check: foreign script, style or asset URL found.');
      }
      // Styles must load only the app's own files: no data fonts, no remote
      // imports and no foreign URLs.
      const assetsDir = path.join(outDir, 'assets');
      const cssFiles = readdirSync(assetsDir).filter((name) => name.endsWith('.css'));
      for (const name of cssFiles) {
        const css = readFileSync(path.join(assetsDir, name), 'utf8');
        if (/data:font/i.test(css)) {
          throw new Error(`Dayclear security check: inline font found in ${name}.`);
        }
        if (/@import/i.test(css)) {
          throw new Error(`Dayclear security check: CSS @import found in ${name}.`);
        }
        if (/url\(\s*['"]?(?:https?:)?\/\//i.test(css)) {
          throw new Error(`Dayclear security check: remote CSS URL found in ${name}.`);
        }
      }
    },
  };
}


/**
 * Runde 26: Die latin-Schrift des ersten Bildes schon im Head vorladen.
 * Sonst entdeckt der Browser die 24-KB-WOFF2-Datei erst nach CSS und JS;
 * der Text springt beim Font-Swap sichtbar später (LCP). Der Preload startet
 * die Schrift parallel zu Stylesheet und Startbundle, ohne weitere Dateien.
 */
function dayclearFontPreload(base) {
  return {
    name: 'dayclear-font-preload',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const fontFile = Object.keys(bundle).find((name) =>
        /^assets\/manrope-latin-wght-normal-.*\.woff2$/.test(name),
      );
      const html = bundle['index.html'];
      if (!fontFile || !html || html.type !== 'asset') return;
      const source = String(html.source);
      const href = `${base}${fontFile}`;
      if (source.includes(`rel="preload" href="${href}"`)) return;
      const tag = `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>`;
      const next = source.replace(
        /<link rel="stylesheet" href="[^"]*boot\.css" \/>/,
        (match) => `${match}
    ${tag}`,
      );
      if (next !== source) html.source = next;
    },
  };
}

export default defineConfig(({ mode }) => {
  const hosted = mode !== 'development';
  const base = hosted ? PUBLIC_BASE : '/';
  return {
    root: appRoot,
    base,
    publicDir: fileURLToPath(new URL('./public', import.meta.url)),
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
      dayclearBrand(),
      dayclearSourcePatches(),
      react(),
      dayclearFrameCsp(),
      dayclearSecurityCheck(),
      dayclearLocalOcrAssets(),
      dayclearFontPreload(base),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        manifest: {
          name: 'Dayclear – Schule einfach im Griff',
          short_name: 'Dayclear',
          description:
            'Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus in Dayclear. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.',
          lang: 'de',
          id: base,
          start_url: base,
          scope: base,
          display: 'standalone',
          display_override: ['standalone'],
          orientation: 'any',
          background_color: '#060708',
          theme_color: '#060708',
          categories: ['productivity', 'education'],
          icons: [
            {
              src: `${base}icons/dayclear-icon-48.png`,
              sizes: '48x48',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/dayclear-icon-192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/dayclear-icon-512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/dayclear-icon-1024.png`,
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/dayclear-icon-maskable-512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,mjs,css,html,svg,png,ico,webp,woff2}'],
          // The PDF and HEIC readers are larger lazy chunks; keep them
          // available offline too. Nothing here is loaded until a file is picked.
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          globIgnores: [
            'icons/dayclear-icon-1024.png',
            'icons/dayclear-icon-512.png',
            'icons/dayclear-icon-maskable-512.png',
            // Local OCR stays out of the precache: it loads only when a photo
            // or PDF is recognized locally, so the first start stays light.
            'ocr/**',
            // Large readers and the trainer are loaded on demand. They are
            // cached at runtime on first use instead of on every first visit.
            'assets/libheif-js-*.js',
            'assets/pdf-*.js',
            'assets/pdf.worker.min-*.mjs',
            'assets/pdf.worker.min-*.js',
            'assets/jsQR-*.js',
            'assets/LearnTrainer-*.js',
            'assets/lazy-*.css',
          ],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          importScripts: ['sw-notifications.js'],
          runtimeCaching: [
            {
              // Lazily loaded app chunks (PDF, HEIC, trainer and view CSS)
              // stay available offline after the first use; never foreign URLs.
              urlPattern: /\/daily\/app\/assets\/.*\.(?:js|mjs|css)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'dayclear-lazy-assets',
                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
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
      // Keep fonts and other assets as own files (no data: fonts in CSS).
      assetsInlineLimit: 0,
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
