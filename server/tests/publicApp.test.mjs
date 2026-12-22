import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStorageKeys } from '../../src/lib/appVariant.js';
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

  assert.equal(publicKeys.prefix, 'tagesklar.public.');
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
    assert.ok(value.startsWith('tagesklar.public.'), `${value} nutzt das öffentliche Präfix`);
  }
  assert.equal(publicKeys.backupApp, 'tagesklar-public');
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
  assert.equal(publicKeys.backupApp, 'tagesklar-public');
  assert.notEqual(privateKeys.backupApp, publicKeys.backupApp);
});
