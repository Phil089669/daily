/**
 * Builds the startup/lazy CSS split for the public Dayclear app.
 *
 * Input:  src/styles.css, src/features.css, src/glass.css, app/src/public.css
 *         and the app/shared JS sources (startup graph from app/src/main.jsx
 *         versus lazy-only modules). No dist build is needed, so the sync test
 *         runs in a fresh clone before any build.
 * Output: app/src/sharedBase.css, app/src/publicBase.css,
 *         app/src/css/lazy.css and app/src/css/intro.css.
 *
 * Run after `npm run build:app`, before the final `npm run build:app`:
 *   node app/scripts/split-dayclear-css.mjs
 * Intro rules (.dc-intro* / .dc-wordmark*) always go to intro.css, which
 * IntroSlides imports statically; the first screen thus needs no lazy.css.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';

const JS_RE = /\.(jsx?|mjs)$/;
const CONTAINERS = new Set(['media', 'supports', 'container', 'layer']);

function listJsFiles(root, dir) {
  const out = [];
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return out;
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (JS_RE.test(entry.name)) out.push(path.relative(root, full).replace(/\\/g, '/'));
    }
  };
  walk(abs);
  return out;
}

function resolveImport(root, spec, fromFile) {
  if (!spec.startsWith('.')) return '';
  const base = path.resolve(root, path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    path.join(base, 'index.js'),
    path.join(base, 'index.jsx'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) continue;
    if (!JS_RE.test(candidate)) return '';
    return path.relative(root, candidate).replace(/\\/g, '/');
  }
  return '';
}

function collectStartup(root) {
  const seen = new Set();
  const stack = ['app/src/main.jsx'];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    const abs = path.join(root, file);
    if (!fs.existsSync(abs)) continue;
    seen.add(file);
    const text = fs.readFileSync(abs, 'utf8');
    for (const match of text.matchAll(/^(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
      const resolved = resolveImport(root, match[1], file);
      if (resolved) stack.push(resolved);
    }
  }
  return seen;
}

function hasToken(text, cls, cache) {
  let re = cache.get(cls);
  if (!re) {
    const escaped = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`);
    cache.set(cls, re);
  }
  return re.test(text);
}

export function generateCssSplit(root = process.cwd(), { quiet = false } = {}) {
  const qualityRoot = path.resolve(root);
  const startupSet = collectStartup(qualityRoot);
  const allJs = [...new Set([...listJsFiles(qualityRoot, 'app/src'), ...listJsFiles(qualityRoot, 'src')])].sort();
  const startupText = allJs
    .filter((file) => startupSet.has(file))
    .map((file) => fs.readFileSync(path.join(qualityRoot, file), 'utf8'))
    .join('\n');
  const lazyText = allJs
    .filter((file) => !startupSet.has(file))
    .map((file) => fs.readFileSync(path.join(qualityRoot, file), 'utf8'))
    .join('\n');

  const dynamicPrefixes = new Set();
  for (const m of startupText.matchAll(/([A-Za-z][\w-]*-)\$\{/g)) dynamicPrefixes.add(m[1]);
  for (const m of startupText.matchAll(/(['"])([A-Za-z][\w-]*-)\1\s*\+/g)) dynamicPrefixes.add(m[2]);
  for (const m of lazyText.matchAll(/([A-Za-z][\w-]*-)\$\{/g)) dynamicPrefixes.add(m[1]);
  const tokenCache = new Map();

  function isIntroRule(rule) {
    const selectors = rule.selectors || [rule.selector];
    return selectors.every((sel) => /\bdc-(intro|wordmark)(__|--|\b)/.test(sel));
  }
  function selectorIsLazy(sel) {
    const classes = [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
    if (!classes.length) return false;
    if (classes.some((c) => [...dynamicPrefixes].some((p) => c.startsWith(p)))) return false;
    const lazyOnly = classes.filter(
      (c) => !hasToken(startupText, c, tokenCache) && hasToken(lazyText, c, tokenCache),
    );
    if (!lazyOnly.length) return false;
    const unknown = classes.filter(
      (c) => !hasToken(lazyText, c, tokenCache) && !hasToken(startupText, c, tokenCache),
    );
    if (unknown.length) return false;
    return true;
  }
  function isLazyRule(rule) {
    const selectors = rule.selectors || [rule.selector];
    return selectors.every(selectorIsLazy);
  }

  function splitCss(css, fileLabel) {
    const ast = postcss.parse(css);
    const out = { base: [], lazy: [], intro: [] };
    const stats = { moved: 0, kept: 0, intro: 0 };

    function pushRule(rule, container) {
      let bucket;
      if (isIntroRule(rule)) {
        bucket = 'intro';
        stats.intro += 1;
      } else if (container && container.name === 'media' && /\bprint\b/.test(container.params || '')) {
        bucket = 'base';
        stats.kept += 1;
      } else if (isLazyRule(rule)) {
        bucket = 'lazy';
        stats.moved += 1;
      } else {
        bucket = 'base';
        stats.kept += 1;
      }
      if (!container) {
        out[bucket].push(rule.toString() + '\n');
        return bucket;
      }
      let entry = out[bucket].find((e) => e.container === container);
      if (!entry) {
        entry = { container, children: [] };
        out[bucket].push(entry);
      }
      entry.children.push(rule.clone());
      return bucket;
    }

    function keepInBase(node, container) {
      stats.kept += 1;
      if (!container) {
        out.base.push(node.toString() + '\n');
        return;
      }
      let entry = out.base.find((e) => e.container === container);
      if (!entry) {
        entry = { container, children: [] };
        out.base.push(entry);
      }
      entry.children.push(node.clone());
    }

    for (const node of ast.nodes) {
      if (node.type === 'rule') {
        pushRule(node, null);
      } else if (node.type === 'atrule' && CONTAINERS.has(node.name)) {
        for (const child of node.nodes || []) {
          if (child.type === 'rule') pushRule(child, node);
          else if (child.type === 'atrule') keepInBase(child, node);
        }
      } else {
        // Keyframes, font-face, imports, etc. stay in the startup CSS.
        keepInBase(node, null);
      }
    }
    const serialize = (bucket) =>
      out[bucket]
        .map((entry) => {
          if (!entry.container) return entry;
          const clone = entry.container.clone({ nodes: [] });
          clone.append(entry.children.map((c) => c.clone()));
          return clone.toString() + '\n';
        })
        .join('');
    if (!quiet) {
      console.log(
        fileLabel,
        'base',
        serialize('base').length,
        'lazy',
        serialize('lazy').length,
        'intro',
        serialize('intro').length,
        'kept',
        stats.kept,
        'moved',
        stats.moved,
        'introRules',
        stats.intro,
      );
    }
    return { base: serialize('base'), lazy: serialize('lazy'), intro: serialize('intro') };
  }

  const publicSplit = splitCss(
    fs.readFileSync(path.join(qualityRoot, 'app/src/public.css'), 'utf8'),
    'public.css',
  );
  let sharedBase = '';
  let sharedLazy = '';
  let sharedIntro = '';
  for (const file of ['src/styles.css', 'src/features.css', 'src/glass.css']) {
    const split = splitCss(fs.readFileSync(path.join(qualityRoot, file), 'utf8'), file);
    sharedBase += split.base + '\n';
    sharedLazy += split.lazy + '\n';
    sharedIntro += split.intro;
  }
  const introCss = (sharedIntro + publicSplit.intro).trim() + '\n';
  const files = {
    'app/src/publicBase.css': publicSplit.base,
    'app/src/sharedBase.css': sharedBase,
    'app/src/css/lazy.css': sharedLazy + publicSplit.lazy,
    'app/src/css/intro.css': introCss,
  };
  if (!quiet) {
    console.log(
      'public base',
      publicSplit.base.length,
      'lazy',
      sharedLazy.length + publicSplit.lazy.length,
      'intro',
      introCss.length,
    );
  }
  return { files, startupCount: startupSet.size, lazyCount: allJs.length - startupSet.size };
}

export function writeCssSplit(root = process.cwd()) {
  const result = generateCssSplit(root);
  for (const [file, content] of Object.entries(result.files)) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return result;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  writeCssSplit();
}
