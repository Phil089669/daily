import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const book = await import('../../app/src/mistakeBook.js');
const modules = await import('../../app/src/modules.js');
const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');

const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

const T1 = '2026-12-20T12:00:00.000Z';
const T2 = '2026-12-21T12:00:00.000Z';
const T3 = '2026-12-22T12:00:00.000Z';
const T4 = '2026-12-23T12:00:00.000Z';

function wrongTask(overrides = {}) {
  return {
    id: 'T1',
    topic: 'Ableitungsregeln',
    prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
    answer: "f'(x) = n · x^(n−1)",
    explanation: 'Exponent nach vorne.',
    points: 6,
    userAnswer: 'x^n',
    earnedPoints: 2,
    empty: false,
    ...overrides,
  };
}

function correctTask(overrides = {}) {
  return {
    id: 'T1',
    topic: 'Ableitungsregeln',
    prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
    answer: "f'(x) = n · x^(n−1)",
    points: 6,
    userAnswer: "f'(x) = n · x^(n−1)",
    earnedPoints: 6,
    empty: false,
    ...overrides,
  };
}

function trainerAttempt(id, completedAt, tasks, extra = {}) {
  return {
    id,
    source: 'trainer',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    completedAt,
    tasks,
    ...extra,
  };
}

function manualEntry(overrides = {}) {
  return {
    subjectName: 'Mathematik',
    topic: 'Ableitungsregeln',
    prompt: 'Erkläre die Kettenregel in eigenen Worten.',
    answer: 'Äußere Ableitung mal innere Ableitung.',
    date: '2026-12-20',
    ...overrides,
  };
}

test('Runde 20: Sammlung aus Prüfungstrainer und Simulation, Doppelvermeidung pro Aufgabe', () => {
  let current = book.emptyMistakeBook();
  current = book.recordTrainerAttempt(
    current,
    trainerAttempt('run-1', T1, [
      wrongTask(),
      correctTask({ id: 'T2', prompt: 'Was ist eine Ableitung?', points: 4, earnedPoints: 4, userAnswer: 'Steigung' }),
      wrongTask({ id: 'T3', prompt: 'Leere Aufgabe?', empty: true, userAnswer: '', earnedPoints: 0 }),
      wrongTask({ id: 'T4', prompt: 'Aufgabe ohne Punkte', points: 0, earnedPoints: 0 }),
    ]),
  );
  assert.equal(current.entries.length, 1, 'Nur die falsch beantwortete Aufgabe landet im Heft');
  assert.equal(current.entries[0].subjectName, 'Mathematik');
  assert.equal(current.entries[0].topic, 'Ableitungsregeln');
  assert.equal(current.entries[0].prompt, 'Wie lautet die Potenzregel für f(x) = x^n?');
  assert.equal(current.entries[0].answer, "f'(x) = n · x^(n−1)");
  assert.equal(current.entries[0].source, 'trainer');
  assert.equal(current.entries[0].lastWrongAt, T1);
  assert.equal(current.entries[0].wrongCount, 1);
  assert.equal(current.entries[0].correctStreak, 0);
  assert.equal(current.entries[0].settled, false);

  // Same task with different spacing/case = one entry, only "zuletzt falsch am" moves.
  current = book.recordTrainerAttempt(
    current,
    trainerAttempt('run-2', T2, [
      wrongTask({ prompt: '  wie lautet die   POTENZREGEL für f(x) = x^n? ' }),
    ]),
  );
  assert.equal(current.entries.length, 1, 'Dieselbe Aufgabe erzeugt keinen zweiten Eintrag');
  assert.equal(current.entries[0].wrongCount, 2);
  assert.equal(current.entries[0].lastWrongAt, T2);
  assert.equal(current.entries[0].createdAt, T1);

  // A hand-written entry with the same subject name and prompt updates the trainer entry.
  const manualSame = book.addManualMistakeEntry(current, {
    subjectName: 'mathematik',
    topic: 'Ableitungsregeln',
    prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
    date: '2026-12-23',
  });
  assert.equal(manualSame.updated, true, 'Handeintrag dedupliziert gegen Trainer-Aufgabe mit Fachnamen');
  assert.equal(manualSame.book.entries.length, 1);
  assert.equal(manualSame.book.entries[0].wrongCount, 3);
  assert.equal(manualSame.book.entries[0].subjectName, 'Mathematik');

  // Re-processing the same attempt must not count twice.
  const repeated = book.recordTrainerAttempt(current, trainerAttempt('run-2', T2, [wrongTask()]));
  assert.deepEqual(repeated, current);

  // A wrong simulation task lands with source simulation; a different subject is separate.
  current = book.recordSimulationAttempt(current, {
    id: 'sim-1',
    subjectId: 's-phys',
    subjectName: 'Physik',
    completedAt: T3,
    tasks: [
      wrongTask({ prompt: 'Wie lautet die Potenzregel für f(x) = x^n?', topic: 'Mechanik', points: 5, earnedPoints: 0 }),
      correctTask({ prompt: 'Was ist eine Kraft?', points: 3, earnedPoints: 3, userAnswer: 'Masse mal Beschleunigung' }),
    ],
  });
  assert.equal(current.entries.length, 2, 'Gleicher Aufgabentext in anderem Fach bleibt getrennt');
  const physics = current.entries.find((entry) => entry.subjectName === 'Physik');
  assert.equal(physics.source, 'simulation');
  assert.equal(physics.topic, 'Mechanik');
  assert.equal(physics.lastWrongAt, T3);
  assert.equal(physics.prompt, 'Wie lautet die Potenzregel für f(x) = x^n?');
});

test('Runde 20: „gesessen“ nach zwei richtigen Antworten in Folge, Rückfall bei erneut falsch', () => {
  let current = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    trainerAttempt('run-1', T1, [wrongTask()]),
  );
  const id = current.entries[0].id;

  // Correct answers from a later trainer attempt count as streak, not only practice.
  current = book.recordTrainerAttempt(current, trainerAttempt('run-2', T2, [correctTask()]));
  assert.equal(current.entries.length, 1);
  assert.equal(current.entries[0].correctStreak, 1);
  assert.equal(current.entries[0].settled, false);
  assert.equal(book.buildTodayRound(current.entries).length, 1, 'Nach einmal richtig noch heute dran');

  current = book.recordSimulationAttempt(current, {
    id: 'sim-2',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    completedAt: T3,
    tasks: [correctTask()],
  });
  assert.equal(current.entries[0].correctStreak, 2);
  assert.equal(current.entries[0].settled, true);
  assert.equal(current.entries[0].settledAt, T3);
  assert.equal(book.buildTodayRound(current.entries).length, 0, 'Gesessen verschwindet aus heute dran');
  assert.equal(book.filterMistakeEntries(current.entries, { query: 'Potenzregel' }).length, 1, 'Bleibt durchsuchbar in der Liste');
  assert.equal(book.mistakeBookStats(current.entries).settled, 1);

  // Practice: one correct then a wrong answer resets the streak; two correct settle again.
  current = book.applyMistakePracticeResult(current, id, false, { at: T4 });
  assert.equal(current.entries[0].settled, false);
  assert.equal(current.entries[0].correctStreak, 0);
  assert.equal(current.entries[0].wrongCount, 2);
  assert.equal(current.entries[0].lastWrongAt, T4);
  current = book.applyMistakePracticeResult(current, id, true, { at: '2026-12-24T12:00:00.000Z' });
  assert.equal(current.entries[0].correctStreak, 1);
  assert.equal(current.entries[0].settled, false);
  current = book.applyMistakePracticeResult(current, id, false, { at: '2026-12-24T13:00:00.000Z' });
  assert.equal(current.entries[0].correctStreak, 0, 'Falsch dazwischen unterbricht die Serie');
  current = book.applyMistakePracticeResult(current, id, true, { at: '2026-12-24T14:00:00.000Z' });
  current = book.applyMistakePracticeResult(current, id, true, { at: '2026-12-24T15:00:00.000Z' });
  assert.equal(current.entries[0].correctStreak, 2);
  assert.equal(current.entries[0].settled, true);
  assert.equal(current.entries[0].settledAt, '2026-12-24T15:00:00.000Z');

  // A later wrong answer makes it open again and updates "zuletzt falsch am".
  current = book.recordTrainerAttempt(current, trainerAttempt('run-3', '2026-12-24T16:00:00.000Z', [wrongTask()]));
  assert.equal(current.entries.length, 1);
  assert.equal(current.entries[0].settled, false);
  assert.equal(current.entries[0].correctStreak, 0);
  assert.equal(current.entries[0].lastWrongAt, '2026-12-24T16:00:00.000Z');
  assert.equal(current.entries[0].wrongCount, 4, '1× Trainer, 2× Übungsrunde falsch, 1× erneut falsch im Trainer');
  assert.equal(book.isMistakePracticeCorrect({ empty: false, points: 6, earnedPoints: 6 }), true);
  assert.equal(book.isMistakePracticeCorrect({ empty: false, points: 6, earnedPoints: 4 }), false);
  assert.equal(book.isMistakePracticeCorrect({ empty: true, points: 6, earnedPoints: 6 }), false);
});

test('Runde 20: bestehende Trainer- und Probeklausur-Daten werden einmal nachgetragen, Löschen bleibt', () => {
  const learning = {
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    trainerAttempts: [
      // Deliberately newest first, like the stored list; sync must process chronologically.
      {
        id: 'rec-correct-2',
        runId: 'run-new',
        subjectId: 's-math',
        topic: 'Ableitungsregeln',
        prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
        points: 6,
        answer: "f'(x) = n · x^(n−1)",
        userAnswer: "f'(x) = n · x^(n−1)",
        earnedPoints: 6,
        empty: false,
        completedAt: T3,
      },
      {
        id: 'rec-correct-1',
        runId: 'run-mid',
        subjectId: 's-math',
        topic: 'Ableitungsregeln',
        prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
        points: 6,
        answer: "f'(x) = n · x^(n−1)",
        userAnswer: "f'(x) = n · x^(n−1)",
        earnedPoints: 6,
        empty: false,
        completedAt: T2,
      },
      {
        id: 'rec-wrong',
        runId: 'run-old',
        subjectId: 's-math',
        topic: 'Ableitungsregeln',
        prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
        points: 6,
        answer: "f'(x) = n · x^(n−1)",
        userAnswer: 'x^n',
        earnedPoints: 2,
        empty: false,
        completedAt: T1,
      },
    ],
    mockAttempts: [
      {
        id: 'mock-1',
        subjectId: 's-math',
        subjectName: 'Mathematik',
        completedAt: T4,
        tasks: [
          {
            id: 'Q1',
            type: 'mc',
            topic: 'Kettenregel',
            prompt: 'Welche Regel brauchst du für f(x) = (2x + 1)^2?',
            options: ['Produktregel', 'Kettenregel', 'Quotientenregel'],
            correctIndex: 1,
            answer: 'Kettenregel',
            points: 3,
            userAnswer: 'Produktregel',
            earnedPoints: 0,
            empty: false,
          },
        ],
      },
    ],
  };
  let current = book.syncMistakeBookWithLearning(book.emptyMistakeBook(), learning);
  assert.equal(current.entries.length, 2, 'Ein Trainer-Eintrag plus eine Probeklausur-Aufgabe');
  const math = current.entries.find((entry) => entry.topic === 'Ableitungsregeln');
  assert.equal(math.subjectName, 'Mathematik', 'Fachname kommt aus learning.subjects');
  assert.equal(math.correctStreak, 2, 'Chronologie: falsch, richtig, richtig');
  assert.equal(math.settled, true);
  assert.equal(math.wrongCount, 1);
  const mock = current.entries.find((entry) => entry.topic === 'Kettenregel');
  assert.equal(mock.type, 'mc');
  assert.equal(mock.correctIndex, 1);
  assert.equal(mock.options.length, 3);
  assert.equal(mock.source, 'mock');
  assert.equal(book.syncMistakeBookWithLearning(current, learning).entries.length, 2, 'Zweiter Sync ändert nichts');

  current = book.deleteMistakeEntry(current, mock.id);
  assert.equal(current.entries.length, 1);
  const afterDelete = book.syncMistakeBookWithLearning(current, learning);
  assert.equal(afterDelete.entries.length, 1, 'Gelöschter Eintrag kommt durch alten Verlauf nicht zurück');
  assert.equal(afterDelete.entries.some((entry) => entry.topic === 'Kettenregel'), false);

  // Direct recording at trainer completion uses the same attempt signature as the
  // later sync, so a new session is never counted twice.
  const store = memory();
  const liveAttempt = {
    id: 'run-live',
    runId: 'run-live',
    subjectId: 's-math',
    completedAt: '2026-12-24T18:00:00.000Z',
    tasks: [wrongTask({ prompt: 'Direkt gespeicherte Aufgabe', topic: 'Kettenregel' })],
  };
  book.recordTrainerInStorage(liveAttempt, { subjects: learning.subjects, storage: store });
  let direct = book.loadMistakeBook(store);
  assert.equal(direct.entries.length, 1);
  assert.equal(direct.entries.find((entry) => entry.prompt === 'Direkt gespeicherte Aufgabe').subjectName, 'Mathematik');
  const syncAfterDirect = book.syncMistakeBookWithLearning(direct, {
    subjects: learning.subjects,
    trainerAttempts: [
      {
        id: 'rec-live',
        runId: 'run-live',
        subjectId: 's-math',
        topic: 'Kettenregel',
        prompt: 'Direkt gespeicherte Aufgabe',
        points: 6,
        answer: "f'(x) = n · x^(n−1)",
        userAnswer: 'x^n',
        earnedPoints: 2,
        empty: false,
        completedAt: '2026-12-24T18:00:00.000Z',
      },
    ],
    mockAttempts: [
      {
        // The public trainer also copies runs with a saved library task here.
        id: 'run-live',
        runId: 'run-live',
        subjectId: 's-math',
        subjectName: 'Mathematik',
        completedAt: '2026-12-24T18:00:00.000Z',
        tasks: [wrongTask({ prompt: 'Direkt gespeicherte Aufgabe', topic: 'Kettenregel' })],
      },
    ],
  });
  assert.equal(syncAfterDirect.entries.length, 1, 'Sync erkennt die direkt gespeicherte Aufgabe wieder');
  assert.equal(syncAfterDirect.entries.find((entry) => entry.prompt === 'Direkt gespeicherte Aufgabe').wrongCount, 1);
  assert.equal(
    syncAfterDirect.processed.some((entry) => entry.startsWith('mock:run-live:')),
    false,
    'Trainer-Kopie in mockAttempts wird nicht zusätzlich als Probeklausur gezählt',
  );
  const fullSync = book.syncMistakeBookWithLearning(syncAfterDirect, learning);
  assert.equal(fullSync.entries.length, 3, 'Nachtrag ergänzt alten Verlauf, ohne die direkte Aufgabe doppelt zu zählen');
  assert.equal(fullSync.entries.find((entry) => entry.prompt === 'Direkt gespeicherte Aufgabe').wrongCount, 1);
  direct = book.recordMockInStorage(
    {
      id: 'mock-live',
      subjectId: 's-math',
      subjectName: 'Mathematik',
      completedAt: '2026-12-24T19:00:00.000Z',
      tasks: [wrongTask({ prompt: 'Direkt gespeicherte Probeklausur', topic: 'Kettenregel' })],
    },
    { storage: store },
  );
  assert.equal(direct.entries.length, 2);
  assert.equal(direct.entries.find((entry) => entry.prompt === 'Direkt gespeicherte Probeklausur').source, 'mock');
});

test('Runde 20: „Heute dran“ – schwache Themen zuerst, lange nicht dran später, kurze Runde', () => {
  let current = book.emptyMistakeBook();
  const add = (hour, topic, prompt, completedAt) =>
    book.recordTrainerAttempt(
      current,
      trainerAttempt(`run-${hour}`, completedAt, [wrongTask({ topic, prompt })]),
    );
  current = add('1', 'Kettenregel', 'Kettenregel Aufgabe A', '2026-12-10T10:00:00.000Z');
  current = add('2', 'Ableitungsregeln', 'Ableitungsregeln alt', '2026-12-05T10:00:00.000Z');
  current = add('3', 'Ableitungsregeln', 'Ableitungsregeln neu', '2026-12-20T10:00:00.000Z');
  current = add('4', 'Stochastik', 'Stochastik 1', '2026-12-15T10:00:00.000Z');
  current = add('5', 'Stochastik', 'Stochastik 2', '2026-12-16T10:00:00.000Z');
  current = add('6', 'Stochastik', 'Stochastik 3', '2026-12-17T10:00:00.000Z');
  current = add('7', 'Stochastik', 'Stochastik 4', '2026-12-18T10:00:00.000Z');

  const stats = book.mistakeTopicStats(current.entries);
  assert.deepEqual(
    stats.map((item) => [item.title, item.openCount]),
    [['Stochastik', 4], ['Ableitungsregeln', 2], ['Kettenregel', 1]],
    'Schwächstes Thema = meiste offene Aufgaben zuerst',
  );
  const round = book.buildTodayRound(current.entries, { limit: 3 });
  assert.equal(round.length, 3, 'Kurze Runde mit höchstens drei Aufgaben');
  assert.equal(round.every((entry) => entry.topic === 'Stochastik'), true, 'Schwaches Thema zuerst');
  assert.deepEqual(
    round.map((entry) => entry.prompt),
    ['Stochastik 4', 'Stochastik 3', 'Stochastik 2'],
    'Zuletzt dran zuerst, lange nicht dran später',
  );

  // Within one topic a recently practiced task comes before one that was long not practiced.
  let practice = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    trainerAttempt('run-a', T1, [
      wrongTask({ prompt: 'Alt', topic: 'Ableitungsregeln' }),
      wrongTask({ prompt: 'Aktuell', topic: 'Ableitungsregeln' }),
    ]),
  );
  const oldEntry = practice.entries.find((entry) => entry.prompt === 'Alt');
  const recentEntry = practice.entries.find((entry) => entry.prompt === 'Aktuell');
  practice = {
    ...practice,
    entries: practice.entries.map((entry) =>
      entry.id === oldEntry.id ? { ...entry, lastPracticedAt: '2026-12-01T10:00:00.000Z' } : entry,
    ),
  };
  practice = {
    ...practice,
    entries: practice.entries.map((entry) =>
      entry.id === recentEntry.id ? { ...entry, lastPracticedAt: '2026-12-20T10:00:00.000Z' } : entry,
    ),
  };
  assert.deepEqual(
    book.buildTodayRound(practice.entries).map((entry) => entry.prompt),
    ['Aktuell', 'Alt'],
    'Aufgaben, die länger nicht dran waren, stehen später',
  );

  // A settled task disappears from the round but stays in the list/stats.
  const settledBook = book.applyMistakePracticeResult(
    book.applyMistakePracticeResult(practice, recentEntry.id, true, { at: T2 }),
    recentEntry.id,
    true,
    { at: T3 },
  );
  assert.equal(book.buildTodayRound(settledBook.entries).some((entry) => entry.id === recentEntry.id), false);
  assert.equal(book.filterMistakeEntries(settledBook.entries, {}).some((entry) => entry.id === recentEntry.id), true);
  assert.equal(book.mistakeBookStats(settledBook.entries).settled, 1);
});

test('Runde 20: Suche, Fach- und Thema-Filter mit echten Bestandszahlen', () => {
  let current = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    trainerAttempt('run-1', T1, [
      wrongTask({ topic: 'Ableitungsregeln', prompt: 'Potenzregel erklären', points: 4, earnedPoints: 0 }),
      wrongTask({ topic: 'Kettenregel', prompt: 'Verkettung ableiten', points: 4, earnedPoints: 1 }),
    ]),
  );
  current = book.recordSimulationAttempt(current, {
    id: 'sim-1',
    subjectId: 's-phys',
    subjectName: 'Physik',
    completedAt: T2,
    tasks: [wrongTask({ topic: 'Mechanik', prompt: 'Kraft und Masse', points: 3, earnedPoints: 0 })],
  });
  const first = current.entries.find((entry) => entry.prompt === 'Potenzregel erklären');
  current = book.applyMistakePracticeResult(current, first.id, true, { at: T2 });
  current = book.applyMistakePracticeResult(current, first.id, true, { at: T3 });
  assert.equal(current.entries.length, 3);
  assert.deepEqual(book.mistakeBookSubjects(current.entries), ['Mathematik', 'Physik']);
  assert.deepEqual(book.mistakeBookTopics(current.entries, 'Mathematik'), ['Ableitungsregeln', 'Kettenregel']);
  assert.equal(book.filterMistakeEntries(current.entries, { subject: 'Mathematik' }).length, 2);
  assert.equal(book.filterMistakeEntries(current.entries, { subject: 'Mathematik', topic: 'Kettenregel' }).length, 1);
  assert.equal(book.filterMistakeEntries(current.entries, { topic: 'Mechanik' }).length, 1);
  assert.equal(book.filterMistakeEntries(current.entries, { query: 'POTENZ' }).length, 1, 'Suche ignoriert Groß/klein');
  assert.equal(book.filterMistakeEntries(current.entries, { query: 'potenz' })[0].settled, true, 'Gesessene bleiben durchsuchbar');
  assert.equal(book.filterMistakeEntries(current.entries, { query: 'Kettenregel' }).length, 1, 'Suche findet auch Thema');
  assert.equal(book.filterMistakeEntries(current.entries, { query: 'Mathematik' }).length, 2, 'Suche findet auch Fach');
  assert.equal(book.filterMistakeEntries(current.entries, { subject: 'Mathematik', query: 'Kraft' }).length, 0);
  assert.deepEqual(book.mistakeBookStats(current.entries), { total: 3, open: 2, settled: 1 });
  assert.deepEqual(book.mistakeBookStats([]), { total: 0, open: 0, settled: 0 });
});

test('Runde 20: Von Hand anlegen, doppelt vermeiden, löschen, Text-Export und leeres Heft', () => {
  const emptyText = book.mistakeBookToText(book.emptyMistakeBook(), { today: '2026-12-24' });
  assert.match(emptyText, /^Fehlerheft\nStand: 24\.12\.2026\nEinträge: 0 · Offen: 0 · Gesessen: 0/);
  assert.match(emptyText, /Keine Einträge im Fehlerheft\./);
  assert.equal(book.mistakeBookStats(book.emptyMistakeBook().entries).total, 0);

  let current = book.emptyMistakeBook();
  const added = book.addManualMistakeEntry(current, manualEntry());
  assert.ok(added.entry);
  assert.equal(added.updated, false);
  current = added.book;
  assert.equal(current.entries.length, 1);
  assert.equal(current.entries[0].source, 'manual');
  assert.equal(current.entries[0].subjectName, 'Mathematik');
  assert.equal(current.entries[0].topic, 'Ableitungsregeln');
  assert.equal(current.entries[0].answer, 'Äußere Ableitung mal innere Ableitung.');
  assert.equal(book.formatMistakeDate(current.entries[0].lastWrongAt), '20.12.2026');
  assert.equal(book.formatMistakeDate(current.entries[0].createdAt), '20.12.2026');

  const duplicate = book.addManualMistakeEntry(current, manualEntry({
    prompt: '  erkläre die   KETTENREGEL in eigenen Worten. ',
    topic: 'Kettenregel',
    date: '2026-12-22',
  }));
  assert.equal(duplicate.updated, true, 'Doppelte Handeingabe aktualisiert den einen Eintrag');
  current = duplicate.book;
  assert.equal(current.entries.length, 1);
  assert.equal(current.entries[0].wrongCount, 2);
  assert.equal(current.entries[0].topic, 'Kettenregel');
  assert.equal(book.formatMistakeDate(current.entries[0].lastWrongAt), '22.12.2026');
  const invalid = book.addManualMistakeEntry(current, manualEntry({ subjectName: '', prompt: '' }));
  assert.equal(invalid.entry, null);
  assert.equal(invalid.book.entries.length, 1);

  current = book.applyMistakePracticeResult(current, current.entries[0].id, true, { at: T2 });
  current = book.applyMistakePracticeResult(current, current.entries[0].id, true, { at: T3 });
  const text = book.mistakeBookToText(current, { today: '2026-12-24' });
  assert.match(text, /Einträge: 1 · Offen: 0 · Gesessen: 1/);
  assert.match(text, /1\. Mathematik · Kettenregel/);
  assert.match(text, /Aufgabe: Erkläre die Kettenregel in eigenen Worten\./);
  assert.match(text, /Zuletzt falsch am: 22\.12\.2026/);
  assert.match(text, /Status: gesessen \(2 von 2 richtigen Antworten in Folge; 2× falsch beantwortet\)/);
  assert.match(text, /Musterlösung: Äußere Ableitung mal innere Ableitung\./);
  assert.match(text, /Quelle: Von Hand/);

  const removed = book.deleteMistakeEntry(current, current.entries[0].id);
  assert.equal(removed.entries.length, 0);
  assert.equal(book.mistakeBookStats(removed.entries).total, 0);

  // Storage roundtrip and broken storage data.
  const store = memory();
  assert.equal(book.saveMistakeBook(current, store), true);
  assert.equal(book.loadMistakeBook(store).entries.length, 1);
  store.setItem(book.MISTAKE_BOOK_KEY, '{kaputt');
  assert.deepEqual(book.loadMistakeBook(store), book.emptyMistakeBook());
  assert.equal(book.MISTAKE_BOOK_KEY, 'dayclear.mistakeBook.v1');
  assert.ok(read('app/src/mistakeBook.js').includes('demoIsolatedKey('), 'Fehlerheft ist in der Demo isoliert');
});

test('Runde 20: Modul Fehlerheft, Nachrüstung und ehrliche Einbindung', () => {
  const entry = modules.MODULE_CATALOG.find((item) => item.id === 'mistakes');
  assert.ok(entry, 'mistakes fehlt im Modulkatalog');
  assert.equal(entry.label, 'Fehlerheft');
  assert.equal(entry.group, 'school');
  assert.ok(modules.rolePreset('schueler').includes('mistakes'));
  assert.equal(modules.rolePreset('beruf').includes('mistakes'), false);
  assert.equal(modules.hasLearningModules(['today', 'mistakes']), true);

  const legacyStudent = modules.resolvePublicAccess({
    role: 'schueler',
    modules: ['today', 'learn', 'trainer', 'finalexam'],
  });
  assert.ok(legacyStudent.modules.includes('mistakes'), 'bestehende Schülerprofile bekommen das Fehlerheft einmal');
  assert.equal(legacyStudent.mistakeBookChoice, false);
  const chosenOff = modules.resolvePublicAccess({
    role: 'schueler',
    modules: ['today', 'learn', 'trainer', 'finalexam'],
    mistakeBookChoice: true,
  });
  assert.equal(chosenOff.modules.includes('mistakes'), false, 'bewusste Auswahl bleibt erhalten');
  const beruf = modules.resolvePublicAccess({ role: 'beruf', modules: ['today', 'learn', 'trainer'] });
  assert.equal(beruf.modules.includes('mistakes'), false);

  assert.ok(read('app/src/moduleUi.jsx').includes('mistakes: BookX'));
  assert.ok(read('app/src/navigation.js').includes("mistakes: 'Falsche Aufgaben sammeln und üben'"));
  assert.ok(read('app/src/app/lazyViews.js').includes("MistakeBookView = lazy(() => import('../MistakeBookView.jsx'))"));
  const views = read('app/src/app/AppViews.jsx');
  assert.ok(views.includes("view === 'mistakes'"));
  assert.ok(views.includes('<MistakeBookView state={state} today={today} />'));
  assert.ok(read('app/src/mistakeBook.js').includes('recordSimulationInStorage'));
  assert.ok(read('app/src/mistakeBook.js').includes('recordTrainerInStorage'));
  assert.ok(read('app/src/mistakeBook.js').includes('recordMockInStorage'));
  const sim = read('app/src/ExamSimulation.jsx');
  assert.ok(sim.includes('recordSimulationInStorage(attempt)'));
  assert.ok(sim.includes("from './mistakeBook.js'"));
  const mock = read('app/src/PublicMockExam.jsx');
  assert.ok(mock.includes('recordMockInStorage(attempt)'), 'Probeklausur schreibt falsche Aufgaben direkt ins Fehlerheft');
  const trainerPatch = PUBLIC_VIEW_PATCHES.find((entry) => entry.file.endsWith('LearnTrainer.jsx'));
  const patchedTrainer = trainerPatch.patch(read('src/components/learn/LearnTrainer.jsx'));
  assert.ok(
    patchedTrainer.includes('recordTrainerInStorage(attempt, { subjects: learning?.subjects || [] })'),
    'Prüfungstrainer schreibt falsche Aufgaben direkt ins Fehlerheft',
  );
  assert.ok(read('app/src/App.jsx').includes('mistakeBookChoice: true'));
  assert.ok(read('app/src/App.jsx').split('\n').length < 1200, 'App.jsx bleibt unter 1200 Zeilen');
});

test('Runde 20: UI, Barrierefreiheit, helle/dunkle Lesbarkeit und 390-px-CSS verankert', () => {
  const view = read('app/src/MistakeBookView.jsx');
  for (const snippet of [
    'data-mistake-book',
    'data-mistake-start',
    'data-mistake-today-list',
    'data-mistake-weak-topics',
    'data-mistake-search',
    'data-mistake-filter-subject',
    'data-mistake-filter-topic',
    'data-mistake-filter-reset',
    'data-mistake-list',
    'data-mistake-entry',
    'data-mistake-empty',
    'data-mistake-no-hits',
    'data-mistake-add-toggle',
    'data-mistake-add-form',
    'data-mistake-add-save',
    'data-mistake-export',
    'data-mistake-delete-confirm',
    'data-mistake-delete-cancel',
    'data-mistake-practice',
    'data-mistake-practice-answer',
    'data-mistake-practice-check',
    'data-mistake-practice-feedback',
    'data-mistake-practice-next',
    'data-mistake-practice-summary',
    'data-mistake-practice-close',
    'aria-expanded',
    'aria-live="polite"',
    'role="search"',
    'role="status"',
    'aria-label={`Eintrag löschen:',
    "import Modal from '../../src/components/Modal.jsx';",
    'syncMistakeBookWithLearning',
    'mistakeBookToText',
  ]) {
    assert.ok(view.includes(snippet), `MistakeBookView.jsx enthält ${snippet}`);
  }
  assert.equal(view.includes('style={{'), false, 'Keine Inline-Styles in der App');
  assert.equal(view.includes('style="'), false, 'Keine Inline-Styles in der App');

  const css = read('app/src/css/mistakeBook.css');
  for (const snippet of [
    '.mistakes-view',
    '.dc-mb-hero',
    '.dc-mb-today__list',
    '.dc-mb-entry',
    '.dc-mb-empty',
    '.dc-mb-feedback',
    ":focus-visible",
    "html[data-design='dayclear'][data-dc-theme='light'] .mistakes-view",
    "html[data-design='dayclear'][data-dc-theme='light'] .dc-mb-practice",
    '@media (max-width: 760px)',
    'min-height: 44px',
    'overflow-wrap: anywhere',
    '@media (prefers-reduced-motion: reduce)',
  ]) {
    assert.ok(css.includes(snippet), `mistakeBook.css enthält ${snippet}`);
  }
  assert.ok(css.includes('--mb-good-ink: #1d614d'));
  assert.ok(css.includes('--mb-bad-ink: #7c2530'));
  assert.equal(/style=/.test(css), false);

  // R19 focus fix verified in Firefox and WebKit is anchored in source.
  const sim = read('app/src/ExamSimulation.jsx');
  for (const snippet of [
    'pendingDialogFocusRef',
    'leaveButtonRef',
    'submitButtonRef',
    'ref={leaveButtonRef}',
    'ref={submitButtonRef}',
    "target?.hasAttribute?.('data-exam-sim-submit')",
    "target?.hasAttribute?.('data-exam-sim-leave')",
  ]) {
    assert.ok(sim.includes(snippet), `ExamSimulation.jsx enthält Fokus-Fix ${snippet}`);
  }
  assert.ok(
    read('package.json').includes('server/tests/round20.test.mjs'),
    'round20.test.mjs ist in npm test eingetragen',
  );
});
