import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { addDays } from '../../src/lib/dates.js';
import {
  buildFinalExamOverview,
  buildFinalExamRecord,
} from '../../app/src/finalExam.js';
import { setTopicStatusInLearning, TOPIC_STATUS_LABELS } from '../../app/src/topicList.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const url = (file) => pathToFileURL(path.join(root, file)).href;

function examState({ today = '2026-12-24', days = 4, openTitles = [] } = {}) {
  const exam = buildFinalExamRecord({
    id: 'exam-final',
    subjectId: 'math',
    subjectName: 'Mathematik',
    date: addDays(today, days),
    now: '2026-12-20T09:00:00.000Z',
  });
  const trainerTopics = [
    { id: 'safe-1', subjectId: 'math', title: 'Vektoren', status: 'safe', source: 'manual' },
    { id: 'safe-2', subjectId: 'math', title: 'Wahrscheinlichkeit', status: 'safe', source: 'manual' },
    ...openTitles.map((title, index) => ({
      id: `open-${index + 1}`,
      subjectId: 'math',
      title,
      status: index === 0 ? 'cannot' : 'unsure',
      source: 'manual',
    })),
  ];
  return {
    state: {
      learning: {
        subjects: [{ id: 'math', name: 'Mathematik', color: 'violet', icon: 'math' }],
        trainerTopics,
        cards: [],
        exams: [exam],
      },
    },
  };
}

const SIX_OPEN = [
  'Ableitungen',
  'Kettenregel',
  'Extremstellen',
  'Nullstellen',
  'Integralrechnung',
  'Stochastik',
];

test('Runde 13: Sichere Themen sind eine eigene Liste und lassen sich wieder auf unsicher setzen', () => {
  const today = '2026-12-24';
  const { state } = examState({ today, days: 4, openTitles: SIX_OPEN });
  const overview = buildFinalExamOverview(state, today);

  assert.equal(TOPIC_STATUS_LABELS.safe, 'kann ich');
  assert.equal(TOPIC_STATUS_LABELS.unsure, 'unsicher');
  assert.deepEqual(
    overview.safeTopics.map((topic) => topic.title),
    ['Vektoren', 'Wahrscheinlichkeit'],
  );
  assert.equal(overview.openTopics.length, 6);

  // Abhaken: das Thema wandert in die sichere Liste.
  const marked = setTopicStatusInLearning(overview.learning, 'open-1', 'safe', {
    now: '2026-12-24T10:00:00.000Z',
  });
  assert.ok(!marked.error);
  const afterMark = buildFinalExamOverview(
    { learning: JSON.parse(JSON.stringify(marked.learning)) },
    today,
  );
  assert.equal(afterMark.progress.safe, 3);
  assert.equal(afterMark.progress.open, 5);
  assert.deepEqual(
    afterMark.safeTopics.map((topic) => topic.title),
    ['Ableitungen', 'Vektoren', 'Wahrscheinlichkeit'],
  );

  // „Auf unsicher setzen“: zurück in die offene Liste, Zähler stimmen wieder.
  const unsure = setTopicStatusInLearning(marked.learning, 'safe-1', 'unsure', {
    now: '2026-12-24T10:01:00.000Z',
  });
  assert.ok(!unsure.error);
  const afterUnsure = buildFinalExamOverview(
    { learning: JSON.parse(JSON.stringify(unsure.learning)) },
    today,
  );
  assert.equal(afterUnsure.progress.safe, 2);
  assert.equal(afterUnsure.progress.open, 6);
  assert.equal(afterUnsure.progress.unsure, 6, 'Vektoren zählt wieder als unsicher');
  assert.equal(afterUnsure.progress.cannot, 0);
  assert.equal(afterUnsure.progress.percent, 25);
  const vectors = afterUnsure.openTopics.find((topic) => topic.id === 'safe-1');
  assert.equal(vectors?.status, 'unsure');
  assert.equal(afterUnsure.safeTopics.some((topic) => topic.id === 'safe-1'), false);
  assert.equal(afterUnsure.openTopics.length, 6);

  // Rückgängig eines „unsicher“-Setzens stellt „kann ich“ exakt wieder her.
  const restored = setTopicStatusInLearning(unsure.learning, 'safe-1', 'safe', {
    now: '2026-12-24T10:02:00.000Z',
  });
  const afterRestore = buildFinalExamOverview(
    { learning: JSON.parse(JSON.stringify(restored.learning)) },
    today,
  );
  assert.equal(afterRestore.safeTopics.some((topic) => topic.id === 'safe-1'), true);
  assert.equal(afterRestore.progress.safe, 3);
  assert.equal(afterRestore.progress.open, 5);
});

test('Runde 13: Prüfungsmodus-Ansicht hat Undo-Hinweis, Unsicher-Knopf und Prüfungsplan-Druck', () => {
  const view = read('app/src/FinalExamView.jsx');
  assert.ok(view.includes('const changeTopicStatus = (topic, nextStatus) =>'));
  assert.ok(view.includes('const undoTopicChange = () =>'));
  assert.ok(view.includes('createPortal('));
  assert.ok(view.includes('document.body'));
  assert.ok(view.includes('data-undo-toast="finalexam"'));
  assert.ok(view.includes('data-undo-action'));
  assert.ok(view.includes('Rückgängig'));
  assert.ok(view.includes('data-finalexam-safe-list'));
  assert.ok(view.includes('Sichere Themen ({overview.safeTopics.length})'));
  assert.ok(view.includes('changeTopicStatus(topic, \'unsure\')'));
  assert.ok(view.includes('data-finalexam-mark-unsure={topic.id}'));
  assert.ok(view.includes('Auf unsicher setzen'));
  assert.match(
    view,
    /<PrintButton[\s\S]{0,140}kind="exam"[\s\S]{0,220}label="Prüfungsplan drucken"/,
  );
  assert.ok(view.includes('{undoTopic && typeof document !== \'undefined\''));

  const css = read('app/src/public.css');
  for (const selector of [
    '.dc-undo-toast {',
    '.dc-finalexam-safe {',
    '.dc-finalexam-safe-list {',
    '.dc-finalexam-safe__title {',
    '.dc-finalexam-unsure-btn {',
  ]) {
    assert.ok(css.includes(selector), `${selector} fehlt in public.css`);
  }
  assert.match(css, /\.dc-finalexam-unsure-btn\s*\{[^}]*min-height:\s*44px/s);
});

test('Runde 13: Druckbögen für Tag, Woche und Prüfung sind eigenständig und ohne Knöpfe', () => {
  const sheet = read('app/src/PrintSheet.jsx');
  assert.match(sheet, /export default function PrintSheet/);
  assert.ok(sheet.includes('data-print-kind={kind}'));
  assert.ok(sheet.includes('dc-print-root'));
  for (const text of ['Tagesplan', 'Wochenplan', 'Tagesplan bis zur Prüfung']) {
    assert.ok(sheet.includes(text), `Druckbogen-Text fehlt: ${text}`);
  }
  assert.equal(sheet.includes('<button'), false, 'Druckbögen enthalten keine Knöpfe');
  assert.equal(sheet.includes('Header'), false, 'Druckbögen enthalten keine Kopfleiste');
  assert.ok(sheet.includes('const laterTasks = laterTasksAll;'), 'alle offenen Aufgaben werden gedruckt');
  assert.equal(sheet.includes('.slice(0, 8)'), false, 'keine gekürzte Aufgabenliste');

  const button = read('app/src/PrintButton.jsx');
  assert.ok(button.includes('createPortal('));
  assert.ok(button.includes('document.body'));
  assert.ok(button.includes("window.addEventListener('afterprint', clear)"));
  assert.ok(button.includes('window.print()'));
  assert.ok(button.includes('data-print-trigger={kind}'));
  assert.ok(button.includes('dc-print-trigger'));
  assert.match(button, /window\.setTimeout\(clear,\s*2500\)/, 'Fallback verhindert dauerhaft deaktivierten Knopf');
  assert.ok(button.includes('if (!closed) fallback'));

  const today = read('app/src/TodayPage.jsx');
  assert.match(today, /<PrintButton[\s\S]{0,160}kind="day"[\s\S]{0,200}label="Tagesplan drucken"/);
  const views = read('app/src/app/AppViews.jsx');
  assert.match(views, /<PrintButton[\s\S]{0,160}kind="week"[\s\S]{0,200}label="Wochenplan drucken"/);
  assert.match(views, /printAction=\{[\s\S]{0,220}<PrintButton[\s\S]{0,220}kind="week"/);
});

test('Runde 13: Public-Patch reicht den Druckknopf an den Stundenplan weiter', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const timetablePatch = PUBLIC_VIEW_PATCHES.find((entry) => entry.name === 'Timetable.jsx');
  assert.ok(timetablePatch, 'Public-Patch für Timetable.jsx fehlt');
  const raw = read(timetablePatch.file);
  const patched = timetablePatch.patch(raw);
  assert.notEqual(patched, raw);
  assert.ok(patched.includes('printAction = null'));
  assert.ok(patched.includes('{printAction}'));
  assert.equal(timetablePatch.applied(patched), true);
  assert.equal(timetablePatch.patch(patched), patched, 'Patch ist wiederholbar');
});

test('Runde 13: Druck-CSS erzwingt A4, weißen Grund, dunklen Text und blendet die App aus', () => {
  const css = read('app/src/public.css');
  assert.match(css, /\.dc-print-root\s*\{\s*display:\s*none !important;\s*\}/);
  assert.match(css, /@page dc-portrait\s*\{\s*size:\s*A4 portrait;\s*margin:\s*14mm 15mm 16mm;\s*\}/);
  assert.match(css, /@page dc-week\s*\{\s*size:\s*A4 landscape;\s*margin:\s*10mm 11mm 12mm;\s*\}/);
  assert.match(css, /@media print\s*\{/);
  assert.match(css, /body:has\(> \.dc-print-root\) > \*:not\(\.dc-print-root\)\s*\{\s*display:\s*none !important;\s*\}/);
  assert.ok(css.includes('Only hide the app when a dedicated sheet is actually mounted'), 'normaler Browserdruck bleibt sichtbar');
  assert.match(css, /\.dc-print-root\s*\{[^}]*display:\s*block !important;[^}]*page:\s*dc-portrait;[^}]*background:\s*#fff !important;[^}]*color:\s*#111827 !important;/s);
  assert.match(css, /\.dc-print-root\[data-print-kind='week'\]\s*\{\s*page:\s*dc-week;\s*\}/);
  assert.match(css, /\.dc-print-sheet\s*\{[^}]*background:\s*#fff;[^}]*color:\s*#111827;/s);
  const printBlock = css.slice(css.indexOf('@media print {', css.indexOf('@page dc-week')));
  assert.equal(printBlock.includes('.topbar'), false, 'Kopfleiste wird nur ausgeblendet, nicht gedruckt');
  assert.equal(printBlock.includes('.dc-dock'), false, 'Dock wird nur ausgeblendet, nicht gedruckt');
});

test('Runde 13: Sicherung exportiert und importiert alle Bereiche samt Darstellung mit klarer Warnung', () => {
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const b = await import(${JSON.stringify(url('app/src/backupPublic.js'))});
    const d = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const memory = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
      };
    };
    const state = d.createEmptyState(new Date(2026, 11, 24, 9));
    state.meta.onboardingDone = true;
    state.meta.ownerName = 'Mia';
    state.tasks = [
      { id: 't1', title: 'Aufgabenblatt S. 42', subject: 'Mathematik', dueDate: '2026-12-24', done: false },
      { id: 't2', title: 'Vokabeln wiederholen', subject: 'Englisch', dueDate: '2026-12-25', done: true },
    ];
    state.projects = [{ id: 'p1', title: 'Geschichtsreferat', subject: 'Geschichte' }];
    state.learning.subjects = [{ id: 'math', name: 'Mathematik' }];
    state.learning.cards = [
      { id: 'c1', subjectId: 'math', front: 'Ableitung', back: 'Steigung', dueDate: '2026-12-24' },
      { id: 'c2', subjectId: 'math', front: 'Integral', back: 'Stammfunktion', dueDate: '2026-12-25' },
    ];
    state.learning.exams = [
      { id: 'e1', title: 'Abschlussprüfung Mathematik', subjectId: 'math', date: '2026-12-28', type: 'abschlusspruefung' },
    ];
    state.learning.trainerTopics = [
      { id: 'topic-1', subjectId: 'math', title: 'Ableitungen', status: 'safe', source: 'manual' },
    ];
    state.grades = [{ id: 'g1', subject: 'Mathematik', grade: '2', weight: 1, date: '2026-12-20' }];
    state.timetable = {
      mon: [{ id: 'l1', subject: 'Mathematik', start: '08:00', end: '08:45', room: 'A101' }],
      tue: [{ id: 'l2', subject: 'Deutsch', start: '08:00', end: '08:45', room: 'A101' }],
    };
    state.notes = [{ id: 'n1', title: 'Notiz', text: 'Bleibt erhalten', date: '2026-12-24' }];
    state.events = [{ id: 'ev1', title: 'Elternsprechtag', date: '2026-12-24', start: '16:00', end: '18:00' }];

    const storage = memory({
      'dayclear.store.v1': JSON.stringify(state),
      'dayclear.settings.v1': JSON.stringify({ reminders: { enabled: true, taskTime: '08:15' } }),
      'dayclear.appearance.v1': JSON.stringify({ theme: 'light', reduceMotion: true, highContrast: false }),
    });
    const now = new Date(2026, 11, 24, 10, 30);
    const backup = b.buildPublicBackup({ storage, now });
    const text = JSON.stringify(backup, null, 2);
    const counts = b.countBackupData(backup.data.store);
    const current = b.describeCurrentData({ storage });
    const info = b.describePublicBackup(backup, { current });
    const inspected = b.inspectPublicBackup(text, { storage, now: new Date(2026, 11, 24, 10, 35) });

    const wrongApp = b.inspectPublicBackup(JSON.stringify({ ...backup, app: 'tagesklar' }), { storage });
    const wrongKind = b.inspectPublicBackup(JSON.stringify({ ...backup, kind: 'sync' }), { storage });
    const foreign = b.inspectPublicBackup(JSON.stringify({ name: 'Fremd', items: [1, 2, 3] }), { storage });
    const badJson = b.inspectPublicBackup('{kaputt', { storage });
    const emptyText = b.inspectPublicBackup('   ', { storage });
    const legacy = b.inspectPublicBackup(JSON.stringify({ ...backup, app: 'tagesklar-public' }), { storage });
    const tooLarge = b.inspectPublicBackup(text + ' '.repeat(b.PUBLIC_BACKUP_MAX_BYTES), { storage });
    const withoutAppearance = JSON.parse(text);
    delete withoutAppearance.data.appearance;
    const noAppearance = b.inspectPublicBackup(JSON.stringify(withoutAppearance), { storage });

    const target = memory({
      'dayclear.store.v1': JSON.stringify({ ...state, tasks: [] }),
      'dayclear.settings.v1': JSON.stringify({ reminders: { enabled: false, taskTime: '07:00' } }),
      'dayclear.appearance.v1': JSON.stringify({ theme: 'dark', reduceMotion: false, highContrast: true }),
    });
    b.applyPublicBackup(inspected.backup, { storage: target });
    const afterStore = JSON.parse(target.getItem('dayclear.store.v1'));
    const afterSettings = JSON.parse(target.getItem('dayclear.settings.v1'));
    const afterAppearance = JSON.parse(target.getItem('dayclear.appearance.v1'));
    const afterInspect = b.inspectPublicBackup(text, { storage: target });
    const emptyCurrent = b.describeCurrentData({ storage: memory() });

    console.log(JSON.stringify({
      fileName: b.backupFileName({ now }),
      app: backup.app,
      kind: backup.kind,
      version: backup.version,
      exportedAt: backup.exportedAt,
      appearance: backup.data.appearance,
      reminderTime: backup.data.settings?.reminders?.taskTime,
      counts,
      info: {
        appearanceIncluded: info.appearanceIncluded,
        themeLabel: info.themeLabel,
        tasks: info.counts.tasks,
        projects: info.counts.projects,
        cards: info.counts.cards,
        grades: info.counts.grades,
        lessons: info.counts.lessons,
        exams: info.counts.exams,
        currentHasAnyData: info.current?.hasAnyData,
        currentTheme: info.current?.theme,
        currentTasks: info.current?.counts?.tasks,
      },
      current: { hasAnyData: current.hasAnyData, theme: current.theme, tasks: current.counts.tasks },
      ok: inspected.ok,
      okCounts: inspected.ok ? {
        tasks: inspected.info.counts.tasks,
        projects: inspected.info.counts.projects,
        cards: inspected.info.counts.cards,
        grades: inspected.info.counts.grades,
        lessons: inspected.info.counts.lessons,
        exams: inspected.info.counts.exams,
        themeLabel: inspected.info.themeLabel,
      } : null,
      wrongApp: { ok: wrongApp.ok, message: wrongApp.message },
      wrongKind: { ok: wrongKind.ok, message: wrongKind.message },
      foreign: { ok: foreign.ok, message: foreign.message },
      badJson: { ok: badJson.ok, message: badJson.message },
      emptyText: { ok: emptyText.ok, message: emptyText.message },
      legacy: { ok: legacy.ok, app: legacy.ok ? legacy.backup.app : '' },
      tooLarge: { ok: tooLarge.ok, message: tooLarge.message },
      noAppearance: { ok: noAppearance.ok, appearanceIncluded: noAppearance.ok ? noAppearance.info.appearanceIncluded : null },
      after: {
        tasks: afterStore.tasks.map((task) => task.title),
        projects: afterStore.projects.length,
        cards: afterStore.learning.cards.length,
        grades: afterStore.grades.length,
        exams: afterStore.learning.exams.length,
        topics: afterStore.learning.trainerTopics.length,
        timetableMon: afterStore.timetable.mon.length,
        notes: afterStore.notes.length,
        events: afterStore.events.length,
        reminderTime: afterSettings.reminders?.taskTime,
        appearance: afterAppearance,
      },
      afterInspectOk: afterInspect.ok,
      afterInspectTasks: afterInspect.ok ? afterInspect.info.counts.tasks : null,
      emptyCurrent,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());

  assert.equal(result.fileName, 'dayclear-sicherung-2026-12-24-1030.json');
  assert.equal(result.app, 'dayclear-public');
  assert.equal(result.kind, 'backup');
  assert.equal(result.version, 1);
  assert.equal(result.exportedAt, new Date(2026, 11, 24, 10, 30).toISOString());
  assert.deepEqual(result.appearance, { theme: 'light', reduceMotion: true, highContrast: false });
  assert.equal(result.reminderTime, '08:15');
  assert.deepEqual(result.counts, {
    tasks: 2,
    projects: 1,
    cards: 2,
    grades: 1,
    lessons: 2,
    exams: 1,
    subjects: 1,
    notes: 1,
    events: 1,
    dayClosures: 0,
    trainerAttempts: 0,
    simulations: 0,
    dailyPlanDays: 0,
    dailyPlanSubjects: 0,
  });
  assert.deepEqual(result.info, {
    appearanceIncluded: true,
    themeLabel: 'Hell',
    tasks: 2,
    projects: 1,
    cards: 2,
    grades: 1,
    lessons: 2,
    exams: 1,
    currentHasAnyData: true,
    currentTheme: 'Hell',
    currentTasks: 2,
  });
  assert.deepEqual(result.current, { hasAnyData: true, theme: 'Hell', tasks: 2 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.okCounts, {
    tasks: 2,
    projects: 1,
    cards: 2,
    grades: 1,
    lessons: 2,
    exams: 1,
    themeLabel: 'Hell',
  });

  assert.equal(result.wrongApp.ok, false);
  assert.match(result.wrongApp.message, /passt nicht zu Dayclear/);
  assert.equal(result.wrongKind.ok, false);
  assert.match(result.wrongKind.message, /passt nicht zu Dayclear/);
  assert.equal(result.foreign.ok, false);
  assert.match(result.foreign.message, /passt nicht zu Dayclear/);
  assert.equal(result.badJson.ok, false);
  assert.match(result.badJson.message, /kein gültiges JSON/);
  assert.equal(result.emptyText.ok, false);
  assert.match(result.emptyText.message, /kein gültiges JSON/);
  assert.equal(result.legacy.ok, true);
  assert.equal(result.legacy.app, 'dayclear-public');
  assert.equal(result.tooLarge.ok, false);
  assert.match(result.tooLarge.message, /zu groß/);
  assert.deepEqual(result.noAppearance, { ok: true, appearanceIncluded: false });

  assert.deepEqual(result.after, {
    tasks: ['Aufgabenblatt S. 42', 'Vokabeln wiederholen'],
    projects: 1,
    cards: 2,
    grades: 1,
    exams: 1,
    topics: 1,
    timetableMon: 1,
    notes: 1,
    events: 1,
    reminderTime: '08:15',
    appearance: { theme: 'light', reduceMotion: true, highContrast: false },
  });
  assert.equal(result.afterInspectOk, true);
  assert.equal(result.afterInspectTasks, 2);
  assert.equal(result.emptyCurrent.hasAnyData, false);
  assert.equal(result.emptyCurrent.counts.tasks, 0);
});

test('Runde 13: Sicherungskarte nutzt die öffentliche Vorschau mit Inhalt, Überschreiben und Warnung', () => {
  const section = read('app/src/settings/PublicBackupSection.jsx');
  for (const marker of [
    'data-public-backup',
    'data-backup-export',
    'data-backup-import',
    'data-backup-preview',
    'data-backup-inside',
    'data-backup-overwrite',
    'data-backup-current',
    'data-backup-restore-confirm',
    'data-backup-error',
    'data-backup-export-message',
    'Was in der Datei ist',
    'Was überschrieben wird',
    'Aktuell in diesem Browser:',
    'passt nicht zu Dayclear',
    'Sicherung einlesen und ersetzen',
    'Daten ersetzen und neu laden',
    'Danach lädt Dayclear neu',
    'buildPublicBackup',
    'inspectPublicBackup',
    'applyPublicBackup',
  ]) {
    assert.ok(section.includes(marker), `${marker} fehlt in PublicBackupSection.jsx`);
  }
  assert.ok(section.includes('includeSettings: false'), 'Datei-Fakten doppeln die Einstellungen nicht');
  const wrapper = read('app/src/settings/BackupSettingsSection.jsx');
  assert.ok(wrapper.includes("import PublicBackupSection from './PublicBackupSection.jsx'"));
  assert.ok(wrapper.includes('<PublicBackupSection'));
  assert.equal(wrapper.includes('/components/BackupSection.jsx'), false, 'keine alte private Sicherungskarte mehr');
  const settingsView = read('app/src/PublicSettingsView.jsx');
  const backupCall = /<BackupSettingsSection[\s\S]*?\/>/.exec(settingsView)?.[0] || '';
  assert.equal(backupCall.includes('learningSelected'), false, 'keine toten Props an die Sicherungskarte');
  assert.equal(backupCall.includes('showGrades'), false, 'keine toten Props an die Sicherungskarte');

  const css = read('app/src/public.css');
  for (const selector of [
    '.dc-backup-block {',
    '.dc-backup-overwrite {',
    '.dc-backup-overwrite__current {',
    '.dc-backup-facts {',
  ]) {
    assert.ok(css.includes(selector), `${selector} fehlt in public.css`);
  }
});
