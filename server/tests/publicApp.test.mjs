import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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
