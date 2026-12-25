import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const backup = await import('../../app/src/backupPublic.js');
const autoBackup = await import('../../app/src/autoBackup.js');
const book = await import('../../app/src/mistakeBook.js');
const lernplan = await import('../../app/src/lernplan.js');
const { STORAGE_KEY, createEmptyState } = await import('../../src/data/store.js');
const { SETTINGS_KEY } = await import('../../src/data/settings.js');
const { APPEARANCE_KEY } = await import('../../app/src/publicAppearance.js');
const {
  BACKUP_REMINDER_DAYS,
  backupStatusInfo,
  hasBackupWorthyData,
  loadBackupStatus,
  markAutoRestoreDone,
  markBackupDone,
} = await import('../../src/lib/backupStatus.js');

const NOW = new Date(2026, 11, 24, 10, 0, 0);
const local = (year, month, day, hour = 9, minute = 0) =>
  new Date(year, month - 1, day, hour, minute, 0, 0);
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  key(index) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

function task(id, title) {
  return {
    id,
    title,
    subject: 'Mathematik',
    dueDate: '2026-12-24',
    priority: 'normal',
    repeat: 'none',
    done: false,
  };
}

function attempt(id, title, completedAt, earnedPoints) {
  return {
    id,
    runId: id,
    subjectId: 'bank-mathematik',
    mode: 'single',
    title,
    topic: 'Ableitungen',
    prompt: 'Was ist die Ableitung von x²?',
    points: 6,
    answer: '2x',
    earnedPoints,
    completedAt,
    createdAt: completedAt,
  };
}

function seedAllData() {
  const state = createEmptyState(NOW);
  state.meta.onboardingDone = true;
  state.tasks = [task('t1', 'Mathe lernen')];
  state.projects = [{ id: 'p1', title: 'Referat', subject: 'Deutsch', dueDate: '2027-01-08' }];
  state.events = [{ id: 'e1', title: 'Klassenfahrt', date: '2027-02-01' }];
  state.notes = [{ id: 'n1', title: 'Formelsammlung', text: 'Ableitungen' }];
  state.grades = [{ id: 'g1', subject: 'Mathematik', grade: 2, date: '2026-12-01' }];
  state.learning.subjects = [{ id: 'bank-mathematik', name: 'Mathematik' }];
  state.learning.exams = [
    {
      id: 'exam-1',
      title: 'Klausur Mathematik',
      subjectId: 'bank-mathematik',
      date: '2027-01-10',
      type: 'klausur',
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    },
  ];
  state.learning.trainerAttempts = [
    attempt('a-practice', 'Übungsrunde Mathematik', '2026-12-20T12:00:00.000Z', 4),
    attempt('a-sim', 'Prüfungssimulation Mathematik · Klasse 10 · 45 Min.', '2026-12-21T12:00:00.000Z', 5),
  ];
  state.learning.trainerReviews = [
    {
      id: 'r1',
      subjectId: 'bank-mathematik',
      topic: 'Ableitungen',
      step: 1,
      nextDueDate: '2026-12-26',
      lastPct: 80,
    },
  ];

  const mistakeBook = book.normalizeMistakeBook({
    version: 1,
    entries: [
      {
        id: 'm1',
        source: 'trainer',
        subjectId: 'bank-mathematik',
        subjectName: 'Mathematik',
        topic: 'Ableitungen',
        prompt: 'Was ist die Ableitung von x²?',
        answer: '2x',
        type: 'open',
        wrongCount: 1,
        correctStreak: 0,
        settled: false,
        createdAt: '2026-12-20T12:00:00.000Z',
        lastWrongAt: '2026-12-20T12:00:00.000Z',
      },
    ],
    processed: ['sim-1'],
  });
  const dailyPlan = lernplan.normalizeDailyPlanSettings({
    examDate: '2027-01-10',
    examId: 'exam-1',
    examLabel: 'Klausur Mathematik',
    subjects: ['mathematik'],
    klasse: 10,
    done: {
      '2027-01-02': {
        completedAt: '2027-01-02T18:00:00.000Z',
        correct: 2,
        total: 3,
        entries: [
          {
            subjectKey: 'mathematik',
            thema: 'Ableitungen',
            count: 1,
            minutes: 5,
            kind: 'review',
            due: false,
          },
        ],
      },
    },
  });

  const storage = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify(state),
    [SETTINGS_KEY]: JSON.stringify({ reminders: { enabled: true, taskTime: '08:15' } }),
    [APPEARANCE_KEY]: JSON.stringify({
      theme: 'light',
      reduceMotion: true,
      highContrast: false,
    }),
    [book.MISTAKE_BOOK_KEY]: JSON.stringify(mistakeBook),
    [lernplan.DAILY_PLAN_STORAGE_KEY]: JSON.stringify(dailyPlan),
  });
  return { storage, state, mistakeBook, dailyPlan };
}

function memoryAdapter(initial = []) {
  let entries = clone(initial);
  let reads = 0;
  let writes = 0;
  return {
    entries: () => clone(entries),
    reads: () => reads,
    writes: () => writes,
    async readAll() {
      reads += 1;
      return clone(entries);
    },
    async writeAll(next) {
      writes += 1;
      entries = clone(next);
    },
    async clear() {
      entries = [];
    },
  };
}

test('Runde 34: Alles sichern enthält alle Bereiche und Wiederherstellen bringt sie zurück', () => {
  const { storage } = seedAllData();
  const built = backup.buildPublicBackup({ storage, now: NOW });
  const text = JSON.stringify(built, null, 2);

  assert.equal(built.app, 'dayclear-public');
  assert.equal(built.kind, 'backup');
  assert.equal(built.data.store.tasks[0].title, 'Mathe lernen');
  assert.equal(built.data.store.learning.exams[0].title, 'Klausur Mathematik');
  assert.equal(built.data.store.learning.trainerAttempts.length, 2, 'Übungsergebnisse');
  assert.ok(
    built.data.store.learning.trainerAttempts.some((entry) =>
      entry.title.startsWith('Prüfungssimulation'),
    ),
    'Simulationsergebnisse',
  );
  assert.equal(built.data.mistakeBook.entries.length, 1, 'Fehlerheft');
  assert.equal(built.data.dailyPlan.examDate, '2027-01-10', 'Lernplan');
  assert.equal(Object.keys(built.data.dailyPlan.done).length, 1);
  assert.equal(built.data.settings.reminders.taskTime, '08:15', 'Einstellungen');
  assert.equal(built.data.appearance.theme, 'light', 'Darstellung');
  assert.equal(text.includes('KI-Schlüssel'), false);
  assert.equal(JSON.stringify(built).includes('gemini'), false);

  const inspected = backup.inspectPublicBackup(text, { storage, now: NOW });
  assert.equal(inspected.ok, true);
  assert.equal(inspected.info.mistakeBookIncluded, true);
  assert.equal(inspected.info.dailyPlanIncluded, true);
  assert.equal(inspected.info.appearanceIncluded, true);
  assert.equal(inspected.info.counts.tasks, 1);
  assert.equal(inspected.info.counts.exams, 1);
  assert.equal(inspected.info.counts.trainerAttempts, 2);
  assert.equal(inspected.info.counts.simulations, 1);
  assert.equal(inspected.info.counts.dailyPlanDays, 1);
  assert.equal(inspected.info.counts.dailyPlanSubjects, 1);
  assert.equal(inspected.info.dailyPlanExamDate, '2027-01-10');

  const target = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      ...createEmptyState(NOW),
      meta: { ...createEmptyState(NOW).meta, onboardingDone: true },
    }),
    [SETTINGS_KEY]: JSON.stringify({ reminders: { enabled: false, taskTime: '06:00' } }),
    [APPEARANCE_KEY]: JSON.stringify({ theme: 'dark', reduceMotion: false, highContrast: true }),
    [book.MISTAKE_BOOK_KEY]: JSON.stringify(book.emptyMistakeBook()),
    [lernplan.DAILY_PLAN_STORAGE_KEY]: JSON.stringify(
      lernplan.normalizeDailyPlanSettings({ examDate: '2027-03-01', subjects: ['deutsch'] }),
    ),
  });
  backup.applyPublicBackup(inspected.backup, { storage: target });

  const restoredState = JSON.parse(target.getItem(STORAGE_KEY));
  assert.equal(restoredState.tasks[0].title, 'Mathe lernen');
  assert.equal(restoredState.projects.length, 1);
  assert.equal(restoredState.events.length, 1);
  assert.equal(restoredState.notes.length, 1);
  assert.equal(restoredState.grades.length, 1);
  assert.equal(restoredState.learning.exams[0].title, 'Klausur Mathematik');
  assert.equal(restoredState.learning.trainerAttempts.length, 2);
  assert.equal(restoredState.learning.trainerReviews.length, 1);
  assert.equal(book.loadMistakeBook(target).entries.length, 1);
  assert.equal(book.loadMistakeBook(target).processed[0], 'sim-1');
  const restoredPlan = lernplan.loadDailyPlan(target);
  assert.equal(restoredPlan.examDate, '2027-01-10');
  assert.equal(restoredPlan.subjects[0], 'mathematik');
  assert.equal(Object.keys(restoredPlan.done).length, 1);
  assert.equal(JSON.parse(target.getItem(SETTINGS_KEY)).reminders.taskTime, '08:15');
  assert.equal(JSON.parse(target.getItem(APPEARANCE_KEY)).theme, 'light');
  assert.equal(JSON.parse(target.getItem(APPEARANCE_KEY)).reduceMotion, true);

  // Ältere Sicherungen ohne Lernplan bleiben lesbar und leeren den Plan sauber.
  const oldBackup = JSON.parse(text);
  delete oldBackup.data.dailyPlan;
  const oldInspected = backup.inspectPublicBackup(JSON.stringify(oldBackup), { storage, now: NOW });
  assert.equal(oldInspected.ok, true);
  assert.equal(oldInspected.info.dailyPlanIncluded, false);
  const oldTarget = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify(createEmptyState(NOW)),
    [lernplan.DAILY_PLAN_STORAGE_KEY]: JSON.stringify(
      lernplan.normalizeDailyPlanSettings({ examDate: '2027-03-01', subjects: ['deutsch'] }),
    ),
  });
  backup.applyPublicBackup(oldInspected.backup, { storage: oldTarget });
  assert.equal(lernplan.loadDailyPlan(oldTarget).examDate, '');
});

test('Runde 34: Ungültige Sicherungsdatei meldet ruhig und zerstört nichts', () => {
  const { storage } = seedAllData();
  const before = storage.getItem(STORAGE_KEY);
  const beforeBook = storage.getItem(book.MISTAKE_BOOK_KEY);
  const beforePlan = storage.getItem(lernplan.DAILY_PLAN_STORAGE_KEY);

  for (const [text, pattern] of [
    ['{kaputt', /kein gültiges JSON/],
    ['', /kein gültiges JSON/],
    [JSON.stringify({ app: 'dayclear-public', kind: 'sync', version: 1 }), /passt nicht zu Dayclear/],
    [JSON.stringify({ name: 'Fremd', items: [1, 2, 3] }), /passt nicht zu Dayclear/],
    ['x'.repeat(backup.PUBLIC_BACKUP_MAX_BYTES + 1), /zu groß/],
  ]) {
    const result = backup.inspectPublicBackup(text, { storage, now: NOW });
    assert.equal(result.ok, false);
    assert.match(result.message, pattern);
  }
  assert.equal(storage.getItem(STORAGE_KEY), before, 'Store bleibt unverändert');
  assert.equal(storage.getItem(book.MISTAKE_BOOK_KEY), beforeBook, 'Fehlerheft bleibt unverändert');
  assert.equal(storage.getItem(lernplan.DAILY_PLAN_STORAGE_KEY), beforePlan, 'Lernplan bleibt unverändert');

  const section = read('app/src/settings/PublicBackupSection.jsx');
  for (const marker of [
    'Alles sichern',
    'Sicherung einlesen',
    'Sicherung einlesen und ersetzen',
    'Was in der Datei ist',
    'Was überschrieben wird',
    'Aktuell in diesem Browser:',
    'Übungsergebnisse',
    'Simulationsergebnisse',
    'Lernplan',
    'Cloud, die du selbst wählst',
    'kein Konto',
    'keine Übertragung an uns',
    'data-backup-preview',
    'data-backup-restore-confirm',
  ]) {
    assert.ok(section.includes(marker), `${marker} fehlt in PublicBackupSection.jsx`);
  }
});

test('Runde 34: Automatische Sicherung hält vor Änderungen die letzten drei Stände', async () => {
  assert.equal(autoBackup.AUTO_BACKUP_LIMIT, 3);
  assert.equal(autoBackup.AUTO_BACKUP_BEFORE_CHANGE_MIN_MS, 15000);

  const adapter = memoryAdapter();
  const storage = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      ...createEmptyState(NOW),
      meta: { ...createEmptyState(NOW).meta, onboardingDone: true },
      tasks: [task('t1', 'Stand 0')],
    }),
  });
  const setTitle = (title) => {
    const state = JSON.parse(storage.getItem(STORAGE_KEY));
    state.tasks = [task('t1', title)];
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  };
  const start = local(2026, 12, 24, 10, 0, 0).getTime();
  let made = 0;
  for (let step = 0; step < 4; step += 1) {
    setTitle(`Stand ${step}`);
    const result = await autoBackup.saveBeforeChangeAutoBackup({
      adapter,
      storage,
      now: new Date(start + step * 20000),
      minIntervalMs: 0,
    });
    made += 1;
    assert.equal(result.status, 'created');
    assert.equal(result.count, Math.min(made, 3));
  }
  assert.equal(adapter.entries().length, 3, 'nur drei Stände bleiben erhalten');
  const entries = adapter.entries();
  assert.deepEqual(
    entries.map((entry) => entry.backup.data.store.tasks[0].title),
    ['Stand 3', 'Stand 2', 'Stand 1'],
  );
  assert.ok(entries.every((entry) => entry.kind === 'before-change'));
  assert.ok(entries.every((entry) => autoBackup.autoBackupKindLabel(entry.kind) === 'vor einer Änderung'));
  assert.match(autoBackup.formatAutoBackupFullTime(entries[0].createdAt), /^24\.12\.2026, \d{2}:\d{2} Uhr$/);

  const info = await autoBackup.loadAutoBackupInfo({ adapter, now: new Date(start + 90000) });
  assert.equal(info.count, 3);
  assert.equal(info.entries.length, 3);
  assert.deepEqual(
    info.entries.map((entry) => entry.createdAt),
    entries.map((entry) => entry.createdAt),
    'Liste trägt Datum und Uhrzeit der Stände',
  );
  assert.ok(!('backup' in info.entries[0]), 'Die Liste liefert nur Datum, Uhrzeit und Art');

  // Aktuellen Stand verändern und den letzten gesicherten Stand wiederherstellen.
  setTitle('Kaputt');
  const restored = await autoBackup.restoreLatestAutoBackup({
    adapter,
    storage,
    now: new Date(start + 100000),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.restored.kind, 'before-change');
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).tasks[0].title, 'Stand 3');
  const afterRestore = adapter.entries();
  assert.equal(afterRestore.length, 3);
  assert.equal(afterRestore[0].kind, 'before-restore');
  assert.equal(afterRestore[0].backup.data.store.tasks[0].title, 'Kaputt');

  // Drosselung: häufige Änderungen schreiben nicht ständig.
  const throttledAdapter = memoryAdapter();
  const throttledStorage = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      ...createEmptyState(NOW),
      meta: { ...createEmptyState(NOW).meta, onboardingDone: true },
      tasks: [task('t1', 'A')],
    }),
  });
  const t0 = local(2026, 12, 24, 11, 0, 0);
  const first = await autoBackup.saveBeforeChangeAutoBackup({
    adapter: throttledAdapter,
    storage: throttledStorage,
    now: t0,
  });
  assert.equal(first.status, 'created');
  const duplicate = await autoBackup.saveBeforeChangeAutoBackup({
    adapter: throttledAdapter,
    storage: throttledStorage,
    now: new Date(t0.getTime() + 5000),
  });
  assert.equal(duplicate.status, 'skipped', 'gleicher Stand wird nicht doppelt geschrieben');
  const changedState = JSON.parse(throttledStorage.getItem(STORAGE_KEY));
  changedState.tasks = [task('t1', 'B')];
  throttledStorage.setItem(STORAGE_KEY, JSON.stringify(changedState));
  const tooSoon = await autoBackup.saveBeforeChangeAutoBackup({
    adapter: throttledAdapter,
    storage: throttledStorage,
    now: new Date(t0.getTime() + 6000),
  });
  assert.equal(tooSoon.status, 'skipped', 'innerhalb der Drosselzeit wird nicht geschrieben');
  assert.equal(throttledAdapter.writes(), 1);
  assert.equal(throttledAdapter.entries().length, 1);
});

test('Runde 34: Vor manuellem Wiederherstellen bleibt der vorherige Stand als Sicherung', async () => {
  const { storage } = seedAllData();
  const built = backup.buildPublicBackup({ storage, now: NOW });
  const inspected = backup.inspectPublicBackup(JSON.stringify(built), { storage, now: NOW });
  assert.equal(inspected.ok, true);

  const current = JSON.parse(storage.getItem(STORAGE_KEY));
  current.tasks = [task('t-new', 'Stand vor dem Datei-Einlesen')];
  storage.setItem(STORAGE_KEY, JSON.stringify(current));

  const adapter = memoryAdapter();
  const safety = await autoBackup.saveBeforeRestoreAutoBackup({ adapter, storage, now: NOW });
  assert.equal(safety.ok, true);
  assert.equal(safety.status, 'created');
  assert.equal(safety.latestKind, 'before-restore');
  assert.equal(adapter.entries()[0].kind, 'before-restore');
  assert.equal(
    adapter.entries()[0].backup.data.store.tasks[0].title,
    'Stand vor dem Datei-Einlesen',
  );

  backup.applyPublicBackup(inspected.backup, { storage });
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).tasks[0].title, 'Mathe lernen');
  const undo = await autoBackup.restoreLatestAutoBackup({
    adapter,
    storage,
    now: new Date(NOW.getTime() + 60000),
  });
  assert.equal(undo.ok, true);
  assert.equal(
    JSON.parse(storage.getItem(STORAGE_KEY)).tasks[0].title,
    'Stand vor dem Datei-Einlesen',
    'Ein falsch gewähltes File lässt sich über den letzten Stand zurückholen',
  );

  const section = read('app/src/settings/PublicBackupSection.jsx');
  assert.ok(section.includes('saveBeforeRestoreAutoBackup'));
  assert.ok(section.includes('BACKUP_TOO_LARGE_FOR_RESTORE'));
  const autoSection = read('app/src/AutoBackupSection.jsx');
  assert.ok(autoSection.includes('markAutoRestoreDone'));
  assert.equal(autoSection.includes('markRestoreDone'), false);
  assert.ok(autoSection.includes("STORAGE_KEYS.backupRestored, 'auto'"));
  const app = read('app/src/App.jsx');
  assert.ok(app.includes("restored === 'auto'"));
  const notices = read('app/src/app/AppNotices.jsx');
  assert.ok(notices.includes("restoreNotice === 'auto'"));
  assert.ok(notices.includes('nicht aus einer Datei'));
});

test('Runde 34: Ruhige Erinnerung erst nach 14 Tagen und nur an einer Stelle', () => {
  assert.equal(BACKUP_REMINDER_DAYS, 14);
  const storage = new MemoryStorage();
  const day0 = local(2026, 12, 22, 10, 0);
  markBackupDone(day0, storage);
  const day13 = local(2027, 1, 4, 10, 0);
  let info = backupStatusInfo(loadBackupStatus(storage), day13);
  assert.equal(info.days, 13);
  assert.equal(info.due, false);
  assert.equal(info.reminder, '');
  const day14 = local(2027, 1, 5, 10, 0);
  info = backupStatusInfo(loadBackupStatus(storage), day14);
  assert.equal(info.days, 14);
  assert.equal(info.due, true);
  assert.equal(info.label, 'Letzte Sicherung: vor 14 Tagen');
  assert.match(info.reminder, /14 Tage her/);

  // Ein Stand vom Gerät wiederherzustellen ist keine Datei-Sicherung.
  const afterAutoRestore = markAutoRestoreDone(day14, storage);
  assert.equal(afterAutoRestore.lastBackupAt, day0.toISOString());
  assert.equal(afterAutoRestore.lastRestoreAt, day14.toISOString());
  info = backupStatusInfo(afterAutoRestore, day14);
  assert.equal(info.due, true);
  const fresh = new MemoryStorage();
  const freshAfterAuto = markAutoRestoreDone(day14, fresh);
  assert.equal(freshAfterAuto.lastBackupAt, null);
  assert.equal(freshAfterAuto.lastRestoreAt, day14.toISOString());

  // Auch Daten nur im Fehlerheft oder Lernplan lösen die Erinnerung aus.
  const emptyState = createEmptyState(NOW);
  assert.equal(hasBackupWorthyData(emptyState, new MemoryStorage()), false);
  assert.equal(
    hasBackupWorthyData(
      emptyState,
      new MemoryStorage({ [book.MISTAKE_BOOK_KEY]: JSON.stringify({ entries: [{ id: 'm1' }] }) }),
    ),
    true,
  );
  assert.equal(
    hasBackupWorthyData(
      emptyState,
      new MemoryStorage({
        [lernplan.DAILY_PLAN_STORAGE_KEY]: JSON.stringify({ examDate: '2027-01-10', subjects: [] }),
      }),
    ),
    true,
  );

  const notices = read('app/src/app/AppNotices.jsx');
  assert.equal((notices.match(/notice-banner--backup/g) || []).length, 1, 'nur ein Hinweis');
  assert.ok(notices.includes('showBackupReminder'));
  assert.ok(notices.includes('Zur Sicherung'));
  const app = read('app/src/App.jsx');
  assert.match(app, /view === 'today'/);
  assert.match(app, /backupInfo\.due/);
  assert.match(app, /hasBackupWorthyData\(state\)/);
  assert.equal(
    (app.match(/showBackupReminder=\{showBackupReminder\}/g) || []).length,
    1,
    'nur einmal an die Hinweisfläche übergeben',
  );
});

test('Runde 34: Startbildschirm, Manifest, Icons und ruhiger Hinweis je Gerät', () => {
  const vite = read('app/vite.config.js');
  for (const marker of [
    "name: 'Dayclear – Schule einfach im Griff'",
    "short_name: 'Dayclear'",
    "display: 'standalone'",
    "display_override: ['standalone']",
    "background_color: '#060708'",
    "theme_color: '#060708'",
    'dayclear-icon-192.png',
    'dayclear-icon-512.png',
    'dayclear-icon-1024.png',
    'dayclear-icon-maskable-512.png',
  ]) {
    assert.ok(vite.includes(marker), `${marker} fehlt in vite.config.js`);
  }
  const html = read('app/index.html');
  for (const marker of [
    'name="viewport"',
    'viewport-fit=cover',
    'name="theme-color" content="#060708"',
    'name="mobile-web-app-capable" content="yes"',
    'name="apple-mobile-web-app-capable" content="yes"',
    'name="apple-mobile-web-app-status-bar-style" content="black-translucent"',
    'name="apple-mobile-web-app-title" content="Dayclear"',
    'rel="apple-touch-icon" sizes="180x180"',
    'dayclear-icon-180.png',
  ]) {
    assert.ok(html.includes(marker), `${marker} fehlt in index.html`);
  }

  const icons = [
    ['dayclear-icon-180.png', 180],
    ['dayclear-icon-192.png', 192],
    ['dayclear-icon-512.png', 512],
    ['dayclear-icon-1024.png', 1024],
    ['dayclear-icon-maskable-512.png', 512],
  ];
  for (const [file, size] of icons) {
    const iconPath = path.join(root, 'app/public/icons', file);
    assert.ok(existsSync(iconPath), `${file} fehlt`);
    const bytes = readFileSync(iconPath);
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG', `${file} ist ein PNG`);
    assert.equal(bytes.readUInt32BE(16), size, `${file} hat ${size} px Breite`);
    assert.equal(bytes.readUInt32BE(20), size, `${file} hat ${size} px Höhe`);
  }

  const install = read('src/components/InstallCard.jsx');
  for (const marker of [
    "IS_PUBLIC_APP ? 'Dayclear' : 'Tagesklar'",
    '{appName} als App auf dem Handy',
    'aufs iPhone',
    'auf das Android-Handy'.replace('auf das ', 'aufs '),
    'Safari öffnen',
    'Chrome öffnen',
    'Zum Home-Bildschirm',
    'App installieren',
    'Vollbild ohne',
    'Adressleiste',
    'auch ohne Netz',
    'canInstall',
    'onInstall',
  ]) {
    assert.ok(install.includes(marker), `${marker} fehlt in InstallCard.jsx`);
  }
  assert.ok(!install.includes('Tagesklar in Safari'), 'öffentlicher Hinweis nennt Dayclear');

  const polish = read('app/src/publicPolish.css');
  assert.match(polish, /display-mode:\s*standalone/);
  assert.match(polish, /safe-area-inset-top/);
  const autoSection = read('app/src/AutoBackupSection.jsx');
  for (const marker of [
    'Letzten Stand wiederherstellen',
    'data-auto-backup-list',
    'data-auto-backup-entry',
    'formatAutoBackupFullTime',
    'autoBackupKindLabel',
    'AUTO_BACKUP_LIMIT',
    'kein Konto',
    'keine Übertragung an uns',
  ]) {
    assert.ok(autoSection.includes(marker), `${marker} fehlt in AutoBackupSection.jsx`);
  }
  const hook = read('app/src/app/useAutoBackup.js');
  for (const marker of [
    'BEFORE_DATA_WRITE_EVENT',
    'saveBeforeChangeAutoBackup',
    'BEFORE_CHANGE_MIN_INTERVAL_MS',
    'runDailyAutoBackup({ storage: window.localStorage })',
    'captureLocalStorage',
  ]) {
    assert.ok(hook.includes(marker), `${marker} fehlt in useAutoBackup.js`);
  }
  const publicStore = read('app/src/app/publicStore.js');
  assert.ok(publicStore.includes('notifyBeforeDataWrite()'));
  assert.ok(read('app/src/lernplan.js').includes('notifyBeforeDataWrite()'));
  assert.ok(read('app/src/mistakeBook.js').includes('notifyBeforeDataWrite()'));
  assert.ok(read('app/src/publicAppearance.js').includes('notifyBeforeDataWrite()'));
  assert.ok(read('src/data/settings.js').includes('notifyBeforeDataWrite()'));
});
