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
    { grade: '7', schoolState: 'Hessen', schoolType: 'Realschule', graduation: 'realschule' },
  );
  assert.deepEqual(normalizePublicProfileFields({ grade: '4', graduation: 'phd' }), {
    grade: '',
    schoolState: '',
    schoolType: '',
    graduation: '',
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
