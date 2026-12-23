import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  cleanPublicFileName,
  containsSecretData,
  inspectJson,
  parsePublicJson,
  publicErrorMessage,
} from '../../src/lib/publicInput.js';
import {
  INTRO_STORAGE_KEY,
  PUBLIC_LEGACY_KEYS,
  buildStorageKeys,
  migrateDayclearStorage,
} from '../../src/lib/appVariant.js';
import { createEmptyState } from '../../src/data/sampleData.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  COMMON_SUBJECTS,
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
  buildPublicSetupChanges,
  normalizePublicProfileFields,
  withPublicProfile,
} from '../../app/src/publicSetup.js';
import {
  LEGACY_MODULES,
  MODULE_CATALOG,
  ROLE_PRESETS,
  ROLES,
  formatModuleList,
  hasLearningModules,
  hasSchoolContent,
  moveModule,
  navOrder,
  normalizeModules,
  normalizeRole,
  resolveNavigation,
  resolvePublicAccess,
  rolePreset,
  toggleModule,
} from '../../app/src/modules.js';

test('Öffentliche App: alle Speicher-Schlüssel sind von der privaten App getrennt', () => {
  const privateKeys = buildStorageKeys('private');
  const publicKeys = buildStorageKeys('public');

  assert.equal(privateKeys.store, 'tagesklar.store.v1');
  assert.equal(privateKeys.settings, 'tagesklar.settings.v1');
  assert.equal(privateKeys.backupStatus, 'tagesklar.backup-status.v1');
  assert.equal(privateKeys.timer, 'tagesklar.timer.v1');
  assert.equal(privateKeys.reminderLog, 'tagesklar.reminders.v1');
  assert.equal(privateKeys.browserAi, 'tagesklar.ai.browser.v1');
  assert.equal(privateKeys.backupRestored, 'tagesklar.backup.restored');
  assert.equal(privateKeys.learnFilesDb, 'tagesklar-learn-files');
  assert.equal(privateKeys.backupApp, 'tagesklar');

  assert.equal(publicKeys.prefix, 'dayclear.');
  assert.equal(publicKeys.store, 'dayclear.store.v1');
  assert.equal(publicKeys.settings, 'dayclear.settings.v1');
  assert.equal(publicKeys.backupStatus, 'dayclear.backup-status.v1');
  assert.equal(publicKeys.timer, 'dayclear.timer.v1');
  assert.equal(publicKeys.reminderLog, 'dayclear.reminders.v1');
  assert.equal(publicKeys.browserAi, 'dayclear.ai.browser.v1');
  assert.equal(publicKeys.backupRestored, 'dayclear.backup.restored');
  assert.equal(publicKeys.learnFilesDb, 'dayclear.learn-files');
  const publicValues = [
    publicKeys.prefix,
    publicKeys.store,
    publicKeys.settings,
    publicKeys.backupStatus,
    publicKeys.timer,
    publicKeys.reminderLog,
    publicKeys.browserAi,
    publicKeys.backupRestored,
    publicKeys.learnFilesDb,
  ];
  for (const value of publicValues) {
    assert.ok(value.startsWith('dayclear.'), `${value} nutzt das öffentliche Präfix`);
  }
  assert.equal(publicKeys.backupApp, 'dayclear-public');
  const privateValues = new Set([
    privateKeys.store,
    privateKeys.settings,
    privateKeys.backupStatus,
    privateKeys.timer,
    privateKeys.reminderLog,
    privateKeys.browserAi,
    privateKeys.backupRestored,
    privateKeys.learnFilesDb,
    privateKeys.backupApp,
  ]);
  for (const value of publicValues) {
    assert.equal(privateValues.has(value), false, `${value} ist nicht privat belegt`);
  }
  assert.notEqual(privateKeys.backupApp, publicKeys.backupApp);
});

test('Öffentliche Einrichtung: Klasse 5 bis 13, optionale Angaben und Abschlussarten', () => {
  assert.deepEqual(PUBLIC_GRADES, ['5', '6', '7', '8', '9', '10', '11', '12', '13']);
  assert.equal(PUBLIC_STATES.length, 16);
  assert.ok(PUBLIC_STATES.includes('Nordrhein-Westfalen'));
  assert.ok(PUBLIC_SCHOOL_TYPES.includes('Gymnasium'));
  assert.ok(PUBLIC_SCHOOL_TYPES.includes('Realschule'));
  const graduationLabels = PUBLIC_GRADUATIONS.map((entry) => entry.label);
  assert.ok(graduationLabels.includes('Hauptschulabschluss'));
  assert.ok(graduationLabels.includes('Realschule'));
  assert.ok(graduationLabels.includes('Abitur'));
  assert.ok(COMMON_SUBJECTS.some((entry) => entry.name === 'Mathematik'));
  assert.ok(COMMON_SUBJECTS.length >= 12);

  assert.deepEqual(
    normalizePublicProfileFields({
      grade: '7',
      schoolState: 'Hessen',
      schoolType: 'Realschule',
      graduation: 'realschule',
    }),
    {
      grade: '7',
      schoolState: 'Hessen',
      schoolType: 'Realschule',
      graduation: 'realschule',
      examDay: { checklists: {}, closures: [] },
    },
  );
  assert.deepEqual(normalizePublicProfileFields({ grade: '4', graduation: 'phd' }), {
    grade: '',
    schoolState: '',
    schoolType: '',
    graduation: '',
    examDay: { checklists: {}, closures: [] },
  });
});

test('Öffentliche Einrichtung: freie Fächer und beliebig viele Prüfungstermine', () => {
  const empty = withPublicProfile(createEmptyState(new Date(2026, 11, 22, 10)));
  assert.deepEqual(empty.learning.subjects, []);
  assert.deepEqual(empty.learning.exams, []);
  assert.equal(empty.meta.sampleData, false);
  assert.equal(empty.meta.grade, '');

  const examRows = Array.from({ length: 14 }, (_, index) => ({
    subject: index % 2 === 0 ? 'Mathematik' : 'Darstellen und Gestalten',
    date: `2027-0${(index % 6) + 2}-${String((index % 20) + 1).padStart(2, '0')}`,
    type: index === 0 ? 'abschlusspruefung' : 'klassenarbeit',
  }));
  let counter = 0;
  const makeId = (prefix) => `${prefix}-${++counter}`;
  const now = new Date(2026, 11, 22, 10);
  const existing = createEmptyState(now);
  existing.learning = normalizeLearning({
    subjects: [
      {
        id: 'subject-existing',
        name: 'Mathematik',
        color: 'blue',
        icon: 'calculator',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ],
    exams: [
      {
        id: 'exam-existing',
        title: 'Klassenarbeit Mathematik',
        subjectId: 'subject-existing',
        date: '2027-01-12',
        type: 'klassenarbeit',
        note: '',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ],
  });

  const changes = buildPublicSetupChanges(
    existing,
    {
      name: 'Alex',
      grade: '7',
      schoolState: 'Hessen',
      schoolType: 'Realschule',
      graduation: 'realschule',
      subjectNames: ['Mathematik', 'Französisch', 'Darstellen und Gestalten'],
      exams: examRows,
    },
    { now, makeId },
  );

  assert.equal(changes.meta.ownerName, 'Alex');
  assert.equal(changes.meta.onboardingDone, true);
  assert.equal(changes.meta.grade, '7');
  assert.equal(changes.meta.schoolState, 'Hessen');
  assert.equal(changes.meta.schoolType, 'Realschule');
  assert.equal(changes.meta.graduation, 'realschule');
  assert.equal(changes.learning.subjects.length, 3);
  assert.equal(changes.learning.subjects[0].id, 'subject-existing');
  assert.ok(changes.learning.subjects.some((subject) => subject.name === 'Französisch'));
  assert.ok(changes.learning.subjects.some((subject) => subject.name === 'Darstellen und Gestalten'));
  assert.equal(changes.learning.exams.length, 15);
  assert.equal(changes.learning.exams[0].id, 'exam-existing');
  assert.equal(changes.learning.exams[1].title, 'Abschlussprüfung Mathematik');
  assert.equal(changes.learning.exams[1].type, 'abschlusspruefung');
  assert.equal(changes.learning.exams[2].title, 'Prüfung Darstellen und Gestalten');
  assert.equal(changes.learning.exams[2].type, 'klassenarbeit');
  assert.equal(changes.learning.exams[2].subjectId, changes.learning.subjects[2].id);
});

test('Öffentliche Einrichtung: leere oder ungültige Prüfungszeilen werden übersprungen', () => {
  const now = new Date(2026, 11, 22, 10);
  const state = createEmptyState(now);
  const changes = buildPublicSetupChanges(
    state,
    {
      name: '   ',
      grade: '13',
      subjectNames: ['Biologie', 'Biologie'],
      exams: [
        { subject: '', date: '', type: 'klassenarbeit' },
        { subject: 'Biologie', date: '2027-02-30', type: 'test' },
        { subject: 'Biologie', date: '2027-03-04', type: 'unbekannt' },
      ],
    },
    { now },
  );
  assert.equal(changes.meta.ownerName, '');
  assert.equal(changes.meta.grade, '13');
  assert.equal(changes.learning.subjects.length, 1);
  assert.equal(changes.learning.exams.length, 1);
  assert.equal(changes.learning.exams[0].title, 'Prüfung Biologie');
  assert.equal(changes.learning.exams[0].type, 'klassenarbeit');
});

test('Öffentliche App: eigenes Sicherungsformat getrennt von privat', () => {
  const privateKeys = buildStorageKeys('private');
  const publicKeys = buildStorageKeys('public');
  assert.equal(privateKeys.backupApp, 'tagesklar');
  assert.equal(publicKeys.backupApp, 'dayclear-public');
  assert.equal(PUBLIC_LEGACY_KEYS.backupApp, 'tagesklar-public');
  assert.notEqual(privateKeys.backupApp, publicKeys.backupApp);
});

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries([...map.entries()].sort()),
  };
}

test('Dayclear: alte öffentliche Daten werden verlustfrei migriert, private bleiben unberührt', () => {
  const storeValue = JSON.stringify({ meta: { ownerName: 'Alex', onboardingDone: true } });
  const settingsValue = JSON.stringify({ reminders: { enabled: true } });
  const storage = createMemoryStorage({
    'tagesklar.store.v1': 'private-store',
    'tagesklar.settings.v1': 'private-settings',
    'tagesklar.public.store.v1': storeValue,
    'tagesklar.public.settings.v1': settingsValue,
    'tagesklar.public.reminders.v1': '["2026-12-22"]',
    'tagesklar-learn-files': 'private-db-marker',
  });

  const result = migrateDayclearStorage(storage);
  assert.equal(result.hadLegacy, true);
  assert.deepEqual(result.migrated.sort(), [
    'dayclear.reminders.v1',
    'dayclear.settings.v1',
    'dayclear.store.v1',
  ]);
  const dump = storage.dump();
  assert.equal(dump['dayclear.store.v1'], storeValue);
  assert.equal(dump['dayclear.settings.v1'], settingsValue);
  assert.equal(dump['dayclear.reminders.v1'], '["2026-12-22"]');
  assert.equal(dump[INTRO_STORAGE_KEY], '1');
  assert.equal(dump['tagesklar.store.v1'], 'private-store');
  assert.equal(dump['tagesklar.settings.v1'], 'private-settings');
  assert.equal(dump['tagesklar-learn-files'], 'private-db-marker');
  assert.equal('tagesklar.public.store.v1' in dump, false);
  assert.equal('tagesklar.public.settings.v1' in dump, false);
  assert.equal('tagesklar.public.reminders.v1' in dump, false);

  const second = migrateDayclearStorage(storage);
  assert.equal(second.hadLegacy, false);
  assert.deepEqual(second.migrated, []);
});

test('Dayclear: vorhandene neue Daten schlagen alte öffentliche Werte nicht', () => {
  const storage = createMemoryStorage({
    'tagesklar.public.store.v1': 'old',
    'tagesklar.public.timer.v1': '{"remaining":600}',
    'dayclear.store.v1': 'new',
  });
  const result = migrateDayclearStorage(storage);
  const dump = storage.dump();
  assert.equal(dump['dayclear.store.v1'], 'new');
  assert.equal(dump['dayclear.timer.v1'], '{"remaining":600}');
  assert.equal(dump[INTRO_STORAGE_KEY], '1');
  assert.equal('tagesklar.public.store.v1' in dump, false);
  assert.deepEqual(result.migrated, ['dayclear.timer.v1']);
});

test('Dayclear: neue Nutzer ohne Altbestand sehen die Einführung', () => {
  const storage = createMemoryStorage({ 'tagesklar.store.v1': 'privat' });
  const result = migrateDayclearStorage(storage);
  assert.equal(result.hadLegacy, false);
  assert.equal(storage.getItem(INTRO_STORAGE_KEY), null);
  assert.equal(storage.getItem('tagesklar.store.v1'), 'privat');
});

test('Dayclear: öffentlicher Build sichert unter Dayclear-Namen und liest alte öffentliche Sicherungen', () => {
  const root = process.cwd();
  const backupUrl = pathToFileURL(path.join(root, 'src/lib/backup.js')).href;
  const dataUrl = pathToFileURL(path.join(root, 'src/data/sampleData.js')).href;
  const variantUrl = pathToFileURL(path.join(root, 'src/lib/appVariant.js')).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const b = await import(${JSON.stringify(backupUrl)});
    const d = await import(${JSON.stringify(dataUrl)});
    const a = await import(${JSON.stringify(variantUrl)});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    const legacy = {
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      exportedAt: '2026-12-22T10:00:00.000Z',
      data: { store: empty, settings: {}, reminderLog: [], timer: null },
      server: {},
    };
    let parsed = null;
    let privateRejected = false;
    try {
      parsed = b.validateBackup(legacy);
    } catch (error) {
      parsed = { error: String(error) };
    }
    try {
      b.validateBackup({ ...legacy, app: 'tagesklar' });
    } catch {
      privateRejected = true;
    }
    console.log(JSON.stringify({
      backupApp: b.BACKUP_APP,
      legacyApps: b.LEGACY_BACKUP_APPS,
      fileName: b.backupFileName({ now: new Date(2026, 11, 22, 14, 5) }),
      keyPrefix: a.STORAGE_KEYS.prefix,
      parsedApp: parsed?.app,
      parsedError: parsed?.error,
      privateRejected,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.backupApp, 'dayclear-public');
  assert.deepEqual(result.legacyApps, ['tagesklar-public']);
  assert.equal(result.fileName, 'dayclear-sicherung-2026-12-22-1405.json');
  assert.equal(result.keyPrefix, 'dayclear.');
  assert.equal(result.parsedApp, 'dayclear-public');
  assert.equal(result.parsedError, undefined);
  assert.equal(result.privateRejected, true);
});

test('Dayclear: strenge CSP im HTML, keine Inline-Skripte, kein HTML-Sink', () => {
  const root = process.cwd();
  const html = readFileSync(path.join(root, 'app/index.html'), 'utf8');
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
  assert.ok(csp, 'CSP meta tag fehlt');
  const policy = csp[1];
  assert.equal(
    policy,
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://generativelanguage.googleapis.com; worker-src 'self'; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'; child-src 'none'",
  );
  for (const rule of [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
  ]) {
    assert.ok(policy.includes(rule), `CSP-Regel fehlt: ${rule}`);
  }
  const connect = /connect-src ([^;]+)/.exec(policy);
  assert.equal(connect?.[1].trim(), "'self' https://generativelanguage.googleapis.com");
  assert.doesNotMatch(html, /<style[\s>]/i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);

  const hits = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(js|jsx|mjs)$/.test(entry.name)) {
        const text = readFileSync(file, 'utf8');
        if (/dangerouslySetInnerHTML|\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write\s*\(/.test(text)) {
          hits.push(path.relative(root, file));
        }
      }
    }
  };
  walk(path.join(root, 'app/src'));
  walk(path.join(root, 'src'));
  assert.deepEqual(hits, []);
});

test('Dayclear: Eingabeschutz lehnt gefährliche Schlüssel, Riesendaten und Secrets ab', () => {
  const proto = JSON.parse('{"safe":1,"__proto__":{"polluted":true}}');
  assert.equal(inspectJson(proto).ok, false);
  assert.equal(inspectJson(proto).reason, 'unsafe_key');
  assert.equal(parsePublicJson('{"a":{"__proto__":{"x":1}}}').ok, false);
  assert.equal(parsePublicJson('{"constructor":{}}').ok, false);
  assert.equal(parsePublicJson('x'.repeat(50), { maxChars: 10 }).reason, 'too_large');
  let deep = {};
  let cursor = deep;
  for (let index = 0; index < 40; index += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  assert.equal(inspectJson(deep, { maxDepth: 12 }).reason, 'too_deep');
  assert.equal(containsSecretData({ settings: { apiKey: 'geheim' } }), true);
  assert.equal(containsSecretData({ note: 'AIza' + 'c'.repeat(35) }), true);
  assert.equal(containsSecretData({ title: 'Gedicht', text: 'normal' }), false);
  assert.match(
    publicErrorMessage(new Error('TypeError: x at /Users/phil/src/app.js:1:2'), 'Bitte erneut versuchen.'),
    /Bitte erneut versuchen/,
  );
  assert.match(publicErrorMessage(new Error('Schlüssel AIza' + 'd'.repeat(35)), 'Fallback'), /\[entfernt\]/);
  assert.equal(cleanPublicFileName('C:\\Users\\x\\Sicherung.json'), 'Sicherung.json');
  assert.equal(cleanPublicFileName('../../etc/passwd'), 'passwd');
});

test('Dayclear: Public-Build filtert Secrets, fremde Strukturen, Sync-Bomben und Anbieter', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const b = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const d = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const sync = await import(${JSON.stringify(url('src/lib/deviceSync.js'))});
    const ai = await import(${JSON.stringify(url('src/lib/browserAi.js'))});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    const googleKey = 'AIza' + 'b'.repeat(35);
    const memory = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
      };
    };

    const legacyWithKey = {
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      exportedAt: '2026-12-22T10:00:00.000Z',
      data: {
        store: empty,
        settings: { reminders: { enabled: true, taskTime: '08:30' }, apiKey: googleKey, foreign: { x: 1 } },
        reminderLog: [],
        timer: { running: 'yes' },
      },
      server: {
        accessIncluded: true,
        access: { ai: { keys: { gemini: googleKey } }, sources: { calendar: { url: 'https://example.test/secret.ics' } } },
        filesIncluded: true,
        learnFiles: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaa.jpg', dataBase64: 'AAAA' }],
      },
    };
    const validated = b.validateBackup(legacyWithKey);
    const validatedText = JSON.stringify(validated);
    const describedSecret = b.describeBackup(legacyWithKey).containsSecrets === true && b.describeBackup(validated).containsSecrets === true;

    const profiledStore = {
      ...empty,
      meta: {
        ...empty.meta,
        ownerName: 'Phil',
        grade: '9',
        schoolState: 'Bayern',
        schoolType: 'Gymnasium',
        graduation: 'abitur',
      },
    };
    const profileBackup = { app: 'tagesklar-public', kind: 'backup', version: 1, exportedAt: '2026-12-22T10:00:00.000Z', data: { store: profiledStore, settings: {}, reminderLog: [], timer: null } };
    const profiled = b.validateBackup(profileBackup);
    const profiledAgain = b.validateBackup(profiled);
    const profiledExport = b.buildBackup({
      storage: memory({ 'dayclear.store.v1': JSON.stringify(profiledStore), 'dayclear.settings.v1': '{}' }),
      now: new Date(2026, 11, 22, 14, 5),
    });
    const profiledRoundTrip = b.validateBackup(JSON.parse(JSON.stringify(profiledExport)));

    const hostileStore = {
      ...empty,
      meta: {
        ...empty.meta,
        ownerName: { bad: true },
        grade: '99',
        schoolState: 'Fantasieland',
        schoolType: { bad: true },
        graduation: 'quatsch',
        secret: 'x',
      },
      sync: { deviceId: 'dev1', revision: 2, secret: 'x' },
      sources: { calendar: { accounts: [{ url: 'https://secret.example' }] }, other: { evil: true } },
      tasks: [
        { id: 't1', title: { bad: true }, subject: ['x'], dueDate: '2026-12-22' },
        { id: 't2', title: 'Sauber', subject: 'Mathe', dueDate: '2026-12-22', done: false },
        { title: 'ohne id' },
        'kaputt',
      ],
      projects: [{ id: 'p1', title: { bad: true }, note: { bad: true } }],
      timetable: {
        mon: [{ id: 'l1', subject: { bad: true }, room: 'A1', start: '08:00', end: '08:45' }],
        evil: [{ id: 'x', subject: 'Fremd' }],
      },
      priorities: { '2026-12-22': ['t2', { bad: true }, 7], evil: ['t1'] },
      schoolLessons: [{ id: 's1', subject: { bad: true }, cancelled: true, date: '2026-12-21' }],
      absences: [{ id: 'a1', date: '2026-12-20', reason: 'krank' }],
    };
    const hostile = b.validateBackup({
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      data: { store: hostileStore, settings: {}, reminderLog: [], timer: null },
    });
    const hostileStoreOut = hostile.data.store;
    const hostileText = JSON.stringify(hostile);

    const storage = memory({
      'dayclear.store.v1': JSON.stringify(empty),
      'dayclear.settings.v1': JSON.stringify({ reminders: { enabled: false }, apiKey: googleKey }),
    });
    const exported = b.buildBackup({
      includeCredentials: true,
      access: legacyWithKey.server.access,
      learnFiles: legacyWithKey.server.learnFiles,
      storage,
      now: new Date(2026, 11, 22, 14, 5),
    });
    const exportedText = JSON.stringify(exported);

    const unsafeText =
      '{"app":"dayclear-public","kind":"backup","version":1,"data":{"store":' +
      JSON.stringify(empty) +
      ',"settings":{"__proto__":{"polluted":true}}}}';
    let unsafeRejected = false;
    try {
      b.validateBackup(unsafeText);
    } catch (error) {
      unsafeRejected = /unzulässige/.test(error.message);
    }
    let largeRejected = false;
    try {
      b.validateBackup('{"app":"dayclear-public"}' + ' '.repeat(5000100));
    } catch (error) {
      largeRejected = /zu groß/.test(error.message);
    }

    const validCode = await sync.buildSyncCode(empty, { mode: 'full', now: new Date(2026, 11, 22, 10), preferCompress: false });
    const decodedValid = await sync.decodeSyncText(validCode.text);
    const unsafePayload = '{"a":"tagesklar","k":"sync","v":1,"d":{"t":[],"__proto__":{"x":1}}}';
    const unsafeCode = sync.SYNC_PREFIX + Buffer.from(unsafePayload, 'utf8').toString('base64url');
    let syncUnsafeRejected = false;
    try {
      await sync.decodeSyncText(unsafeCode);
    } catch {
      syncUnsafeRejected = true;
    }
    let syncLongRejected = false;
    try {
      await sync.decodeSyncText(sync.SYNC_PREFIX + 'A'.repeat(130000));
    } catch (error) {
      syncLongRejected = /zu lang/.test(error.message);
    }

    const providers = Object.keys(ai.AI_PROVIDERS);
    const aiStorage = memory({
      'dayclear.ai.browser.v1': JSON.stringify({
        provider: 'openai',
        keys: { gemini: googleKey, openai: 'sk-test' },
        models: { openai: 'gpt-6-luna' },
        baseUrls: { openai: 'https://evil.test' },
        limitUsd: 8,
        usage: {},
      }),
    });
    const calls = [];
    const fetchImpl = async (requestUrl, options) => {
      calls.push({ url: requestUrl, method: options.method, headers: options.headers, body: options.body });
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Hallo, die Verbindung steht.' }] } }],
          usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 4 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const service = ai.createBrowserAiService({ storage: aiStorage, fetchImpl, now: () => new Date(2026, 11, 22, 10) });
    const initialState = await service.getState();
    let foreignProviderRejected = false;
    try {
      await service.updateSettings({ provider: 'openai', model: 'gpt-6-luna' });
    } catch (error) {
      foreignProviderRejected = error.code === 'validation';
    }
    const testResult = await service.testConnection({ provider: 'gemini', model: 'gemini-3.8-flash', key: googleKey });
    const stateText = JSON.stringify(testResult.state);

    const privacyCalls = [];
    const privacyFetchImpl = async (requestUrl, options) => {
      privacyCalls.push({ url: requestUrl, body: String(options.body || '') });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tasks: [{ title: 'Lernen', dueDate: '', priority: 'normal', subject: '' }],
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const privacyService = ai.createBrowserAiService({
      storage: aiStorage,
      fetchImpl: privacyFetchImpl,
      now: () => new Date(2026, 11, 22, 10),
    });
    const generated = await privacyService.generate({
      kind: 'tasks',
      text: 'Mein Aufgabentext',
      projects: ['Geheimes Projekt'],
      subjects: ['Geheimes Fach'],
    });
    try {
      await privacyService.createMockExam({
        trainerMode: 'full',
        subjectName: 'Mathematik',
        examTitle: 'Abschlussprüfung',
        examType: 'Abschlussprüfung',
        grade: '9',
        allowGeneralKnowledge: true,
        sources: [],
      });
    } catch {
      // The mocked answer need not pass the exam schema; only the request body matters.
    }
    const firstBody = privacyCalls[0]?.body || '';
    const secondBody = privacyCalls[1]?.body || '';
    console.log(
      JSON.stringify({
        validated: {
          containsSecrets: validated.containsSecrets,
          describedSecret,
          includesCredentials: validated.includesCredentials,
          accessIncluded: validated.server.accessIncluded,
          access: validated.server.access,
          filesIncluded: validated.server.filesIncluded,
          learnFiles: validated.server.learnFiles.length,
          settingsKeys: Object.keys(validated.data.settings),
          reminderTime: validated.data.settings.reminders.taskTime,
          timer: validated.data.timer,
          leaksKey: validatedText.includes(googleKey) || validatedText.includes('example.test'),
        },
        profile: {
          grade: profiled.data.store.meta.grade,
          schoolState: profiled.data.store.meta.schoolState,
          schoolType: profiled.data.store.meta.schoolType,
          graduation: profiled.data.store.meta.graduation,
          ownerName: profiled.data.store.meta.ownerName,
          reloadGrade: profiledAgain.data.store.meta.grade,
          roundTripGrade: profiledRoundTrip.data.store.meta.grade,
          roundTripSchool: profiledRoundTrip.data.store.meta.schoolState,
        },
        privacy: {
          callCount: privacyCalls.length,
          genOk: Array.isArray(generated.result?.tasks) && generated.result.tasks.length === 1,
          textSent: firstBody.includes('Mein Aufgabentext'),
          contextLeak: firstBody.includes('Geheimes Projekt') || firstBody.includes('Geheimes Fach'),
          gradeLeak: secondBody.includes('Klasse 9') || secondBody.includes('Niveau: Klasse 9'),
          trainerHadBody: secondBody.includes('Mathematik'),
        },
        hostile: {
          tasks: hostileStoreOut.tasks,
          projects: hostileStoreOut.projects,
          timetableKeys: Object.keys(hostileStoreOut.timetable),
          timetable: hostileStoreOut.timetable.mon,
          priorities: hostileStoreOut.priorities,
          schoolLessons: hostileStoreOut.schoolLessons,
          absences: hostileStoreOut.absences,
          ownerName: hostileStoreOut.meta.ownerName,
          profileEmpty:
            hostileStoreOut.meta.grade === '' &&
            hostileStoreOut.meta.schoolState === '' &&
            hostileStoreOut.meta.schoolType === '' &&
            hostileStoreOut.meta.graduation === '',
          sync: hostileStoreOut.sync,
          sourcesClean: !hostileText.includes('secret.example') && hostileStoreOut.sources.calendar.accounts.length === 0,
          metaLeak: hostileText.includes('"secret"'),
        },
        exported: {
          includesCredentials: exported.includesCredentials,
          access: exported.server.access,
          filesIncluded: exported.server.filesIncluded,
          learnFiles: exported.server.learnFiles.length,
          leaksKey: exportedText.includes(googleKey),
          leaksAccess: exportedText.includes('example.test') || exportedText.includes('apiKey'),
          leaksFiles: exportedText.includes('AAAA'),
        },
        unsafeRejected,
        largeRejected,
        decodedValid: decodedValid.version === 1 && decodedValid.counts.tasks === 0,
        syncUnsafeRejected,
        syncLongRejected,
        providers,
        initialState: {
          provider: initialState.settings.provider,
          providerCount: initialState.providers.length,
          pricingOnlyGemini: initialState.pricing.every((row) => row.provider === 'gemini'),
          baseUrl: initialState.settings.baseUrl,
        },
        foreignProviderRejected,
        test: {
          reply: testResult.reply,
          hasKey: testResult.state.settings.hasKey,
          stateLeaksKey: stateText.includes(googleKey),
          callCount: calls.length,
          callUrl: calls[0]?.url,
          callMethod: calls[0]?.method,
          keyHeader: calls[0]?.headers?.['x-goog-api-key'] === googleKey,
          keyInUrl: String(calls[0]?.url || '').includes(googleKey),
          keyInBody: String(calls[0]?.body || '').includes(googleKey),
        },
      }),
    );
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());

  assert.equal(result.validated.containsSecrets, true);
  assert.equal(result.validated.describedSecret, true);
  assert.equal(result.validated.includesCredentials, false);
  assert.equal(result.validated.accessIncluded, false);
  assert.equal(result.validated.access, null);
  assert.equal(result.validated.filesIncluded, false);
  assert.equal(result.validated.learnFiles, 0);
  assert.deepEqual(result.validated.settingsKeys, ['design', 'designVersion', 'reminders']);
  assert.equal(result.validated.reminderTime, '08:30');
  assert.equal(result.validated.timer, null);
  assert.equal(result.validated.leaksKey, false);

  assert.deepEqual(result.profile, {
    grade: '9',
    schoolState: 'Bayern',
    schoolType: 'Gymnasium',
    graduation: 'abitur',
    ownerName: 'Phil',
    reloadGrade: '9',
    roundTripGrade: '9',
    roundTripSchool: 'Bayern',
  });
  assert.equal(result.privacy.callCount, 2);
  assert.equal(result.privacy.genOk, true);
  assert.equal(result.privacy.textSent, true);
  assert.equal(result.privacy.contextLeak, false);
  assert.equal(result.privacy.gradeLeak, false);
  assert.equal(result.privacy.trainerHadBody, true);

  assert.deepEqual(result.hostile.tasks, [
    { id: 't1', dueDate: '2026-12-22' },
    { id: 't2', title: 'Sauber', subject: 'Mathe', dueDate: '2026-12-22', done: false },
  ]);
  assert.deepEqual(result.hostile.projects, [{ id: 'p1' }]);
  assert.deepEqual(result.hostile.timetableKeys, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  assert.deepEqual(result.hostile.timetable, [{ id: 'l1', room: 'A1', start: '08:00', end: '08:45' }]);
  assert.deepEqual(result.hostile.priorities, { '2026-12-22': ['t2'] });
  assert.deepEqual(result.hostile.schoolLessons, [
    { id: 's1', cancelled: true, date: '2026-12-21' },
  ]);
  assert.deepEqual(result.hostile.absences, [{ id: 'a1', date: '2026-12-20', reason: 'krank' }]);
  assert.equal(result.hostile.ownerName, '');
  assert.equal(result.hostile.profileEmpty, true);
  assert.deepEqual(result.hostile.sync, { deviceId: 'dev1', revision: 2, lastSyncedAt: null });
  assert.equal(result.hostile.sourcesClean, true);
  assert.equal(result.hostile.metaLeak, false);

  assert.equal(result.exported.includesCredentials, false);
  assert.equal(result.exported.access, null);
  assert.equal(result.exported.filesIncluded, false);
  assert.equal(result.exported.learnFiles, 0);
  assert.equal(result.exported.leaksKey, false);
  assert.equal(result.exported.leaksAccess, false);
  assert.equal(result.exported.leaksFiles, false);

  assert.equal(result.unsafeRejected, true);
  assert.equal(result.largeRejected, true);
  assert.equal(result.decodedValid, true);
  assert.equal(result.syncUnsafeRejected, true);
  assert.equal(result.syncLongRejected, true);

  assert.deepEqual(result.providers, ['gemini']);
  assert.equal(result.initialState.provider, 'gemini');
  assert.equal(result.initialState.providerCount, 1);
  assert.equal(result.initialState.pricingOnlyGemini, true);
  assert.equal(result.initialState.baseUrl, '');
  assert.equal(result.foreignProviderRejected, true);
  assert.match(result.test.reply, /Hallo/);
  assert.equal(result.test.hasKey, true);
  assert.equal(result.test.stateLeaksKey, false);
  assert.equal(result.test.callCount, 1);
  assert.equal(
    result.test.callUrl,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
  );
  assert.equal(result.test.callMethod, 'POST');
  assert.equal(result.test.keyHeader, true);
  assert.equal(result.test.keyInUrl, false);
  assert.equal(result.test.keyInBody, false);
});

test('Rollen: fünf Rollen mit kurzen Sätzen und passenden Voreinstellungen', () => {
  assert.deepEqual(
    ROLES.map((entry) => [entry.id, entry.label, entry.sentence]),
    [
      ['schueler', 'Schüler', 'Schule, Fächer, Prüfungen'],
      ['student', 'Student', 'Module und Abgaben'],
      ['beruf', 'Ausbildung / Beruf', 'Aufgaben, Termine, Fokus'],
      ['eltern', 'Eltern', 'Familie, Termine'],
      ['frei', 'Selbst und frei', 'Alles manuell'],
    ],
  );
  assert.equal(normalizeRole('unbekannt'), 'schueler');
  assert.equal(normalizeRole('beruf'), 'beruf');

  const general = MODULE_CATALOG.filter((entry) => entry.group === 'general').map((entry) => entry.id);
  const school = MODULE_CATALOG.filter((entry) => entry.group === 'school').map((entry) => entry.id);
  assert.deepEqual(general, [
    'today',
    'tasks',
    'projects',
    'calendar',
    'focus',
    'closure',
    'weekly',
    'notes',
  ]);
  assert.deepEqual(school, [
    'learn',
    'trainer',
    'cards',
    'quiz',
    'topics',
    'timetable',
    'grades',
  ]);
  const labels = Object.fromEntries(MODULE_CATALOG.map((entry) => [entry.id, entry.label]));
  assert.equal(labels.today, 'Heute');
  assert.equal(labels.calendar, 'Kalender & Termine');
  assert.equal(labels.focus, 'Fokus-Timer');
  assert.equal(labels.weekly, 'Wochenübersicht');
  assert.equal(labels.trainer, 'Prüfungstrainer');
  assert.equal(labels.topics, 'Themenpakete');

  for (const role of ROLES) {
    const modules = rolePreset(role.id);
    assert.equal(modules[0], 'today', `${role.id} enthält Heute zuerst`);
    assert.deepEqual(modules, normalizeModules(ROLE_PRESETS[role.id]));
    if (role.id === 'schueler') {
      for (const id of school) assert.ok(modules.includes(id), `Schüler-Vorschlag enthält ${id}`);
      assert.ok(hasLearningModules(modules));
    } else {
      for (const id of school) {
        assert.equal(modules.includes(id), false, `${role.id} schlägt kein Schulfach-Modul ${id} vor`);
      }
      assert.equal(hasLearningModules(modules), false);
    }
  }
  assert.deepEqual(rolePreset('frei'), ['today', ...general.slice(1)]);
  assert.ok(rolePreset('student').includes('calendar'));
  assert.ok(rolePreset('student').includes('focus'));
  assert.ok(rolePreset('beruf').includes('closure'));
  assert.ok(rolePreset('eltern').includes('calendar'));
  assert.equal(formatModuleList(['Heute', 'Aufgaben', 'Projekte']), 'Heute, Aufgaben und Projekte');
});

test('Rollen schränken nichts dauerhaft ein: Module bleiben frei umschaltbar', () => {
  const student = rolePreset('student');
  const withLearn = toggleModule(student, 'learn');
  assert.ok(withLearn.includes('learn'));
  assert.ok(withLearn.includes('today'));
  const withGrades = toggleModule(withLearn, 'grades');
  assert.ok(withGrades.includes('grades'));
  assert.equal(toggleModule(student, 'today').join('|'), student.join('|'));
});

test('Modul-Umschalten: Heute bleibt gesperrt, letztes Modul bleibt bestehen', () => {
  assert.deepEqual(normalizeModules([]), ['today']);
  assert.deepEqual(normalizeModules(['tasks', 'tasks', 'today', 'quatsch']), ['today', 'tasks']);
  assert.deepEqual(toggleModule(['today'], 'tasks'), ['today', 'tasks']);
  assert.deepEqual(toggleModule(['today', 'tasks'], 'tasks'), ['today']);
  assert.deepEqual(toggleModule(['today'], 'today'), ['today']);
  assert.deepEqual(toggleModule(['today', 'tasks'], 'unbekannt'), ['today', 'tasks']);
  let current = ['today', 'tasks', 'projects', 'calendar'];
  for (const id of ['tasks', 'projects', 'calendar']) {
    current = toggleModule(current, id);
  }
  assert.deepEqual(current, ['today']);
});

test('Leisten-Reihenfolge: gewählte Module in gespeicherter Reihenfolge, Einstellungen zuletzt', () => {
  assert.deepEqual(navOrder(['today', 'tasks', 'calendar']), [
    'today',
    'tasks',
    'calendar',
    'settings',
  ]);
  assert.deepEqual(navOrder([]), ['today', 'settings']);
  assert.deepEqual(moveModule(['today', 'tasks', 'calendar'], 'tasks', -1), [
    'today',
    'tasks',
    'calendar',
  ]);
  assert.deepEqual(moveModule(['today', 'tasks', 'calendar'], 'calendar', -1), [
    'today',
    'calendar',
    'tasks',
  ]);
  assert.deepEqual(moveModule(['today', 'calendar', 'tasks'], 'tasks', 1), [
    'today',
    'calendar',
    'tasks',
  ]);
  assert.deepEqual(moveModule(['today', 'tasks'], 'today', 1), ['today', 'tasks']);
  assert.deepEqual(navOrder(moveModule(['today', 'tasks', 'projects'], 'projects', -1)), [
    'today',
    'projects',
    'tasks',
    'settings',
  ]);
});

test('Einrichtung: Rolle, Module und Tour-Status werden gespeichert, Schüler behalten ihren Weg', () => {
  const now = new Date(2026, 11, 22, 10);
  const makeId = (prefix) => `${prefix}-1`;
  const schueler = buildPublicSetupChanges(
    { meta: {}, learning: normalizeLearning({}) },
    {
      name: 'Mia',
      role: 'schueler',
      modules: rolePreset('schueler'),
      grade: '9',
      subjectNames: ['Mathematik'],
      exams: [{ subject: 'Mathematik', date: '2027-01-12', type: 'klassenarbeit' }],
    },
    { now, makeId },
  );
  assert.equal(schueler.meta.role, 'schueler');
  assert.deepEqual(schueler.meta.modules, rolePreset('schueler'));
  assert.equal(schueler.meta.tourDone, false);
  assert.equal(schueler.meta.grade, '9');
  assert.equal(schueler.learning.subjects.length, 1);
  assert.equal(schueler.learning.exams.length, 1);

  const beruf = buildPublicSetupChanges(
    { meta: {}, learning: normalizeLearning({}) },
    {
      name: 'Sam',
      role: 'beruf',
      modules: rolePreset('beruf'),
      grade: '',
      schoolState: '',
      schoolType: '',
      graduation: '',
      subjectNames: [],
      exams: [],
    },
    { now, makeId },
  );
  assert.equal(beruf.meta.role, 'beruf');
  assert.deepEqual(beruf.meta.modules, rolePreset('beruf'));
  assert.equal(beruf.meta.tourDone, false);
  assert.equal(beruf.meta.grade, '');
  assert.equal(beruf.learning.subjects.length, 0);
  assert.equal(beruf.learning.exams.length, 0);

  const legacy = resolvePublicAccess({ ownerName: 'Alt', onboardingDone: true });
  assert.equal(legacy.role, 'schueler');
  assert.deepEqual(legacy.modules, normalizeModules(LEGACY_MODULES));
  assert.equal(legacy.tourDone, true);
  assert.ok(legacy.modules.includes('learn'));
  assert.ok(legacy.modules.includes('timetable'));
  assert.ok(legacy.modules.includes('trainer'));
  assert.ok(legacy.modules.includes('cards'));
  assert.ok(legacy.modules.includes('quiz'));
  assert.ok(legacy.modules.includes('focus'));
  assert.ok(legacy.modules.includes('closure'));
  assert.ok(legacy.modules.includes('weekly'));
  assert.deepEqual(normalizeModules(LEGACY_MODULES).slice(0, 1), ['today']);
});

test('Alte Daten laden: Standardrolle Schüler, alle bisherigen Module, keine Tour, neue Listen bleiben', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const d = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    empty.meta.onboardingDone = true;
    empty.meta.ownerName = 'Alt';
    empty.notes = [{ id: 'note-old', title: 'Alte Notiz', text: 'Bleibt', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', extra: { evil: true } }];
    empty.grades = [{ id: 'grade-old', subject: 'Mathematik', grade: '2', weight: 2, date: '2026-12-01', note: 'Test', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', evil: { bad: true } }];
    const legacy = store.prepareImportedState(JSON.parse(JSON.stringify(empty)));
    const customRaw = JSON.parse(JSON.stringify(empty));
    customRaw.meta.role = 'beruf';
    customRaw.meta.modules = ['today', 'calendar', 'unbekannt', 'focus'];
    customRaw.meta.tourDone = false;
    const custom = store.prepareImportedState(customRaw);
    const brokenRaw = JSON.parse(JSON.stringify(empty));
    brokenRaw.meta.role = 'student';
    brokenRaw.meta.modules = [];
    const broken = store.prepareImportedState(brokenRaw);
    console.log(JSON.stringify({
      legacyMeta: legacy.meta,
      legacyNotes: legacy.notes,
      legacyGrades: legacy.grades,
      customMeta: custom.meta,
      brokenMeta: broken.meta,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.legacyMeta.role, 'schueler');
  assert.deepEqual(result.legacyMeta.modules, normalizeModules(LEGACY_MODULES));
  assert.equal(result.legacyMeta.tourDone, true);
  assert.equal(result.legacyMeta.onboardingDone, true);
  assert.equal(result.legacyMeta.ownerName, 'Alt');
  assert.equal(result.legacyNotes.length, 1);
  assert.equal(result.legacyNotes[0].title, 'Alte Notiz');
  assert.equal(result.legacyNotes[0].extra, undefined);
  assert.equal(result.legacyGrades.length, 1);
  assert.equal(result.legacyGrades[0].grade, '2');
  assert.equal(result.legacyGrades[0].weight, 2);
  assert.equal(result.legacyGrades[0].evil, undefined);
  assert.equal(result.customMeta.role, 'beruf');
  assert.deepEqual(result.customMeta.modules, ['today', 'calendar', 'focus']);
  assert.equal(result.customMeta.tourDone, false);
  assert.equal(result.brokenMeta.role, 'student');
  assert.deepEqual(result.brokenMeta.modules, rolePreset('student'));
  assert.equal(result.brokenMeta.tourDone, true);
});
test('Navigation: Lernplan landet im Prüfungstrainer und Modulgrenzen werden respektiert', () => {
  const schueler = rolePreset('schueler');
  assert.deepEqual(resolveNavigation(schueler, 'learn', 'plan'), { view: 'trainer', tab: 'plan' });
  assert.deepEqual(resolveNavigation(schueler, 'learn', 'exams'), { view: 'learn', tab: 'exams' });
  assert.deepEqual(resolveNavigation(schueler, 'learn'), { view: 'learn', tab: 'subjects' });
  assert.deepEqual(resolveNavigation(['today', 'trainer'], 'learn', 'subjects'), {
    view: 'trainer',
    tab: 'subjects',
  });
  assert.deepEqual(resolveNavigation(['today', 'learn'], 'learn', 'plan'), {
    view: 'learn',
    tab: 'subjects',
  });
  assert.deepEqual(resolveNavigation(['today', 'learn', 'cards'], 'learn', 'cards'), {
    view: 'cards',
    tab: 'cards',
  });
  assert.deepEqual(resolveNavigation(['today', 'trainer'], 'weekly'), null);
  assert.deepEqual(resolveNavigation(rolePreset('beruf'), 'tasks'), { view: 'tasks', tab: '' });
  assert.equal(resolveNavigation(rolePreset('beruf'), 'timetable'), null);
  assert.equal(resolveNavigation(rolePreset('student'), 'learn'), null);
  assert.deepEqual(resolveNavigation(rolePreset('beruf'), 'calendar'), {
    view: 'calendar',
    tab: '',
  });
  assert.deepEqual(resolveNavigation(rolePreset('student'), 'settings'), {
    view: 'settings',
    tab: '',
  });
  assert.equal(resolveNavigation(['today', 'tasks'], 'learn', 'plan'), null);
});

test('Lernbereich: Nur Noten oder Themen öffnen keinen Lernbereich, gelten aber als Schulinhalt', () => {
  assert.equal(hasLearningModules(['today', 'grades', 'topics']), false);
  assert.equal(hasLearningModules(['today', 'grades', 'cards']), true);
  assert.equal(hasSchoolContent(['today', 'grades']), true);
  assert.equal(hasSchoolContent(['today', 'topics']), true);
  assert.equal(hasSchoolContent(rolePreset('beruf')), false);
  assert.equal(hasSchoolContent(rolePreset('schueler')), true);
});

test('Sicherung: eigene Notizen und Noten gelten als sicherungswürdige Daten', async () => {
  const { hasBackupWorthyData, backupStatusInfo } = await import('../../src/lib/backupStatus.js');
  assert.equal(hasBackupWorthyData({ notes: [{ id: 'note-1' }] }), true);
  assert.equal(hasBackupWorthyData({ grades: [{ id: 'grade-1' }] }), true);
  assert.equal(hasBackupWorthyData({ notes: [], grades: [] }), false);
  assert.equal(backupStatusInfo(null, new Date(2026, 11, 22)).due, true);
});

// ---------------------------------------------------------------------------
// Zweiter Detail-Durchgang: Heute, Einstellungen, Promos, Dock, Jetzt üben, Quellen
// ---------------------------------------------------------------------------

const secondRoundSource = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Zweiter Durchgang: Heute hält drei Karten oben, klappt den Rest zu und lässt auch den Prüfungstag nicht herausfallen', () => {
  const today = secondRoundSource('app/src/TodayPage.jsx');
  assert.match(today, /data-today-top/);
  assert.match(today, /data-today-essentials="exam"/);
  assert.match(today, /data-today-essentials="tasks"/);
  assert.match(today, /data-today-essentials="learning"/);
  assert.match(today, /<details[^>]*data-today-details="learning"/);
  assert.match(today, /<details[^>]*data-today-details="overview"/);
  assert.doesNotMatch(today, /<details[^>]*data-today-details="(?:learning|overview)"[^>]*\bopen\b/);
  const learningIndex = today.indexOf('data-today-details="learning"');
  const examDayIndex = today.indexOf('{examDaySlot}');
  const overviewIndex = today.indexOf('data-today-details="overview"');
  assert.equal((today.match(/\{examDaySlot\}/g) || []).length, 1, 'Prüfungstag darf nur einmal gerendert werden');
  assert.ok(learningIndex > 0 && examDayIndex > learningIndex && examDayIndex < overviewIndex, 'Prüfungstag muss im zugeklappten Bereich liegen');
  for (const key of ['subjects', 'exams', 'materials', 'notes', 'cards', 'quizzes', 'library', 'trainerAttempts', 'plans', 'sessions']) {
    assert.ok(today.includes(`'${key}'`), `Lernstoff-Prüfung muss ${key} berücksichtigen`);
  }
  assert.match(today, /Prüfungstag, Morgen- und Abendblick/);
});

test('Zweiter Durchgang: Einstellungen sind Kacheln mit Unterbereichen und kurzen KI-Tabs', () => {
  const view = secondRoundSource('app/src/PublicSettingsView.jsx');
  assert.match(view, /data-settings-overview/);
  assert.match(view, /data-settings-tile=\{tile.id\}/);
  assert.match(view, /data-settings-back/);
  assert.match(view, /data-settings-section=\{section\}/);
  assert.match(view, /data-ai-tab=\{section === 'ai' \? aiTab : undefined\}/);
  assert.match(view, /data-ai-tab-button=\{tab.id\}/);
  for (const id of ['profile', 'areas', 'modules', 'order', 'reminders', 'ai', 'backup', 'appearance', 'install', 'legal']) {
    assert.ok(view.includes(`id: '${id}'`), `Kachel ${id} fehlt`);
  }
  for (const id of ['plan', 'key', 'usage', 'tools']) {
    assert.ok(view.includes(`id: '${id}'`), `KI-Tab ${id} fehlt`);
  }
  assert.equal(view.includes('onOpenPro'), false, 'KI-Plan in den Einstellungen darf keinen Pro-Link haben');
  assert.ok(view.includes('<PlanStatusCard quota={quota} />'));
  const css = secondRoundSource('app/src/public.css');
  assert.match(css, /\.dc-settings-tabs \{/);
  assert.match(css, /\.dc-settings-subview \.settings-section \{\s*gap: 10px;\s*padding: 12px 14px;/);
  assert.match(css, /\.dc-settings-subview\[data-ai-tab='plan'\] \.ai-section \{\s*display: none;/);
  for (const marker of ["[data-ai-tab='key']", "[data-ai-tab='usage']", "[data-ai-tab='tools']", ".ai-block[data-ai-block='usage']", ".ai-block[data-ai-block='tools']"]) {
    assert.ok(css.includes(marker), `KI-Tab-Regel ${marker} fehlt`);
  }
});

test('Zweiter Durchgang: Pro-Werbung ist aus Lernflows, Einstellungen und Fotoimport entfernt', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const proPattern = /Dayclear Pro|Pläne ansehen|größeren Plan|Pro mehr Aktionen/;
  for (const name of ['AiPanel.jsx', 'AiPlanUi.jsx', 'aiPlans.js', 'fileIntake.js', 'LearnView.jsx', 'LearnTrainer.jsx', 'LearnCards.jsx', 'LearnQuiz.jsx', 'LearnNotes.jsx', 'LearnMockExam.jsx', 'LearnMaterials.jsx']) {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    const shared = secondRoundSource(entry.file);
    const patched = entry.patch(shared);
    assert.notEqual(patched, shared, `${name}: Patch hat nichts geändert`);
    assert.equal(proPattern.test(patched), false, `${name}: Pro-Text bleibt übrig`);
    assert.equal(entry.patch(patched), patched, `${name}: Patch ist nicht wiederholbar`);
  }
  const aiPlan = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'AiPlanUi.jsx');
  assert.equal(aiPlan.applied(aiPlan.patch(secondRoundSource(aiPlan.file))), true);
  const aiPlans = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'aiPlans.js');
  assert.equal(aiPlans.applied(aiPlans.patch(secondRoundSource(aiPlans.file))), true);
  const intake = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'fileIntake.js');
  assert.equal(intake.applied(intake.patch(secondRoundSource(intake.file))), true);
  const today = secondRoundSource('app/src/TodayPage.jsx');
  assert.match(today, /data-today-promo-plans/);
  assert.match(today, /!hasLearningContent \?/);
  const app = secondRoundSource('app/src/App.jsx');
  assert.equal(app.includes('<ExamModeEntry'), false);
});

test('Zweiter Durchgang: Dock reserviert unten Platz und blendet das Label auf dem Handy aus', () => {
  const css = secondRoundSource('app/src/public.css');
  assert.match(css, /scroll-padding-bottom: 150px;/);
  assert.match(css, /\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);/);
  assert.match(css, /@media \(max-width: 860px\) \{[\s\S]*?\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);\s*\}[\s\S]*?\.dc-dock__label \{\s*display: none;/);
  const nav = secondRoundSource('app/src/BottomNav.jsx');
  assert.ok(nav.includes('dc-dock__label'));
  assert.ok(nav.includes('dc-dock-wrap'));
});

test('Zweiter Durchgang: Jetzt üben nutzt ohne KI gespeicherte Aufgaben und bewertet lokal', async () => {
  globalThis.__TAGESKLAR_VARIANT__ = 'public';
  const root = process.cwd();
  const practice = await import(pathToFileURL(path.join(root, 'app/src/practiceRound.js')).href);
  const learningLib = await import(pathToFileURL(path.join(root, 'src/lib/learning.js')).href);
  const entry = { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Statistik', kind: 'learn', minutes: 15 };
  const today = '2026-12-23';
  const now = '2026-12-23T15:00:00.000Z';
  const state = {
    learning: learningLib.normalizeLearning({
      subjects: [{ id: 's-math', name: 'Mathematik' }],
      library: [
        {
          id: 'lib-stat',
          kind: 'mock',
          title: 'Probeprüfung Statistik',
          subjectId: 's-math',
          topic: 'Statistik',
          tasks: [
            {
              id: 'T1',
              topic: 'Statistik',
              prompt: 'Was ist der Median?',
              points: 6,
              answer: 'Der Median ist der mittlere Wert einer sortierten Liste.',
              explanation: 'Sortiere zuerst und nimm die mittlere Position.',
            },
          ],
          durationMinutes: 30,
        },
      ],
      trainerAttempts: [
        {
          id: 'ta-stat',
          runId: 'run-stat',
          subjectId: 's-math',
          topic: 'Statistik',
          prompt: 'Nenne den Mittelwert von 2, 4 und 6.',
          answer: '4',
          explanation: '(2 + 4 + 6) / 3 = 4.',
          points: 6,
          earnedPoints: 4,
        },
      ],
    }),
  };
  const round = practice.buildLocalPracticeRound(state, entry, { today });
  assert.equal(round.mode, 'local');
  assert.equal(round.storedCount, 2);
  assert.equal(round.templateCount, 1);
  assert.equal(round.tasks.length, 3);
  assert.deepEqual(round.tasks.map((task) => task.origin), ['stored', 'stored', 'local']);
  assert.equal(round.tasks[0].prompt, 'Was ist der Median?');
  assert.equal(round.tasks[1].prompt, 'Nenne den Mittelwert von 2, 4 und 6.');
  assert.ok(round.tasks[2].prompt.includes('Statistik'));
  assert.equal(round.note, practice.PRACTICE_LOCAL_NOTE);
  assert.match(practice.localPracticeNote('missing-key'), /^Keine KI verbunden\./);
  assert.match(practice.localPracticeNote('missing-key'), /gespeicherte Aufgaben/);
  assert.equal(practice.localPracticeNote('missing-key', { prefix: false }), practice.PRACTICE_LOCAL_NOTE);

  const answers = Object.fromEntries(round.tasks.map((task) => [task.id, task.answer]));
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers,
    entry,
    subjectName: 'Mathematik',
    local: true,
    today,
    now,
  });
  assert.equal(outcome.usedAi, false);
  assert.equal(outcome.actionUsed, 0);
  assert.equal(outcome.requestTaskCount, 0);
  assert.equal(outcome.view.mode, 'local');
  assert.equal(outcome.attempt.gradingMode, 'local');
  assert.ok(outcome.view.earnedPoints > 0);
  assert.ok(outcome.tasks.every((task) => task.origin === 'stored' || task.origin === 'local'));

  const view = secondRoundSource('app/src/StudyPlanPractice.jsx');
  assert.match(view, /data-practice-mode=\{localMode \? 'local' : 'ai'\}/);
  assert.match(view, /data-practice-local-note="missing-key"/);
  assert.match(view, /localPracticeNote\('missing-key', \{ prefix: false \}\)/);
  assert.match(view, /\{quota && !localMode \? \(/);
  assert.match(view, /Runde ohne KI starten/);
  assert.match(view, /data-practice-local-result/);

  const learningPatch = (await import('../../app/publicViewPatch.js')).PUBLIC_VIEW_PATCHES.find((item) => item.name === 'learning.js');
  const learningPatched = learningPatch.patch(secondRoundSource('src/lib/learning.js'));
  assert.ok(learningPatched.includes("['ai', 'stored', 'local'].includes(item.origin) ? { origin: item.origin } : {}"));
  assert.ok(learningPatched.includes("item.gradingMode === 'local' || item.gradingMode === 'ai' ? { gradingMode: item.gradingMode } : {}"));
});

test('Zweiter Durchgang: TaskOrigin zeigt Fach, Klassenstufe, Thema und Herkunft an allen generierten Aufgaben', async () => {
  const origin = secondRoundSource('app/src/TaskOrigin.jsx');
  assert.ok(origin.includes("if (origin === 'ai') return 'von KI erstellt';"));
  assert.ok(origin.includes("if (origin === 'stored') return 'gespeicherte Aufgabe';"));
  assert.ok(origin.includes("return 'ohne KI erstellt';"));
  assert.match(origin, /Fach: \{parts\.subject\}/);
  assert.match(origin, /Klassenstufe: \{parts\.grade\}/);
  assert.match(origin, /Thema: \{parts\.topic\}/);
  assert.match(origin, /\{parts\.label\}/);
  assert.ok(origin.includes("|| 'nicht angegeben'"));
  assert.match(origin, /data-task-origin-kind=\{parts\.origin\}/);
  const minimumOrigins = {
    'app/src/ExamMode.jsx': 5,
    'app/src/PublicMockExam.jsx': 2,
    'app/src/StudyPlanPractice.jsx': 3,
  };
  for (const [file, minimum] of Object.entries(minimumOrigins)) {
    const source = secondRoundSource(file);
    assert.ok((source.match(/<TaskOrigin/g) || []).length >= minimum, `${file}: TaskOrigin fehlt an einem Zustand`);
  }
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const trainer = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnTrainer.jsx');
  assert.ok(trainer);
  const patchedTrainer = trainer.patch(secondRoundSource('src/components/learn/LearnTrainer.jsx'));
  assert.ok(patchedTrainer.includes("import TaskOrigin from '../../../app/src/TaskOrigin.jsx';"));
  assert.ok((patchedTrainer.match(/<TaskOrigin/g) || []).length >= 3);
});
