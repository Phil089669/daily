import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  EXERCISE_DIFFICULTIES,
  EXERCISE_SUBJECTS,
  MAX_ROUND_ITEMS,
  buildExerciseBank,
  buildExerciseRound,
  createExerciseRunId,
  difficultyLabel,
  dueExercises,
  exerciseStats,
  exerciseSubjectNameForId,
  exerciseTopics,
  filterExercises,
  formatExerciseDate,
  gradeExerciseRound,
  nextExerciseReviewDate,
  validateExerciseBank,
  validateExerciseItem,
} from '../../app/src/uebungen.js';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import {
  buildTodayRound,
  loadMistakeBook,
  recordTrainerInStorage,
  syncMistakeBookWithLearning,
} from '../../app/src/mistakeBook.js';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(readSource(file));

const files = ['mathematik.json', 'deutsch.json', 'englisch.json'];
const rawByFile = Object.fromEntries(
  files.map((file) => [file, readJson(`src/data/uebungen/${file}`)]),
);
// R30-Regression: die alten 204 Aufgaben aus Klasse 9/10 bleiben unverändert.
const rawBank = files.flatMap((file) => rawByFile[file]).filter((item) => [9, 10].includes(item.klasse));
const bank = buildExerciseBank(rawBank);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function pickQuestions() {
  const firstMath = bank.find((item) => item.fachKey === 'mathematik');
  const firstGerman = bank.find((item) => item.fachKey === 'deutsch');
  const firstEnglish = bank.find((item) => item.fachKey === 'englisch');
  return [firstMath, firstGerman, firstEnglish];
}

test('Runde 30: Übungsbestand hat mindestens 90 gültige Aufgaben in drei JSON-Dateien', () => {
  for (const file of files) {
    assert.ok(Array.isArray(rawByFile[file]), `${file} ist keine JSON-Liste.`);
    assert.ok(rawByFile[file].length > 0, `${file} ist leer.`);
  }
  assert.ok(bank.length >= 90, `Nur ${bank.length} Aufgaben im Bestand.`);
  assert.equal(bank.length, rawBank.length, 'Der Bestand enthält ungültige Aufgaben.');
  assert.equal(rawBank.length, 204);
  const result = validateExerciseBank(rawBank);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
});

test('Runde 30: Jede Aufgabe hat Pflichtfelder und genau eine richtige Antwort', () => {
  for (const raw of rawBank) {
    const label = raw.id || raw.frage;
    assert.deepEqual(validateExerciseItem(raw), [], `${label} ist ungültig.`);
    assert.ok([9, 10].includes(raw.klasse), `${label}: Klasse muss 9 oder 10 sein.`);
    assert.ok(['Mathematik', 'Deutsch', 'Englisch'].includes(raw.fach), `${label}: Fach fehlt.`);
    assert.ok(['leicht', 'mittel', 'schwer'].includes(raw.schwierigkeit), `${label}: Schwierigkeit.`);
    assert.equal(raw.antworten.length, 4, `${label}: vier Antwortmöglichkeiten nötig.`);
    assert.ok(Number.isInteger(raw.richtig) && raw.richtig >= 0 && raw.richtig <= 3);
    assert.equal(
      new Set(raw.antworten).size,
      4,
      `${label}: Antwortmöglichkeiten müssen unterschiedlich sein.`,
    );
    assert.ok(typeof raw.frage === 'string' && raw.frage.trim().length >= 8, `${label}: Frage fehlt.`);
    assert.ok(
      typeof raw.erklaerung === 'string' && raw.erklaerung.trim().length >= 20,
      `${label}: Erklärung fehlt.`,
    );
  }
});

test('Runde 30: Jede Mathe-Aufgabe hat einen Rechenweg mit Schritten', () => {
  const math = rawBank.filter((item) => item.fach === 'Mathematik');
  assert.ok(math.length >= 30);
  for (const item of math) {
    assert.ok(item.erklaerung.startsWith('Rechenweg:'), `${item.id}: Rechenweg fehlt.`);
    assert.ok(item.erklaerung.includes('→'), `${item.id}: Rechenweg-Schritte fehlen.`);
  }
});

test('Runde 30: Keine doppelten IDs und keine doppelten Fragen', () => {
  const ids = rawBank.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  const normalize = (text) =>
    String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const questions = rawBank.map((item) => normalize(item.frage));
  assert.equal(new Set(questions).size, questions.length);
});

test('Runde 30: Jede Datei gehört zu ihrem Fach und die Verteilung stimmt', () => {
  for (const [file, fach] of [
    ['mathematik.json', 'Mathematik'],
    ['deutsch.json', 'Deutsch'],
    ['englisch.json', 'Englisch'],
  ]) {
    assert.ok(rawByFile[file].every((item) => item.fach === fach), `${file} enthält ein anderes Fach.`);
  }
  const stats = exerciseStats(bank);
  assert.equal(stats.total, 204);
  assert.deepEqual(
    stats.bySubject.map((entry) => [entry.fach, entry.count]),
    [
      ['Mathematik', 72],
      ['Deutsch', 66],
      ['Englisch', 66],
    ],
  );
  assert.deepEqual(
    stats.bySubject.flatMap((entry) => entry.topics.map((topic) => [entry.fach, topic.thema, topic.count])),
    [
      ['Mathematik', 'Lineare Gleichungen', 12],
      ['Mathematik', 'Quadratische Funktionen', 16],
      ['Mathematik', 'Satz des Pythagoras', 12],
      ['Mathematik', 'Prozent- und Zinsrechnung', 12],
      ['Mathematik', 'Wahrscheinlichkeit', 8],
      ['Mathematik', 'Trigonometrie', 8],
      ['Mathematik', 'Lineare Funktionen', 4],
      ['Deutsch', 'Rechtschreibung & Zeichensetzung', 18],
      ['Deutsch', 'Grammatik & Satzglieder', 18],
      ['Deutsch', 'Wortschatz & Stil', 15],
      ['Deutsch', 'Leseverstehen & Texte', 15],
      ['Englisch', 'Tenses', 18],
      ['Englisch', 'Questions & Conditionals', 8],
      ['Englisch', 'Passive & Reported Speech', 8],
      ['Englisch', 'Vocabulary', 16],
      ['Englisch', 'Reading & Everyday English', 16],
    ],
  );
  assert.equal(stats.byKlasse.find((entry) => entry.klasse === 9).count, 96);
  assert.equal(stats.byKlasse.find((entry) => entry.klasse === 10).count, 108);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'leicht').count, 58);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'mittel').count, 97);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'schwer').count, 49);
});

test('Runde 30: Filter nach Fach, Thema und Schwierigkeit greift zusammen', () => {
  assert.equal(filterExercises(bank, { fach: 'Mathematik' }).length, 72);
  assert.equal(filterExercises(bank, { fach: 'Deutsch' }).length, 66);
  assert.equal(filterExercises(bank, { fach: 'Englisch' }).length, 66);
  assert.equal(filterExercises(bank, { schwierigkeit: 'leicht' }).length, 58);
  const englishTenses = filterExercises(bank, {
    fach: 'Englisch',
    thema: 'Tenses',
    schwierigkeit: 'leicht',
  });
  assert.ok(englishTenses.length > 0);
  assert.ok(englishTenses.every((item) => item.fach === 'Englisch'));
  assert.ok(englishTenses.every((item) => item.thema === 'Tenses'));
  assert.ok(englishTenses.every((item) => item.schwierigkeit === 'leicht'));
  assert.equal(
    filterExercises(bank, { fach: 'Mathematik', thema: 'Tenses' }).length,
    0,
  );
  assert.deepEqual(
    exerciseTopics(bank, 'Deutsch'),
    ['Rechtschreibung & Zeichensetzung', 'Grammatik & Satzglieder', 'Wortschatz & Stil', 'Leseverstehen & Texte'],
  );
  assert.equal(exerciseTopics(bank, '').length, 16);
  assert.ok(EXERCISE_SUBJECTS.every((subject) => subject.fach && subject.subjectId));
  assert.ok(EXERCISE_DIFFICULTIES.every((level) => difficultyLabel(level.id) === level.label));
});

test('Runde 30: Eine Runde hat höchstens 10 Aufgaben und hält sich an den Filter', () => {
  assert.equal(MAX_ROUND_ITEMS, 10);
  const mixed = buildExerciseRound(bank, {});
  assert.equal(mixed.length, 10);
  assert.deepEqual(
    [...new Set(mixed.map((item) => item.fachKey))].sort(),
    ['deutsch', 'englisch', 'mathematik'],
    'Eine Runde ohne Fachfilter mischt alle drei Fächer.',
  );
  const big = buildExerciseRound(bank, { limit: 50 });
  assert.equal(big.length, 10);
  const math = buildExerciseRound(bank, { fach: 'Mathematik', schwierigkeit: 'schwer', limit: 25 });
  assert.ok(math.length > 0 && math.length <= 10);
  assert.ok(math.every((item) => item.fach === 'Mathematik' && item.schwierigkeit === 'schwer'));
});

test('Runde 30: Nur wirklich fällige Wiederholungen erscheinen als fällig', () => {
  const today = '2026-12-25';
  const reviews = [
    { subjectId: 'bank-mathematik', topic: 'Lineare Gleichungen', nextDueDate: '2026-12-25' },
    { subjectId: 'bank-deutsch', topic: 'Tenses', nextDueDate: '2026-12-24' },
    { subjectId: 'bank-englisch', topic: 'Tenses', nextDueDate: '2026-12-25' },
    { subjectId: 'bank-englisch', topic: 'Vocabulary', nextDueDate: '2026-12-26' },
    { subjectId: 'subject-user-1', topic: 'Lineare Gleichungen', nextDueDate: '2026-12-20' },
  ];
  const due = dueExercises(bank, reviews, today);
  assert.equal(due.length, 12 + 18);
  assert.ok(due.every((item) => item.subjectId === 'bank-mathematik' || (item.subjectId === 'bank-englisch' && item.thema === 'Tenses')));
  assert.equal(dueExercises(bank, [], today).length, 0);
  assert.equal(dueExercises(bank, reviews, '').length, 0);
  const round = buildExerciseRound(bank, { dueOnly: true, reviews, today });
  assert.equal(round.length, 10);
  assert.ok(round.every((item) => item.thema === 'Lineare Gleichungen' || item.thema === 'Tenses'));
});

test('Runde 30: Gemischte Runde wird richtig bewertet und pro Fach gespeichert', () => {
  const items = pickQuestions();
  const answers = {
    [items[0].id]: items[0].richtig,
    [items[1].id]: (items[1].richtig + 1) % 4,
    [items[2].id]: items[2].richtig,
  };
  const outcome = gradeExerciseRound({
    items,
    answers,
    runId: 'bank-test',
    now: '2026-12-25T10:00:00.000Z',
    today: '2026-12-25',
  });
  assert.equal(outcome.total, 3);
  assert.equal(outcome.correct, 2);
  assert.equal(outcome.wrong, 1);
  assert.equal(outcome.attempts.length, 3);
  assert.deepEqual(
    outcome.attempts.map((attempt) => attempt.subjectId).sort(),
    ['bank-deutsch', 'bank-englisch', 'bank-mathematik'],
  );
  const wrongItem = items[1];
  const wrongAttempt = outcome.attempts.find((attempt) => attempt.subjectId === wrongItem.subjectId);
  const wrongTask = wrongAttempt.tasks[0];
  assert.equal(wrongTask.type, 'mc');
  assert.equal(wrongTask.options.length, 4);
  assert.equal(wrongTask.correctIndex, wrongItem.richtig);
  assert.equal(wrongTask.prompt, wrongItem.frage);
  assert.equal(wrongTask.explanation, wrongItem.erklaerung);
  assert.equal(wrongTask.earnedPoints, 0);
  assert.equal(wrongTask.points, 1);
  assert.equal(wrongTask.userAnswer, wrongItem.antworten[(wrongItem.richtig + 1) % 4]);
  assert.equal(wrongAttempt.reviewEntries[0].pct, 0);
  const correctRecord = outcome.records.find((record) => record.topic === items[0].thema && record.subjectId === items[0].subjectId);
  assert.equal(correctRecord.earnedPoints, 1);
  assert.equal(correctRecord.type, 'mc');
  assert.equal(correctRecord.explanation, items[0].erklaerung);
  assert.equal(outcome.attempts.find((attempt) => attempt.subjectId === 'bank-mathematik').reviewEntries[0].pct, 100);
  assert.equal(outcome.attempts.find((attempt) => attempt.subjectId === 'bank-englisch').reviewEntries[0].pct, 100);
});

test('Runde 30: Nicht beantwortete Aufgaben werden nicht als Fehler gespeichert', () => {
  const item = bank[0];
  const outcome = gradeExerciseRound({
    items: [item],
    answers: {},
    runId: 'bank-empty',
    now: '2026-12-25T10:00:00.000Z',
    today: '2026-12-25',
  });
  assert.equal(outcome.correct, 0);
  assert.equal(outcome.records[0].empty, true);
  assert.equal(outcome.records[0].userAnswer, '');
  const storage = memoryStorage();
  recordTrainerInStorage(outcome.attempts[0], { subjectName: outcome.attempts[0].subjectName, storage });
  assert.equal(loadMistakeBook(storage).entries.length, 0);
});

test('Runde 30: Ergebnisse laufen über die vorhandene Wiederholung (1/3/7 Tage)', () => {
  const items = pickQuestions();
  const answers = {
    [items[0].id]: items[0].richtig,
    [items[1].id]: (items[1].richtig + 1) % 4,
    [items[2].id]: items[2].richtig,
  };
  const outcome = gradeExerciseRound({
    items,
    answers,
    runId: 'bank-review',
    now: '2026-12-25T10:00:00.000Z',
    today: '2026-12-25',
  });
  const firstReviews = updateTrainerReviews([], outcome.reviewEntries, {
    today: '2026-12-25',
    at: outcome.completedAt,
  });
  assert.equal(firstReviews.length, 3);
  assert.ok(firstReviews.every((review) => review.nextDueDate === '2026-12-26'));
  assert.ok(firstReviews.every((review) => review.step === 1));
  assert.equal(dueExercises(bank, firstReviews, '2026-12-25').length, 0);
  // All tasks of the three due topics become due: 12 math + 18 German + 18 English.
  const dueAll = dueExercises(bank, firstReviews, '2026-12-26');
  assert.equal(dueAll.length, 48);
  assert.equal(nextExerciseReviewDate(firstReviews, outcome.reviewEntries), '2026-12-26');
  assert.equal(formatExerciseDate('2026-12-26'), '26.12.2026');

  const dueRound = buildExerciseRound(bank, { dueOnly: true, reviews: firstReviews, today: '2026-12-26' });
  assert.equal(dueRound.length, 10);

  // A strong repeat when due moves the topic from 1 to 3 days.
  const strongOutcome = gradeExerciseRound({
    items: dueAll,
    answers: Object.fromEntries(dueAll.map((item) => [item.id, item.richtig])),
    runId: 'bank-review-2',
    now: '2026-12-26T10:00:00.000Z',
    today: '2026-12-26',
  });
  const secondReviews = updateTrainerReviews(firstReviews, strongOutcome.reviewEntries, {
    today: '2026-12-26',
    at: strongOutcome.completedAt,
  });
  assert.ok(secondReviews.every((review) => review.step === 2));
  assert.ok(secondReviews.every((review) => review.nextDueDate === '2026-12-29'));
  assert.equal(dueExercises(bank, secondReviews, '2026-12-28').length, 0);
  assert.equal(dueExercises(bank, secondReviews, '2026-12-29').length, 48);

  // A weak repeat drops back to the first step (tomorrow).
  const weakOutcome = gradeExerciseRound({
    items: [dueAll[0]],
    answers: { [dueAll[0].id]: (dueAll[0].richtig + 1) % 4 },
    runId: 'bank-review-3',
    now: '2026-12-29T10:00:00.000Z',
    today: '2026-12-29',
  });
  const thirdReviews = updateTrainerReviews(secondReviews, weakOutcome.reviewEntries, {
    today: '2026-12-29',
    at: weakOutcome.completedAt,
  });
  const weakReview = thirdReviews.find((review) => review.subjectId === dueAll[0].subjectId && review.topic === dueAll[0].thema);
  assert.equal(weakReview.step, 1);
  assert.equal(weakReview.nextDueDate, '2026-12-30');
});

test('Runde 30: Falsche Antworten landen mit Erklärung im Fehlerheft', () => {
  const items = pickQuestions();
  const answers = {
    [items[0].id]: items[0].richtig,
    [items[1].id]: (items[1].richtig + 1) % 4,
    [items[2].id]: (items[2].richtig + 2) % 4,
  };
  const outcome = gradeExerciseRound({
    items,
    answers,
    runId: 'bank-mistakes',
    now: '2026-12-25T10:00:00.000Z',
    today: '2026-12-25',
  });
  const storage = memoryStorage();
  for (const attempt of outcome.attempts) {
    recordTrainerInStorage(attempt, { subjectName: attempt.subjectName, storage });
  }
  const book = loadMistakeBook(storage);
  assert.equal(book.entries.length, 2);
  const names = Object.fromEntries(book.entries.map((entry) => [entry.subjectId, entry.subjectName]));
  assert.equal(names['bank-deutsch'], 'Deutsch');
  assert.equal(names['bank-englisch'], 'Englisch');
  const entry = book.entries.find((item) => item.subjectId === 'bank-deutsch');
  const source = items[1];
  assert.equal(entry.type, 'mc');
  assert.deepEqual(entry.options, source.antworten);
  assert.equal(entry.correctIndex, source.richtig);
  assert.equal(entry.answer, `${String.fromCharCode(65 + source.richtig)}) ${source.antworten[source.richtig]}`);
  assert.equal(entry.explanation, source.erklaerung);
  assert.equal(entry.source, 'trainer');
  assert.equal(entry.topic, source.thema);
  assert.equal(entry.prompt, source.frage);
  const practice = buildTodayRound(book.entries, { limit: 3, today: '2026-12-26' });
  assert.equal(practice.length, 2);
  assert.ok(practice.every((task) => task.type === 'mc' && task.options.length === 4));

  // The same records from the trainer history sync into the mistake book
  // with the right subject names, even when no own subject exists.
  const synced = syncMistakeBookWithLearning({}, { subjects: [], trainerAttempts: outcome.records });
  assert.equal(synced.entries.length, 2);
  assert.deepEqual(
    synced.entries.map((item) => item.subjectName).sort(),
    ['Deutsch', 'Englisch'],
  );
  assert.ok(synced.entries.every((item) => item.type === 'mc' && item.explanation.length > 20));
  assert.equal(exerciseSubjectNameForId('bank-mathematik'), 'Mathematik');
  assert.equal(exerciseSubjectNameForId('bank-deutsch'), 'Deutsch');
  assert.equal(exerciseSubjectNameForId('bank-englisch'), 'Englisch');
});

test('Runde 30: Bank ist im Prüfungstrainer eingebunden, ohne neuen Reiter', () => {
  const patch = readSource('app/publicViewPatch.js');
  assert.ok(patch.includes("import PublicExerciseBank from '../../../app/src/PublicExerciseBank.jsx';"));
  assert.ok(patch.includes('Noch kein eigenes Fach'));
  assert.ok(patch.includes('<PublicExerciseBank'));
  assert.match(
    patch,
    /bankSubjectIds = new Set\(\['bank-mathematik', 'bank-deutsch', 'bank-englisch', 'bank-physik', 'bank-biologie', 'bank-geschichte'\]\)/,
  );
  assert.match(patch, /type: 'mc'/);
  const component = readSource('app/src/PublicExerciseBank.jsx');
  assert.ok(component.includes('data-exercise-bank'));
  assert.ok(component.includes('data-bank-filter="fach"'));
  assert.ok(component.includes('data-bank-filter="thema"'));
  assert.ok(component.includes('data-bank-filter="schwierigkeit"'));
  assert.ok(component.includes('data-bank-due'));
  assert.ok(component.includes('recordTrainerInStorage'));
  assert.ok(component.includes('updateTrainerReviews'));
  assert.ok(component.includes('onNavigate(\'mistakes\')'));
  assert.equal(component.includes('learnApi'), false, 'Die Übungen dürfen keine KI aufrufen.');
  assert.equal(component.includes('fetch('), false, 'Die Übungen brauchen kein Netz.');
  const modules = readSource('app/src/modules.js');
  assert.equal(modules.includes('bank'), false, 'Es gibt keinen neuen Reiter für die Übungen.');
  const mistakeView = readSource('app/src/MistakeBookView.jsx');
  assert.ok(mistakeView.includes('entry.explanation'));
  assert.ok(mistakeView.includes('dc-mb-entry__explain'));
  const polish = readSource('app/src/publicPolish.css');
  for (const marker of ['.dc-bank', '.dc-bank-option.is-correct', '.dc-bank-due', '@media (max-width: 420px)', 'prefers-reduced-motion']) {
    assert.ok(polish.includes(marker), `${marker} fehlt im R30-CSS.`);
  }
});

test('Runde 30: Keine Werbefloskeln in Fragen, Erklärungen und Oberfläche', () => {
  const banned = [/revolutionär/i, /ganz einfach/i, /mühelos/i, /blitzschnell/i, /Traumnote/i, /KI-generiert/i];
  for (const item of rawBank) {
    for (const pattern of banned) {
      assert.equal(pattern.test(`${item.frage} ${item.erklaerung}`), false, `${item.id}: Floskel ${pattern}.`);
    }
  }
  const component = readSource('app/src/PublicExerciseBank.jsx');
  for (const pattern of banned) {
    assert.equal(pattern.test(component), false, `Oberfläche enthält Floskel ${pattern}.`);
  }
});

test('Runde 30: Lauf-ID und Dateiformat sind stabil', () => {
  const id = createExerciseRunId('bank', '2026-12-25T10:00:00.000Z');
  assert.match(id, /^bank-[a-z0-9]+-[a-z0-9]+$/);
  assert.equal(formatExerciseDate(''), '');
  assert.equal(formatExerciseDate('2026-01-09'), '09.01.2026');
  assert.ok(readdirSync(path.join(root, 'src/data/uebungen')).includes('mathematik.json'));
});
