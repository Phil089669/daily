import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { addDays, toDateKey } from '../../src/lib/dates.js';
import { buildDemoState, summarizeDemoState } from '../../app/src/demoData.js';
import {
  DEMO_AUTO_BACKUP_DB,
  DEMO_DATABASES,
  DEMO_LEARN_FILES_DB,
  DEMO_STORAGE_PREFIX,
  clearDemoDatabases,
  clearDemoStorage,
  demoIsolatedKey,
  isDemoMode,
} from '../../app/src/demoMode.js';
import { exitDemo } from '../../app/src/demoSession.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const squash = (text) => String(text || '').replace(/\s+/g, ' ');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('Runde 14: Demo-Daten liefern Aufgaben, Stundenplan, Lernkarten und ein Prüfungsdatum', () => {
  const now = new Date(2026, 11, 24, 9, 0, 0);
  const today = toDateKey(now);
  const state = buildDemoState(now);
  const summary = summarizeDemoState(state);
  const finalExam = state.learning.exams.find((exam) => exam.type === 'abschlusspruefung');

  assert.equal(today, '2026-12-24');
  assert.equal(state.meta.ownerName, 'Mia');
  assert.equal(state.meta.sampleData, true);
  assert.equal(state.meta.onboardingDone, true);
  assert.ok(summary.tasks >= 3, 'Demo hat mehrere Aufgaben');
  assert.ok(summary.lessons > 0, 'Demo hat Stundenplan-Stunden');
  assert.ok(summary.cards > 0, 'Demo hat Lernkarten');
  assert.ok(summary.subjects > 0, 'Demo hat Fächer');
  assert.ok(finalExam, 'Demo hat eine Abschlussprüfung');
  assert.equal(finalExam.date, addDays(today, 10));
  assert.equal(summary.finalExamDate, addDays(today, 10));
  assert.equal(state.learning.trainerTopics.length, 6);
  assert.equal(state.meta.role, 'schueler');
  assert.ok(state.tasks.some((task) => !task.done), 'Demo hat offene Aufgaben');
  assert.ok(state.learning.cards.some((card) => card.front && card.back), 'Demo hat Karteninhalt');
  assert.ok(
    Object.values(state.timetable).some((list) => Array.isArray(list) && list.length > 0),
    'Demo hat Stundenplan-Einträge',
  );
});

test('Runde 14: Demo-Schlüssel liegen komplett im eigenen Namespace', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patchEntry = PUBLIC_VIEW_PATCHES.find((entry) => entry.file === 'src/lib/appVariant.js');
  assert.ok(patchEntry, 'Public-Patch für appVariant.js fehlt');
  const raw = read('src/lib/appVariant.js');
  const patched = patchEntry.patch(raw);
  assert.notEqual(patched, raw);
  assert.equal(patchEntry.applied(patched), true);
  assert.equal(patchEntry.patch(patched), patched, 'Patch ist wiederholbar');

  const script = `
    const code = ${JSON.stringify(patched)};
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const load = async (suffix, search) => {
      globalThis.window = { location: { search } };
      const url = 'data:text/javascript;base64,' + Buffer.from(code + '\\n// ' + suffix).toString('base64');
      return import(url);
    };
    const demo = await load('demo', '?demo=1');
    delete globalThis.window;
    const real = await load('real', '');
    console.log(JSON.stringify({
      demoPrefix: demo.STORAGE_KEYS.prefix,
      demoKeys: Object.fromEntries(Object.entries(demo.STORAGE_KEYS).filter(([key]) => typeof demo.STORAGE_KEYS[key] === 'string')),
      demoIntro: demo.INTRO_STORAGE_KEY,
      demoExplicit: demo.buildStorageKeys('public', { demo: true }).store,
      demoPrivate: demo.buildStorageKeys('private', { demo: true }).prefix,
      realPrefix: real.STORAGE_KEYS.prefix,
      realStore: real.STORAGE_KEYS.store,
      realIntro: real.INTRO_STORAGE_KEY,
      realPublic: real.buildStorageKeys('public').store,
      realPrivate: real.buildStorageKeys('private').prefix,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());

  assert.equal(result.demoPrefix, 'dayclear.demo.');
  assert.equal(DEMO_STORAGE_PREFIX, 'dayclear.demo.');
  assert.equal(result.demoExplicit, 'dayclear.demo.store.v1');
  assert.equal(result.demoKeys.store, 'dayclear.demo.store.v1');
  assert.equal(result.demoKeys.settings, 'dayclear.demo.settings.v1');
  assert.equal(result.demoKeys.timer, 'dayclear.demo.timer.v1');
  assert.equal(result.demoKeys.learnFilesDb, 'dayclear.demo.learn-files');
  assert.equal(result.demoKeys.backupStatus, 'dayclear.demo.backup-status.v1');
  assert.equal(result.demoIntro, 'dayclear.demo.intro.v1');
  assert.equal(result.demoPrivate, 'tagesklar.');
  for (const [key, value] of Object.entries(result.demoKeys)) {
    if (['variant', 'prefix', 'backupApp'].includes(key)) continue;
    assert.ok(value.startsWith('dayclear.demo.'), `Demo-Schlüssel liegt nicht im Demo-Namespace: ${value}`);
  }
  assert.equal(result.realPrefix, 'dayclear.');
  assert.equal(result.realStore, 'dayclear.store.v1');
  assert.equal(result.realIntro, 'dayclear.intro.v1');
  assert.equal(result.realPublic, 'dayclear.store.v1');
  assert.equal(result.realPrivate, 'tagesklar.');

  const cleanInputEntry = PUBLIC_VIEW_PATCHES.find((entry) => entry.file === 'src/lib/cleanInput.js');
  assert.ok(cleanInputEntry, 'Public-Patch für cleanInput.js fehlt');
  const cleanRaw = read('src/lib/cleanInput.js');
  const cleanPatched = cleanInputEntry.patch(cleanRaw);
  assert.notEqual(cleanPatched, cleanRaw);
  assert.equal(cleanInputEntry.applied(cleanPatched), true);
  assert.equal(cleanInputEntry.patch(cleanPatched), cleanPatched, 'Patch ist wiederholbar');
  const cleanScript = `
    const code = ${JSON.stringify(cleanPatched)};
    const load = async (suffix, search) => {
      globalThis.window = { location: { search } };
      const url = 'data:text/javascript;base64,' + Buffer.from(code + '\\n// ' + suffix).toString('base64');
      return import(url);
    };
    const demo = await load('demo', '?demo=1');
    const real = await load('real', '?demo=0');
    console.log(JSON.stringify({ demo: demo.INPUT_CLEANED_STORAGE_KEY, real: real.INPUT_CLEANED_STORAGE_KEY }));
  `;
  const cleanStdout = execFileSync(process.execPath, ['--input-type=module', '-e', cleanScript], {
    encoding: 'utf8',
  });
  const cleanResult = JSON.parse(cleanStdout.trim().split('\n').pop());
  assert.equal(cleanResult.demo, 'dayclear.demo.input-cleaned.v1');
  assert.equal(cleanResult.real, 'dayclear.input-cleaned.v1');

  assert.equal(isDemoMode('?demo=1'), true);
  assert.equal(isDemoMode('?foo=1&demo=1'), true);
  assert.equal(isDemoMode(''), false);
  assert.equal(isDemoMode('?demo=0'), false);
  assert.equal(isDemoMode('?demo=2'), false);
});

test('Runde 14: Demo-Modus löscht nur Demo-Schlüssel und Demo-Datenbanken restlos', async () => {
  const previousWindow = globalThis.window;
  try {
    delete globalThis.window;
    assert.equal(demoIsolatedKey('dayclear.glance.dismiss.v1'), 'dayclear.glance.dismiss.v1');
    globalThis.window = { location: { search: '?demo=1' } };
    assert.equal(
      demoIsolatedKey('dayclear.glance.dismiss.v1'),
      'dayclear.demo.glance.dismiss.v1',
    );
    assert.equal(demoIsolatedKey('dayclear.exam.active.v2'), 'dayclear.demo.exam.active.v2');
    assert.equal(demoIsolatedKey('other.key'), 'dayclear.demo.other.key');
    globalThis.window = { location: { search: '' } };
    assert.equal(demoIsolatedKey('dayclear.exam.active.v2'), 'dayclear.exam.active.v2');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }

  const local = memoryStorage({
    'dayclear.store.v1': 'real-store',
    'dayclear.settings.v1': 'real-settings',
    'dayclear.appearance.v1': 'real-appearance',
    'dayclear.demo.store.v1': 'demo-store',
    'dayclear.demo.settings.v1': 'demo-settings',
    'dayclear.demo.glance.dismiss.v1': 'demo-glance',
    'tagesklar.store.v1': 'private-store',
  });
  const session = memoryStorage({
    'dayclear.demo.intro.v1': 'seen',
    'other.session': 'keep',
  });
  const removedLocal = clearDemoStorage(local);
  assert.deepEqual(removedLocal.sort(), [
    'dayclear.demo.glance.dismiss.v1',
    'dayclear.demo.settings.v1',
    'dayclear.demo.store.v1',
  ]);
  assert.deepEqual([...local.map.keys()].sort(), [
    'dayclear.appearance.v1',
    'dayclear.settings.v1',
    'dayclear.store.v1',
    'tagesklar.store.v1',
  ]);

  const deleted = [];
  const factory = {
    deleteDatabase(name) {
      deleted.push(name);
      const request = {};
      setTimeout(() => request.onsuccess?.(), 0);
      return request;
    },
  };
  assert.deepEqual(DEMO_DATABASES, ['dayclear.demo.learn-files', 'dayclear-demo-auto-backups']);
  assert.equal(DEMO_LEARN_FILES_DB, 'dayclear.demo.learn-files');
  assert.equal(DEMO_AUTO_BACKUP_DB, 'dayclear-demo-auto-backups');
  const dbResults = await clearDemoDatabases({ indexedDB: factory });
  assert.deepEqual(deleted, [...DEMO_DATABASES]);
  assert.equal(dbResults.every((result) => result.ok), true);

  deleted.length = 0;
  let assigned = '';
  const location = {
    href: 'https://example.test/daily/app/?demo=1#section',
    assign(target) {
      assigned = target;
    },
  };
  const result = await exitDemo({ storage: local, session, indexedDB: factory, location });
  assert.deepEqual(result.removedLocal, []);
  assert.deepEqual(result.removedSession.sort(), ['dayclear.demo.intro.v1']);
  assert.deepEqual(deleted, [...DEMO_DATABASES]);
  assert.equal(assigned, 'https://example.test/daily/app/');
  await exitDemo({
    storage: memoryStorage({}),
    session: memoryStorage({}),
    indexedDB: factory,
    location: {
      href: 'https://example.test/daily/app?demo=1',
      assign(target) {
        assigned = target;
      },
    },
  });
  assert.equal(assigned, 'https://example.test/daily/app/');
  assert.deepEqual([...session.map.keys()], ['other.session']);
  assert.equal(local.getItem('dayclear.store.v1'), 'real-store');
  assert.equal(local.getItem('dayclear.appearance.v1'), 'real-appearance');
});

test('Runde 14: Demo-Banner, Startknopf und Demo-Weiche sind fest verdrahtet', () => {
  const banner = read('app/src/DemoBanner.jsx');
  for (const marker of [
    'Demo mit Beispieldaten',
    'Nur zum Ausprobieren. Deine eigenen Daten bleiben unberührt.',
    'Eigene Daten starten',
    'data-demo-banner',
    'data-demo-exit',
    'onExit',
  ]) {
    assert.ok(banner.includes(marker), `DemoBanner fehlt: ${marker}`);
  }
  const app = read('app/src/App.jsx');
  assert.ok(app.includes("import DemoBanner from './DemoBanner.jsx'"));
  assert.ok(app.includes('DEMO_MODE ? <DemoBanner onExit={demoExit.exit} exiting={demoExit.exiting} /> : null'));
  assert.ok(app.includes('const DEMO_MODE = isDemoMode();'));
  const demoExit = read('app/src/useDemoExit.js');
  assert.ok(demoExit.includes('await exitDemo();'));
  assert.ok(demoExit.includes('setExiting(false)'));
  assert.match(app, /const showBackupReminder =\s*!DEMO_MODE &&/);
  const main = read('app/src/main.jsx');
  assert.ok(main.includes('if (demo) {'));
  assert.ok(main.includes('ensureDemoSeed();'));
  assert.ok(main.includes('if (!demo) initBrowserFiles()'));
  assert.match(main, /if \(demo\) \{[\s\S]*?\} else \{[\s\S]*?migrateDayclearStorage/);
  const appearance = read('app/src/publicAppearance.js');
  assert.ok(appearance.includes('isDemoMode() ? DEMO_APPEARANCE_KEY :'));
  const autoBackup = read('app/src/autoBackup.js');
  assert.ok(autoBackup.includes('isDemoMode() ? DEMO_AUTO_BACKUP_DB :'));
  for (const file of ['app/src/dayGlance.js', 'app/src/examMode.js', 'app/src/mockExam.js', 'app/src/payment.js']) {
    assert.ok(read(file).includes('demoIsolatedKey('), `${file} isoliert Schlüssel nicht`);
  }
  const session = read('app/src/demoSession.js');
  assert.ok(session.includes('clearDemoStorage(storage)'));
  assert.ok(session.includes('clearDemoStorage(session)'));
  assert.ok(session.includes('clearDemoDatabases'));
  assert.ok(session.includes('target.search = \'\''));
  assert.ok(session.includes('target.hash = \'\''));
  assert.ok(session.includes('location.assign(target.href)'));
});

test('Runde 14: Startseite und Offline-Hinweis sagen ehrlich, was offline geht', () => {
  const landing = squash(read('public/start/index.html'));
  assert.ok(landing.includes('href="../app/?demo=1"'));
  assert.ok(landing.includes('data-demo-link'));
  assert.ok(landing.includes('Demo ansehen'));
  assert.ok(
    landing.includes(
      'Aufgaben, Stundenplan, Lernkarten, deine gespeicherten Daten und die rechtlichen Seiten funktionieren dann auch offline.',
    ),
  );
  assert.ok(
    landing.includes('Für KI-Funktionen, ICS-Link-Import und Foto-Erkennung brauchst du Internet.'),
  );
  assert.equal(landing.includes('Nur KI-Funktionen brauchen Internet'), false);
  const landingCss = read('public/start/assets/landing.css');
  assert.ok(landingCss.includes('.btn--green {'));

  const notices = squash(read('app/src/app/AppNotices.jsx'));
  assert.ok(
    notices.includes(
      'Das geht offline: App öffnen, Aufgaben, Stundenplan und Lernkarten bearbeiten sowie rechtliche Seiten lesen.',
    ),
  );
  assert.ok(notices.includes('Das braucht Internet: KI-Funktionen, ICS-Link-Import und Foto-Erkennung.'));
  assert.equal(notices.includes('KI-Anfragen brauchen wieder Internet'), false);
  assert.equal(notices.includes('Nur KI-Anfragen'), false);
});

test('Runde 14: Strenge CSP bleibt ohne Lockerung und frame-src/child-src stehen nach dem Head', () => {
  const html = read('app/index.html');
  const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/gi)];
  assert.equal(metas.length, 2);
  const full =
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https: https://generativelanguage.googleapis.com; worker-src 'self'; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'; child-src 'none'";
  assert.equal(metas[0][1], full.replace("; frame-src 'none'; child-src 'none'", ''));
  assert.equal(metas[1][1], "frame-src 'none'; child-src 'none'; worker-src 'self'");
  const firstHeadEnd = html.search(/<\/head>/i);
  const lastHeadEnd = html.toLowerCase().lastIndexOf('</head>');
  assert.equal(firstHeadEnd, lastHeadEnd, 'Kommentar enthält kein schließendes Head-Tag');
  assert.ok(metas[0].index < lastHeadEnd);
  assert.ok(metas[1].index > lastHeadEnd);
  assert.equal(html.includes("'unsafe-inline'"), false);
  assert.equal(html.includes("'unsafe-eval'"), false);

  const config = read('app/vite.config.js');
  assert.ok(config.includes("name: 'dayclear-frame-csp'"));
  assert.ok(config.includes("frame-src 'none'; child-src 'none'; worker-src 'self'"));
  assert.ok(config.includes("const headEnd = without.toLowerCase().lastIndexOf('</head>');"));
  assert.ok(config.includes("'worker-src': [\"'self'\"]"));
  assert.ok(config.includes('if (buildFailed) return;'));
  assert.ok(config.includes("frameMeta.index < headEnd"));
  assert.ok(config.includes("expected the split CSP meta tags"));
});

test('Runde 14: Keine Inline-Style-Attribute mehr in der öffentlichen App', async () => {
  const walk = (dir) => {
    const files = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files.push(...walk(full));
      else if (/\.(js|jsx)$/.test(entry.name)) files.push(full);
    }
    return files;
  };
  for (const file of walk(path.join(root, 'app/src'))) {
    const source = readFileSync(file, 'utf8');
    assert.equal(
      /\sstyle=\{\{|\sstyle="[^"]*"/.test(source),
      false,
      `Inline-Style-Attribut in ${path.relative(root, file)}`,
    );
  }
  const styles = read('app/src/noInlineStyles.css');
  assert.match(styles, /\.dc-w-0 \{ width: 0% !important; \}/);
  assert.match(styles, /\.dc-w-100 \{ width: 100% !important; \}/);
  assert.match(styles, /\.dc-h-0 \{ height: 0% !important; \}/);
  assert.match(styles, /\.dc-h-100 \{ height: 100% !important; \}/);
  const main = read('app/src/main.jsx');
  assert.ok(main.includes("import './noInlineStyles.css';"));
  const css = read('app/src/public.css');
  for (const marker of [
    '.dc-demo-bar {',
    '.dc-demo-bar__exit {',
    '.dc-ring-fill {',
    '.dc-ring-fill.is-empty {',
    '.dc-grade-ring-fill {',
    '.dc-grade-ring-fill.is-empty {',
    '.closure-ring__fill.is-empty {',
    '.sync-qr__frame.dc-sync-qr-frame {',
  ]) {
    assert.ok(css.includes(marker), `${marker} fehlt in public.css`);
  }
  const bottomNav = read('app/src/BottomNav.jsx');
  assert.ok(bottomNav.includes('new CSSStyleSheet()'));
  assert.ok(bottomNav.includes('replaceSync('));
  assert.ok(bottomNav.includes('adoptedStyleSheets'));
  const closure = read('app/src/ClosureView.jsx');
  assert.ok(closure.includes("dayPct === 0 ? 'closure-ring__fill is-empty' : 'closure-ring__fill'"));

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const touched = [];
  for (const entry of PUBLIC_VIEW_PATCHES) {
    const raw = read(entry.file);
    if (!raw.includes('style={{')) continue;
    const patched = entry.patch(raw);
    touched.push(entry.file);
    assert.equal(
      patched.includes('style={{'),
      false,
      `${entry.file} hat nach dem Public-Patch noch Inline-Styles`,
    );
  }
  assert.ok(touched.length >= 11, 'alle Shared-Dateien mit Inline-Styles werden gepatcht (LearnProgress ist seit Runde 35 ohne Inline-Styles)');
  const viewport = read('app/publicViewPatch.js');
  assert.ok(viewport.includes('patchPublicMobileViewport'));
  assert.ok(viewport.includes('adoptedStyleSheets'));
});

test('Runde 14: Druck druckt alle Aufgaben und alle sechs Tage mit sauberen Umbrüchen', () => {
  const sheet = read('app/src/PrintSheet.jsx');
  assert.ok(sheet.includes('const laterTasks = laterTasksAll;'));
  assert.equal(sheet.includes('.slice(0, 8)'), false);
  assert.equal(sheet.includes('moreLaterTasks'), false);
  assert.ok(sheet.includes('const EXTRA_DAYS = ['));
  assert.ok(sheet.includes("{ key: 'sat', short: 'Sa', long: 'Samstag' }"));
  assert.ok(sheet.includes('const extraDays = EXTRA_DAYS.filter('));
  assert.ok(sheet.includes('const printDays = [...DAYS, ...extraDays];'));
  assert.ok(sheet.includes('const days = printDays.map((day) => ({'));
  assert.ok(sheet.includes('function dayKeyForDate(value)'));
  assert.ok(sheet.includes('const key = dayKeyForDate(date);'));
  assert.match(sheet, /EXTRA_DAYS\.find\(\(day\) => day\.key === key\)\?\.long/);
  assert.equal(sheet.includes('dc-print-avoid-break'), false);

  const css = read('app/src/public.css');
  const printBlock = css.slice(css.indexOf('@media print {', css.indexOf('@page dc-week')));
  assert.match(printBlock, /\.dc-print-week \{\s*display: block;\s*\}/);
  assert.match(printBlock, /\.dc-print-week__day \{[\s\S]*?break-inside: avoid;[\s\S]*?\}/);
  assert.match(printBlock, /\.dc-print-lessons \{\s*columns: 2;\s*column-gap: 8mm;/);
  assert.match(printBlock, /\.dc-print-day__grid \{\s*display: block;\s*\}/);
  assert.match(printBlock, /\.dc-print-block \{\s*margin-bottom: 4\.5mm;\s*break-inside: auto;\s*\}/);
  assert.match(printBlock, /\.dc-print-block h2 \{[\s\S]*?break-after: avoid;[\s\S]*?\}/);
  assert.match(
    printBlock,
    /\.dc-print-foot \{[\s\S]*?break-inside: avoid;[\s\S]*?break-before: avoid;[\s\S]*?\}/,
  );
  assert.match(
    printBlock,
    /\.dc-print-root\[data-print-kind='week'\] \.dc-print-week__day,[\s\S]*?page: dc-week;/,
  );
  assert.match(
    printBlock,
    /\.dc-print-root\[data-print-kind='week'\] \.dc-print-foot \{[\s\S]*?page: dc-week;/,
  );
  assert.equal(printBlock.includes('repeat(5,'), false, 'keine festen 5-Tage-Grid-Spalten mehr');
  assert.equal(printBlock.includes('repeat(2,'), false, 'keine 2-Spalten-Grid-Zellen für lange Aufgaben');
});
