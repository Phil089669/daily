/**
 * Builds the startup/lazy CSS split for the public Dayclear app.
 *
 * Input:  src/styles.css, src/features.css, src/glass.css, app/src/public.css
 *         plus the built JS in dist/app/assets (to classify lazy-only classes).
 * Output: app/src/sharedBase.css, app/src/publicBase.css,
 *         app/src/css/lazy.css and app/src/css/intro.css.
 *
 * Run after `npm run build:app`, before the final `npm run build:app`:
 *   node app/scripts/split-dayclear-css.mjs
 * Intro rules (.dc-intro* / .dc-wordmark*) always go to intro.css, which
 * IntroSlides imports statically; the first screen thus needs no lazy.css.
 */
import fs from 'node:fs';
import postcss from 'postcss';

const dir = 'dist/app/assets';
const files = fs.readdirSync(dir);
const indexJs = files.find((n) => /^index-.*\.js$/.test(n));
const startupText = fs.readFileSync(`${dir}/${indexJs}`, 'utf8');
const lazyText = files
  .filter((n) => n.endsWith('.js') && n !== indexJs && !/^(sw|workbox|registerSW)/.test(n))
  .map((n) => fs.readFileSync(`${dir}/${n}`, 'utf8'))
  .join('\n');

const cache = new Map();
function hasToken(text, cls) {
  let re = cache.get(cls);
  if (!re) {
    const escaped = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`);
    cache.set(cls, re);
  }
  return re.test(text);
}
const dynamicPrefixes = new Set();
for (const m of startupText.matchAll(/([A-Za-z][\w-]*-)\$\{/g)) dynamicPrefixes.add(m[1]);
for (const m of startupText.matchAll(/(['"])([A-Za-z][\w-]*-)\1\s*\+/g)) dynamicPrefixes.add(m[2]);
for (const m of lazyText.matchAll(/([A-Za-z][\w-]*-)\$\{/g)) dynamicPrefixes.add(m[1]);

function isIntroRule(rule) {
  const selectors = rule.selectors || [rule.selector];
  return selectors.every((sel) => /\bdc-(intro|wordmark)(__|--|\b)/.test(sel));
}
function selectorIsLazy(sel) {
  const classes = [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
  if (!classes.length) return false;
  if (classes.some((c) => [...dynamicPrefixes].some((p) => c.startsWith(p)))) return false;
  const lazyOnly = classes.filter((c) => !hasToken(startupText, c) && hasToken(lazyText, c));
  if (!lazyOnly.length) return false;
  const unknown = classes.filter((c) => !hasToken(lazyText, c) && !hasToken(startupText, c));
  if (unknown.length) return false;
  return true;
}
function isLazyRule(rule) {
  const selectors = rule.selectors || [rule.selector];
  return selectors.every(selectorIsLazy);
}

const CONTAINERS = new Set(['media', 'supports', 'container', 'layer']);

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

  for (const node of ast.nodes) {
    if (node.type === 'rule') {
      pushRule(node, null);
    } else if (node.type === 'atrule' && CONTAINERS.has(node.name)) {
      for (const child of node.nodes || []) {
        if (child.type === 'rule') pushRule(child, node);
      }
    } else {
      // Keyframes, font-face, imports, etc. stay in the startup CSS.
      out.base.push(node.toString() + '\n');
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
  console.log(fileLabel, 'base', serialize('base').length, 'lazy', serialize('lazy').length, 'intro', serialize('intro').length, 'kept', stats.kept, 'moved', stats.moved, 'introRules', stats.intro);
  return { base: serialize('base'), lazy: serialize('lazy'), intro: serialize('intro') };
}

const publicSplit = splitCss(fs.readFileSync('app/src/public.css', 'utf8'), 'public.css');
let sharedBase = '';
let sharedLazy = '';
let sharedIntro = '';
for (const file of ['src/styles.css', 'src/features.css', 'src/glass.css']) {
  const split = splitCss(fs.readFileSync(file, 'utf8'), file);
  sharedBase += split.base + '\n';
  sharedLazy += split.lazy + '\n';
  sharedIntro += split.intro;
}
const introCss = (sharedIntro + publicSplit.intro).trim() + '\n';

fs.writeFileSync('app/src/publicBase.css', publicSplit.base);
fs.writeFileSync('app/src/sharedBase.css', sharedBase);
fs.mkdirSync('app/src/css', { recursive: true });
fs.writeFileSync('app/src/css/lazy.css', sharedLazy + publicSplit.lazy);
fs.writeFileSync('app/src/css/intro.css', introCss);
console.log('public base', publicSplit.base.length, 'lazy', sharedLazy.length + publicSplit.lazy.length, 'intro', introCss.length);
