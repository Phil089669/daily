import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scrollIntoViewBelowTopbar, scrollProbeIntoView } from '../../app/src/viewportScroll.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');
const url = (file) => pathToFileURL(path.join(root, file)).href;

function scrollEnv({ nodeTop = 420, scrollY = 100, barBottom = 64, hasBar = true, hasNode = true, hasRaf = true } = {}) {
  const calls = [];
  const frames = [];
  const doc = {
    querySelector(selector) {
      if (selector === '.topbar') {
        return hasBar ? { getBoundingClientRect: () => ({ bottom: barBottom }) } : null;
      }
      return hasNode ? { getBoundingClientRect: () => ({ top: nodeTop }) } : null;
    },
  };
  const win = {
    scrollY,
    scrollTo: (options) => calls.push(options),
  };
  if (hasRaf) {
    win.requestAnimationFrame = (callback) => {
      frames.push(callback);
      return frames.length;
    };
  }
  return {
    doc,
    win,
    calls,
    flush: () => frames.splice(0).forEach((callback) => callback()),
  };
}

test('Tagesdurchgang: Scrollziel liegt knapp unter der festen Titelleiste', () => {
  const env = scrollEnv({ nodeTop: 420, scrollY: 100, barBottom: 64 });
  scrollIntoViewBelowTopbar('.learn-tabs', { win: env.win, doc: env.doc });
  assert.deepEqual(env.calls, []);
  env.flush();
  assert.equal(env.calls.length, 1);
  assert.deepEqual(env.calls[0], { top: 446, behavior: 'auto' });

  const tight = scrollEnv({ nodeTop: 420, scrollY: 100, barBottom: 64 });
  scrollIntoViewBelowTopbar('.learn-tabs', { gap: 8, win: tight.win, doc: tight.doc });
  tight.flush();
  assert.deepEqual(tight.calls[0], { top: 448, behavior: 'auto' });

  const above = scrollEnv({ nodeTop: 20, scrollY: 0, barBottom: 64 });
  scrollIntoViewBelowTopbar('.learn-tabs', { win: above.win, doc: above.doc });
  above.flush();
  assert.deepEqual(above.calls[0], { top: 0, behavior: 'auto' });
});

test('Tagesdurchgang: Scrollhelfer kommt ohne Titelleiste, Ziel oder rAF aus', () => {
  const noBar = scrollEnv({ nodeTop: 300, scrollY: 50, hasBar: false });
  scrollIntoViewBelowTopbar('.learn-tabs', { win: noBar.win, doc: noBar.doc });
  noBar.flush();
  assert.deepEqual(noBar.calls[0], { top: 340, behavior: 'auto' });

  const missing = scrollEnv({ hasNode: false });
  scrollIntoViewBelowTopbar('.learn-tabs', { win: missing.win, doc: missing.doc });
  missing.flush();
  assert.deepEqual(missing.calls, []);

  const immediate = scrollEnv({ hasRaf: false, nodeTop: 200, scrollY: 0, barBottom: 60 });
  scrollIntoViewBelowTopbar('.learn-tabs', { win: immediate.win, doc: immediate.doc });
  assert.deepEqual(immediate.calls[0], { top: 130, behavior: 'auto' });
});

test('Tagesdurchgang: Probeprüfung hält die Tab-Leiste bei Start, Abgabe und Ergebnis sichtbar', () => {
  const env = scrollEnv({ nodeTop: 300, scrollY: 0, barBottom: 60 });
  const seen = [];
  const doc = {
    querySelector(selector) {
      seen.push(selector);
      if (selector === '.topbar') return { getBoundingClientRect: () => ({ bottom: 60 }) };
      if (selector === '.learn-tabs') return { getBoundingClientRect: () => ({ top: 660 }) };
      if (selector === '[data-probe-result]') return { getBoundingClientRect: () => ({ top: 800 }) };
      return null;
    },
  };
  scrollProbeIntoView('[data-probe-result]', { win: env.win, doc });
  env.flush();
  assert.ok(seen.includes('.learn-tabs'));
  assert.ok(!seen.includes('[data-probe-result]'));
  assert.deepEqual(env.calls[0], { top: 592, behavior: 'auto' });

  const fallbackEnv = scrollEnv({ nodeTop: 300, scrollY: 0, barBottom: 60 });
  const fallbackDoc = {
    querySelector(selector) {
      if (selector === '.topbar') return { getBoundingClientRect: () => ({ bottom: 60 }) };
      if (selector === '.learn-tabs') return null;
      if (selector === '[data-probe-result]') return { getBoundingClientRect: () => ({ top: 300 }) };
      return null;
    },
  };
  scrollProbeIntoView('[data-probe-result]', { win: fallbackEnv.win, doc: fallbackDoc });
  fallbackEnv.flush();
  assert.deepEqual(fallbackEnv.calls[0], { top: 232, behavior: 'auto' });
});

test('Tagesdurchgang: Probeprüfung scrollt an jeder Phase über den Helfer', () => {
  const code = source('app/src/PublicMockExam.jsx');
  assert.match(code, /import \{ scrollProbeIntoView \} from '\.\/viewportScroll\.js';/);
  assert.ok(code.includes("scrollProbeIntoView('[data-probe-running]')"));
  assert.ok(code.includes("scrollProbeIntoView('[data-probe-grading]')"));
  assert.ok(code.includes("scrollProbeIntoView('[data-probe-result]')"));
  assert.equal((code.match(/scrollProbeIntoView\('\[data-probe-setup\]'\)/g) || []).length, 2);
  assert.equal(code.includes('window.scrollTo'), false);
});

test('Tagesdurchgang: öffentlicher Lern-Tab scrollt die Tab-Leiste statt an den Seitenanfang', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnView.jsx');
  assert.ok(entry, 'LearnView-Patch fehlt');
  const shared = source('src/views/LearnView.jsx');
  assert.ok(shared.includes("window.scrollTo({ top: 0, behavior: 'auto' });"));
  assert.equal(shared.includes('viewportScroll'), false);
  assert.equal(shared.includes('scrollIntoViewBelowTopbar'), false);

  const patched = entry.patch(shared);
  assert.notEqual(patched, shared);
  assert.ok(patched.includes("import { scrollIntoViewBelowTopbar } from '../../app/src/viewportScroll.js';"));
  assert.ok(patched.includes("if (publicScope) {\n      scrollIntoViewBelowTopbar('.learn-tabs', { gap: 8 });\n    } else {\n      window.scrollTo({ top: 0, behavior: 'auto' });\n    }"));
  assert.ok(patched.includes("window.scrollTo({ top: 0, behavior: 'auto' });"));
  assert.equal(entry.patch(patched), patched);
  assert.equal(entry.applied(patched), true);
});

test('Tagesdurchgang: Materialfilter bleibt einzeilig und die Auswahl nutzt die Breite', () => {
  const css = source('app/src/public.css');
  const label = /html\[data-design='dayclear'\] \.learn-filter label \{([^}]*)\}/.exec(css);
  assert.ok(label, 'Filter-Label-Regel fehlt');
  assert.match(label[1], /white-space:\s*nowrap/);
  assert.match(label[1], /flex:\s*0 0 auto/);
  assert.match(css, /html\[data-design='dayclear'\] \.learn-filter \{([^}]*max-width:\s*100%)/);
  const select = /html\[data-design='dayclear'\] \.learn-filter select \{([^}]*)\}/.exec(css);
  assert.ok(select, 'Filter-Auswahl-Regel fehlt');
  assert.match(select[1], /width:\s*auto/);
  assert.match(select[1], /min-width:\s*160px/);
});

test('Tagesdurchgang: Lernbereich hält beim Tab-Wechsel genug Höhe für den Scroll', () => {
  const css = source('app/src/public.css');
  const loading = /html\[data-design='dayclear'\] \.learn-view \[role='region'\] > \.view-loading \{([^}]*)\}/.exec(css);
  assert.ok(loading, 'Lade-Höhe im Lernbereich fehlt');
  assert.match(loading[1], /min-height:\s*100vh/);
});

test('Tagesdurchgang: Materialdialog ordnet Fach und Arbeit auf schmalen Geräten untereinander an', () => {
  const modal = source('app/src/PublicMaterialAddModal.jsx');
  assert.ok(modal.includes('<div className="form-row dc-material-meta-row">'));
  const css = source('app/src/public.css');
  assert.match(
    css,
    /@media \(max-width: 560px\) \{\s*html\[data-design='dayclear'\] \.dc-material-meta-row \{\s*grid-template-columns: minmax\(0, 1fr\);/,
  );
});
