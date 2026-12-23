import { readAppSource } from './appSource.mjs';
import { readMaterialSource } from './materialSource.mjs';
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
  const modal = readMaterialSource();
  assert.ok(modal.includes('<div className="form-row dc-material-meta-row">'));
  const css = source('app/src/public.css');
  assert.match(
    css,
    /@media \(max-width: 560px\) \{\s*html\[data-design='dayclear'\] \.dc-material-meta-row \{\s*grid-template-columns: minmax\(0, 1fr\);/,
  );
});

test('Detail-Durchgang: Aufgaben-Hinweis richtet sich nach der Wiederholung', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'TasksView.jsx');
  const shared = source('src/views/TasksView.jsx');
  assert.ok(shared.includes('Beim Abhaken wird automatisch der nächste Termin angelegt.'));
  assert.equal(shared.includes('Einmalig: Beim Abhaken wird kein neuer Termin angelegt.'), false);
  const patched = entry.patch(shared);
  assert.notEqual(patched, shared);
  assert.ok(patched.includes("repeat === 'none'"));
  assert.ok(patched.includes('Einmalig: Beim Abhaken wird kein neuer Termin angelegt.'));
  assert.ok(patched.includes('Beim Abhaken wird automatisch der nächste Termin angelegt.'));
  assert.equal(entry.patch(patched), patched);
  assert.equal(entry.applied(patched), true);
});

test('Detail-Durchgang: Karten und Quiz starten ohne Prüfungsmodus- und Plan-Werbung', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const app = readAppSource();
  assert.equal(app.includes('<ExamModeEntry'), false);
  assert.match(app, /const openExamMode = \(\) => \{/);
  assert.match(app, /onOpenExam=\{openExamMode\}/);
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnView.jsx');
  const shared = source('src/views/LearnView.jsx');
  assert.ok(shared.includes('{quota ? ('));
  const patched = entry.patch(shared);
  assert.notEqual(patched, shared);
  assert.ok(patched.includes('{quota && !publicScope ? (\n        <PlanStatusCard'));
  assert.equal(patched.includes("{quota && (!publicScope || publicScope === 'learn') ? ("), false);
  assert.equal(entry.patch(patched), patched);
  assert.equal(entry.applied(patched), true);
  const trainer = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnTrainer.jsx');
  const trainerPatched = trainer.patch(source('src/components/learn/LearnTrainer.jsx'));
  assert.match(trainerPatched, /data-open-exam/);
  assert.match(trainerPatched, /Prüfung schreiben/);
  assert.doesNotMatch(trainerPatched, /Dayclear Pro ansehen/);
});

test('Detail-Durchgang: Sicherungsbanner wiederholt sich nicht', () => {
  const app = readAppSource();
  assert.equal(app.includes('<strong>{backupInfo.label}.</strong>'), false);
  assert.ok(
    app.includes("<strong>{backupInfo.never ? 'Noch keine Sicherung' : backupInfo.label}.</strong>"),
  );
  assert.ok(
    app.includes(
      "'Lade eine Sicherungsdatei herunter, damit deine Daten nicht verloren gehen. Eine Datei reicht – ohne Server und ohne Konto.'",
    ),
  );
});

test('Detail-Durchgang: Lernzettel-Titel und Stundenplan-CTAs sind auf dem Handy sauber bedienbar', () => {
  const css = source('app/src/public.css');
  const note = /html\[data-design='dayclear'\] \.learn-note__title button \{([^}]*)\}/.exec(css);
  assert.ok(note, 'Lernzettel-Titel-Regel fehlt');
  assert.match(note[1], /min-height:\s*44px/);
  assert.match(note[1], /padding:\s*8px 0/);
  assert.match(
    css,
    /html\[data-design='dayclear'\] \.day-column\.is-active-mobile \.day-column__add \{\s*display:\s*none;/,
  );
});

test('Detail-Durchgang: Speicherzeile in „Meine Materialien“ nennt den Gesamtspeicher', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnLibrary.jsx');
  const shared = source('src/components/learn/LearnLibrary.jsx');
  assert.ok(shared.includes("formatFileSize(storage.totalBytes)} belegt"));
  assert.equal(shared.includes('gesamt belegt'), false);
  const patched = entry.patch(shared);
  assert.notEqual(patched, shared);
  assert.ok(patched.includes('formatFileSize(storage.totalBytes)} gesamt belegt'));
  assert.equal(entry.patch(patched), patched);
  assert.equal(entry.applied(patched), true);
});

test('Detail-Durchgang: erschöpftes KI-Kontingent wird vor fehlendem Schlüssel erklärt', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  for (const [name, file] of [
    ['LearnCards.jsx', 'src/components/learn/LearnCards.jsx'],
    ['LearnQuiz.jsx', 'src/components/learn/LearnQuiz.jsx'],
  ]) {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `${name}: Patch fehlt`);
    const shared = source(file);
    assert.ok(shared.includes(') : !ai.hasKey ? ('));
    const firstKey = shared.indexOf(') : !ai.hasKey ? (');
    const firstQuota = shared.indexOf(') : quotaBlocked ? (');
    assert.ok(firstKey >= 0 && firstQuota > firstKey, `${name}: alte Reihenfolge erwartet`);
    const patched = entry.patch(shared);
    assert.notEqual(patched, shared);
    const patchedKey = patched.indexOf(') : !ai.hasKey ? (');
    const patchedQuota = patched.indexOf(') : quotaBlocked ? (');
    assert.ok(patchedQuota >= 0 && patchedKey > patchedQuota, `${name}: Kontingent muss zuerst kommen`);
    assert.equal(entry.patch(patched), patched);
    assert.equal(entry.applied(patched), true);
  }
});

test('Detail-Durchgang: Materialdialog nennt KI-Kosten früh und kürzt den Platzhalter', () => {
  const modal = readMaterialSource();
  assert.ok(modal.includes('data-material-ai-note'));
  assert.ok(
    modal.includes(
      "'Text aus Foto/PDF erkennen: lokal auf diesem Gerät kostenlos und ohne Schlüssel; mit KI-Schlüssel kostet die KI-Erkennung 1 Aktion pro Datei. Speichern kostet keine Aktion.'",
    ),
  );
  assert.ok(modal.includes("? 'Aus Dateiname, wenn leer'"));
  assert.equal(modal.includes('Wird aus dem Dateinamen übernommen, wenn leer'), false);
  const css = source('app/src/public.css');
  assert.match(css, /html\[data-design='dayclear'\] \.dc-material-key-note \{[^}]*display:\s*flex/);
});

test('Detail-Durchgang: Einstellungen sind eine Kachel-Übersicht mit kurzen Unterbereichen', () => {
  const view = source('app/src/PublicSettingsView.jsx');
  assert.match(view, /data-settings-overview/);
  for (const id of ['profile', 'areas', 'modules', 'order', 'reminders', 'ai', 'backup', 'appearance', 'install', 'legal']) {
    assert.ok(view.includes(`id: '${id}'`), `Kachel ${id} fehlt`);
  }
  for (const tab of ['plan', 'key', 'usage', 'tools']) {
    assert.ok(view.includes(`id: '${tab}'`), `KI-Unterbereich ${tab} fehlt`);
  }
  assert.match(view, /data-settings-tile=\{tile.id\}/);
  assert.match(view, /data-settings-back/);
  assert.match(view, /data-settings-section=\{section\}/);
  assert.match(view, /data-ai-tab=\{section === 'ai' \? aiTab : undefined\}/);
  assert.match(view, /data-ai-tab-button=\{tab.id\}/);
  assert.equal(view.includes("{section === 'areas' || section === 'order' ? ("), false);
  assert.ok(view.includes("section === 'areas' || section === 'modules' || section === 'order'"));

  const css = source('app/src/public.css');
  assert.match(css, /\.dc-settings-tabs \{/);
  assert.match(css, /\.dc-settings-tab\.is-active \{/);
  assert.match(css, /\.dc-settings-subview \.settings-section \{\s*gap: 10px;\s*padding: 12px 14px;/);
  assert.match(css, /\.dc-settings-subview\[data-ai-tab='plan'\] \.ai-section \{\s*display: none;/);
  assert.ok(css.includes("[data-ai-tab='key']"));
  assert.ok(css.includes("[data-ai-tab='usage']"));
  assert.ok(css.includes("[data-ai-tab='tools']"));
  assert.ok(css.includes(".ai-block[data-ai-block='usage']"));
  assert.ok(css.includes(".ai-block[data-ai-block='tools']"));
});

test('Detail-Durchgang: KI-Panel und Lernbereiche tragen keine Pro-Werbung mehr', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const aiEntry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'AiPanel.jsx');
  assert.ok(aiEntry, 'AiPanel-Patch fehlt');
  const aiShared = source('src/components/AiPanel.jsx');
  assert.ok(aiShared.includes('Dayclear Pro ansehen'));
  const aiPatched = aiEntry.patch(aiShared);
  assert.notEqual(aiPatched, aiShared);
  assert.equal(aiPatched.includes('Dayclear Pro ansehen'), false);
  assert.match(aiPatched, /data-ai-block="key"/);
  assert.match(aiPatched, /data-ai-block="usage"/);
  assert.match(aiPatched, /data-ai-block="tools"/);
  assert.equal(aiEntry.patch(aiPatched), aiPatched);
  assert.equal(aiEntry.applied(aiPatched), true);
  assert.equal(aiEntry.applied(aiShared), false);

  const learningEntry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'learning.js');
  const learningShared = source('src/lib/learning.js');
  const learningPatched = learningEntry.patch(learningShared);
  assert.notEqual(learningPatched, learningShared);
  assert.ok(learningPatched.includes("['ai', 'stored', 'local'].includes(item.origin) ? { origin: item.origin } : {}"));
  assert.ok(learningPatched.includes("item.gradingMode === 'local' || item.gradingMode === 'ai' ? { gradingMode: item.gradingMode } : {}"));
  assert.equal(learningEntry.patch(learningPatched), learningPatched);
  assert.equal(learningEntry.applied(learningPatched), true);

  const learnViewEntry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnView.jsx');
  const learnViewPatched = learnViewEntry.patch(source('src/views/LearnView.jsx'));
  assert.doesNotMatch(learnViewPatched, /Dayclear Pro ansehen/);
  const trainerEntry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnTrainer.jsx');
  const trainerPatched = trainerEntry.patch(source('src/components/learn/LearnTrainer.jsx'));
  assert.doesNotMatch(trainerPatched, /Dayclear Pro ansehen/);
});

test('Detail-Durchgang: schwebendes Dock lässt unten Platz für die Beschriftung', () => {
  const css = source('app/src/public.css');
  assert.match(css, /scroll-padding-bottom: 150px;/);
  assert.match(css, /\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);/);
  assert.match(css, /@media \(max-width: 860px\) \{[\s\S]*?\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);\s*\}[\s\S]*?\.dc-dock__label \{\s*display: none;/);
  const nav = source('app/src/BottomNav.jsx');
  assert.ok(nav.includes('dc-dock__label'));
  assert.ok(nav.includes('dc-dock-wrap'));
});

test('Detail-Durchgang: Heute hält die drei wichtigsten Karten oben und klappt den Rest standardmäßig zu', () => {
  const today = source('app/src/TodayPage.jsx');
  assert.ok(today.includes('data-today-top'));
  assert.ok(today.includes('data-today-essentials="exam"'));
  assert.ok(today.includes('data-today-essentials="tasks"'));
  assert.ok(today.includes('data-today-essentials="learning"'));
  assert.match(today, /<details[^>]*data-today-details="learning"/);
  assert.match(today, /<details[^>]*data-today-details="overview"/);
  assert.doesNotMatch(today, /<details[^>]*data-today-details="learning"[^>]*\bopen\b/);
  assert.doesNotMatch(today, /<details[^>]*data-today-details="overview"[^>]*\bopen\b/);
});
