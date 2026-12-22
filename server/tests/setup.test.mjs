import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSetupChanges,
  examCountdownTitle,
  GRADE10_SUBJECTS,
  isValidSetupDate,
  normalizeFirstName,
  normalizeSubjectName,
  validateSetupExams,
} from '../../src/lib/setup.js';
import {
  EXAM_TYPES,
  normalizeLearning,
  SUBJECT_COLORS,
  SUBJECT_ICONS,
} from '../../src/lib/learning.js';
import {
  clearAllContent,
  createFirstRunState,
  createSampleState,
  SCHEMA_VERSION,
} from '../../src/data/sampleData.js';
import { loadState, STORAGE_KEY } from '../../src/data/store.js';

const TODAY = '2026-12-22';

function makeIdFactory() {
  let counter = 0;
  return (prefix) => `${prefix}-test-${++counter}`;
}

test('Einrichtung: Vorschlag für Klasse 10 nutzt gültige Farben und Symbole', () => {
  const colors = new Set(SUBJECT_COLORS.map((entry) => entry.id));
  const icons = new Set(SUBJECT_ICONS.map((entry) => entry.id));
  const names = new Set();
  assert.ok(GRADE10_SUBJECTS.length >= 8);
  for (const subject of GRADE10_SUBJECTS) {
    assert.ok(subject.name.length > 0);
    assert.equal(names.has(subject.name), false);
    names.add(subject.name);
    assert.ok(colors.has(subject.color), `Farbe ${subject.color}`);
    assert.ok(icons.has(subject.icon), `Symbol ${subject.icon}`);
  }
  assert.ok(names.has('Mathematik'));
  assert.ok(names.has('Deutsch'));
  assert.ok(names.has('Englisch'));
});

test('Einrichtung: Name und Fachnamen werden ruhig bereinigt', () => {
  assert.equal(normalizeFirstName('  Phil   Alexander  '), 'Phil Alexander');
  assert.equal(normalizeFirstName('a'.repeat(80)).length, 40);
  assert.equal(normalizeFirstName(null), '');
  assert.equal(normalizeSubjectName('  Mathematik  '), 'Mathematik');
  assert.equal(normalizeSubjectName(''), '');
});

test('Einrichtung: Prüfungsdaten werden geprüft, leere Zeilen sind erlaubt', () => {
  assert.equal(isValidSetupDate('2027-02-29'), false);
  assert.equal(isValidSetupDate('2028-02-29'), true);
  assert.equal(isValidSetupDate('2027-01-15'), true);
  assert.equal(isValidSetupDate('15.01.2027'), false);

  assert.equal(validateSetupExams([{ subject: '', date: '' }], TODAY), '');
  assert.equal(validateSetupExams([], TODAY), '');
  assert.equal(
    validateSetupExams([{ subject: 'Mathematik', date: '2027-05-12' }], TODAY),
    '',
  );
  assert.match(validateSetupExams([{ subject: '', date: '2027-05-12' }], TODAY), /Fach/);
  assert.match(validateSetupExams([{ subject: 'Mathematik', date: '' }], TODAY), /Datum/);
  assert.match(validateSetupExams([{ subject: 'Mathematik', date: '2026-12-21' }], TODAY), /heute oder später/);
});

test('Einrichtung: Abschlussprüfung ist eine bekannte Prüfungsart', () => {
  assert.ok(EXAM_TYPES.some((entry) => entry.id === 'abschlusspruefung'));
  const normalized = normalizeLearning({
    exams: [
      {
        id: 'e1',
        title: 'Abschlussprüfung',
        subjectId: 's1',
        date: '2027-05-12',
        type: 'abschlusspruefung',
      },
    ],
  });
  assert.equal(normalized.exams[0].type, 'abschlusspruefung');
});

test('Einrichtung: buildSetupChanges legt Fächer und mehrere Prüfungen an', () => {
  const previous = createFirstRunState(new Date('2026-12-22T10:00:00.000Z'));
  const changes = buildSetupChanges(
    previous,
    {
      name: '  Phil ',
      subjectNames: ['Mathematik', 'mathematik', 'Französisch', 'Deutsch'],
      exams: [
        { subject: 'Mathematik', date: '2027-05-12' },
        { subject: 'Deutsch', date: '2027-06-03' },
        { subject: 'Physik', date: '2027-06-10' },
        { subject: 'Biologie', date: '' },
      ],
    },
    { now: new Date('2026-12-22T10:00:00.000Z'), makeId: makeIdFactory() },
  );

  assert.equal(changes.meta.ownerName, 'Phil');
  assert.equal(changes.meta.onboardingDone, true);
  assert.equal(changes.meta.sampleData, false);
  assert.deepEqual(
    changes.learning.subjects.map((subject) => subject.name),
    ['Mathematik', 'Französisch', 'Deutsch', 'Physik'],
  );
  // Suggestions keep their tone/icon, custom subjects fall back safely.
  const math = changes.learning.subjects[0];
  assert.equal(math.color, 'blue');
  assert.equal(math.icon, 'calculator');
  const french = changes.learning.subjects[1];
  assert.ok(SUBJECT_COLORS.some((entry) => entry.id === french.color));
  assert.equal(french.icon, 'book');
  // Invalid row (Biologie without date) is skipped; exam subject Physik was added.
  assert.equal(changes.learning.exams.length, 3);
  const [first, second, third] = changes.learning.exams;
  assert.equal(first.title, 'Abschlussprüfung Mathematik');
  assert.equal(second.title, 'Abschlussprüfung Deutsch');
  assert.equal(first.type, 'abschlusspruefung');
  assert.equal(first.date, '2027-05-12');
  assert.equal(first.subjectId, math.id);
  assert.equal(first.source, 'local');
  assert.equal(first.createdAt, '2026-12-22T10:00:00.000Z');
  assert.equal(second.subjectId, changes.learning.subjects[2].id);
  assert.equal(third.subjectId, changes.learning.subjects[3].id);
  // Existing learning arrays stay untouched and input is not mutated.
  assert.deepEqual(previous.learning.subjects, []);
  assert.deepEqual(previous.learning.exams, []);
  assert.equal(changes.learning.materials.length, 0);
  assert.equal(changes.learning.cards.length, 0);
});

test('Einrichtung: leere Einrichtung markiert sie als erledigt und lässt Inhalte leer', () => {
  const previous = createFirstRunState(new Date('2026-12-22T10:00:00.000Z'));
  const changes = buildSetupChanges(
    previous,
    { name: '', subjectNames: [], exams: [], remindersEnabled: false },
    { now: new Date('2026-12-22T10:00:00.000Z'), makeId: makeIdFactory() },
  );
  assert.equal(changes.meta.ownerName, '');
  assert.equal(changes.meta.onboardingDone, true);
  assert.deepEqual(changes.learning.subjects, []);
  assert.deepEqual(changes.learning.exams, []);
});

test('Einrichtung: bestehende Fächer werden wiederverwendet, nichts geht verloren', () => {
  const previous = createFirstRunState(new Date('2026-12-22T10:00:00.000Z'));
  previous.learning.subjects = [
    { id: 's-math', name: 'Mathematik', color: 'violet', icon: 'book' },
  ];
  previous.learning.cards = [
    { id: 'c1', front: 'Frage', back: 'Antwort', box: 1, dueDate: TODAY },
  ];
  const changes = buildSetupChanges(
    previous,
    {
      name: 'Phil',
      subjectNames: ['Mathematik', 'Geschichte'],
      exams: [{ subject: 'Mathematik', date: '2027-05-12' }],
    },
    { now: new Date('2026-12-22T10:00:00.000Z'), makeId: makeIdFactory() },
  );
  assert.equal(changes.learning.subjects.length, 2);
  assert.equal(changes.learning.subjects[0].id, 's-math');
  assert.equal(changes.learning.subjects[0].color, 'violet');
  assert.equal(changes.learning.exams[0].subjectId, 's-math');
  assert.equal(changes.learning.cards[0].id, 'c1');
});

test('Einrichtung: Countdown-Text für die Startseite', () => {
  const exam = { id: 'e1', date: '2027-01-25', type: 'abschlusspruefung' };
  // 2026-12-22 bis 2027-01-25 sind 34 Tage.
  assert.equal(examCountdownTitle(exam, { name: 'Mathe' }, TODAY), 'Bis Mathe: 34 Tage');
  assert.equal(examCountdownTitle({ ...exam, date: TODAY }, 'Mathe', TODAY), 'Bis Mathe: heute');
  assert.equal(examCountdownTitle({ ...exam, date: '2026-12-23' }, 'Mathe', TODAY), 'Bis Mathe: 1 Tag');
  assert.equal(examCountdownTitle({ ...exam, date: '2026-12-21' }, 'Mathe', TODAY), 'Bis Mathe: vorbei');
  assert.equal(examCountdownTitle({ ...exam, date: '2026-12-25' }, null, TODAY), 'Bis Prüfung: 3 Tage');
  assert.equal(examCountdownTitle(null, 'Mathe', TODAY), '');
});

test('Erster Start: leerer Zustand, alte Stände gelten als eingerichtet', () => {
  const first = createFirstRunState(new Date('2026-12-22T10:00:00.000Z'));
  assert.equal(first.meta.onboardingDone, false);
  assert.equal(first.meta.ownerName, '');
  assert.equal(first.meta.sampleData, false);
  assert.equal(first.tasks.length, 0);
  assert.equal(first.learning.subjects.length, 0);
  assert.equal(first.trading.trades.length, 0);
  assert.equal(createSampleState(new Date('2026-12-22T10:00:00.000Z')).meta.onboardingDone, true);
});

test('Erster Start: loadState startet frisch und migriert alte Stände als erledigt', () => {
  const map = new Map();
  const localStorage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
  const previousWindow = globalThis.window;
  try {
    globalThis.window = { localStorage };
    const fresh = loadState();
    assert.equal(fresh.meta.onboardingDone, false);
    assert.equal(fresh.meta.ownerName, '');
    assert.equal(fresh.tasks.length, 0);
    assert.equal(fresh.learning.subjects.length, 0);

    // Old saved state from before the setup wizard has no onboardingDone flag.
    const old = createFirstRunState(new Date('2026-12-22T10:00:00.000Z'));
    old.meta = { ownerName: 'Phil', sampleData: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
    old.learning.subjects = [{ id: 's1', name: 'Mathematik', color: 'blue', icon: 'calculator' }];
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...old, schemaVersion: SCHEMA_VERSION }),
    );
    const migrated = loadState();
    assert.equal(migrated.meta.onboardingDone, true);
    assert.equal(migrated.meta.ownerName, 'Phil');
    assert.equal(migrated.learning.subjects[0].name, 'Mathematik');

    // An in-progress first start stays open until the wizard finishes.
    const pending = { ...fresh, schemaVersion: SCHEMA_VERSION, meta: { ...fresh.meta, onboardingDone: false } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
    assert.equal(loadState().meta.onboardingDone, false);

    // Clearing all content keeps profile and setup status.
    const cleared = clearAllContent(
      { ...migrated, meta: { ...migrated.meta, onboardingDone: true } },
      new Date('2026-12-22T11:00:00.000Z'),
    );
    assert.equal(cleared.meta.ownerName, 'Phil');
    assert.equal(cleared.meta.onboardingDone, true);
    assert.equal(cleared.learning.subjects.length, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
