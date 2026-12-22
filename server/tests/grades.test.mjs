import test from 'node:test';
import assert from 'node:assert/strict';

// These tests cover the public Dayclear app behaviour (history and rich
// grading fields are gated behind IS_PUBLIC_APP).
globalThis.__TAGESKLAR_VARIANT__ = 'public';

const {
  GRADE_SCALE,
  appendGradeHistory,
  buildHistoryEntry,
  compareGradeResults,
  ensureTaskRubric,
  evaluateAttemptSummary,
  evaluateQuizSummary,
  evaluateTaskGrade,
  findPreviousAttemptResult,
  findPreviousTaskResult,
  formatGrade,
  gradeForPercent,
  gradeHistorySeries,
  gradeHistorySummary,
  normalizeGradedCriteria,
  normalizeGradeHistory,
  normalizeRubric,
  taskKeyFor,
} = await import('../../src/lib/grades.js');
const { normalizeMockExam, normalizeMockGrade } = await import('../../src/lib/browserAi.js');
const {
  applyMockAttempt,
  applyQuizAttempt,
  artifactMockAttempts,
  libraryStorageSummary,
  removeLibraryArtifact,
  renameLibraryArtifact,
  createMockArtifact,
} = await import('../../src/lib/library.js');
const { normalizeLearning } = await import('../../src/lib/learning.js');

// ---------------------------------------------------------------------------
// Punkte, Notenschlüssel und Erwartungshorizont
// ---------------------------------------------------------------------------

test('Notenschlüssel: Grenzen und sichtbarer Punkteschlüssel 87 von 100 = Note 2', () => {
  assert.deepEqual(
    GRADE_SCALE.map((entry) => [entry.grade, entry.minPercent]),
    [
      [1, 92],
      [2, 81],
      [3, 67],
      [4, 50],
      [5, 30],
      [6, 0],
    ],
  );
  const cases = [
    [100, 1],
    [92, 1],
    [91, 2],
    [87, 2],
    [81, 2],
    [80, 3],
    [67, 3],
    [66, 4],
    [50, 4],
    [49, 5],
    [30, 5],
    [29, 6],
    [0, 6],
  ];
  for (const [percent, grade] of cases) {
    assert.equal(gradeForPercent(percent).grade, grade, `${percent} %`);
  }
  assert.equal(gradeForPercent(87).label, 'gut');
  assert.equal(formatGrade(2), 'Note 2');
  assert.equal(formatGrade(null), 'Keine Note');
});

test('Erwartungshorizont: Kriterien ergeben immer genau die Aufgabenpunkte', () => {
  const defaultTask = { points: 8, topic: 'Satz des Pythagoras', prompt: 'Berechne die Hypotenuse.', answer: 'c = 5 cm' };
  const rubric = ensureTaskRubric(defaultTask);
  assert.equal(rubric.some((entry) => entry.criterion === 'Rechenweg'), true);
  assert.equal(rubric.reduce((sum, entry) => sum + entry.maxPoints, 0), 8);
  assert.equal(rubric.every((entry) => entry.maxPoints >= 0.5), true);
  assert.equal(rubric.every((entry) => entry.expectation.length > 10), true);

  const weighted = normalizeRubric(
    [
      { criterion: 'Inhalt', maxPoints: 4, expectation: 'Kernaussage richtig.' },
      { criterion: 'Vollständigkeit', maxPoints: 2 },
      { criterion: 'Fachbegriffe', maxPoints: 1 },
      { criterion: 'Aufbau', maxPoints: 1 },
    ],
    { points: 8 },
  );
  assert.deepEqual(
    weighted.map((entry) => [entry.criterion, entry.maxPoints]),
    [
      ['Inhalt', 4],
      ['Vollständigkeit', 2],
      ['Fachbegriffe', 1],
      ['Aufbau', 1],
    ],
  );

  const scaled = normalizeRubric(
    [
      { criterion: 'Inhalt', maxPoints: 99 },
      { criterion: 'Aufbau', maxPoints: 1 },
    ],
    { points: 6.5 },
  );
  assert.equal(scaled.reduce((sum, entry) => sum + entry.maxPoints, 0), 6.5);

  const generated = normalizeMockExam(
    {
      title: 'Arbeit',
      durationMinutes: 30,
      tasks: [
        {
          topic: 'Pythagoras',
          prompt: 'Berechne c.',
          points: 4,
          criteria: [
            { criterion: 'Rechenweg', maxPoints: 2, expectation: 'Zwischenschritt zeigen.' },
            { criterion: 'Inhalt', maxPoints: 1 },
            { criterion: 'Fachbegriffe', maxPoints: 1 },
          ],
          answer: 'c = 5 cm',
        },
        { topic: 'Satz', prompt: 'Erkläre.', points: 3, answer: 'Im rechtwinkligen Dreieck.' },
        { topic: 'Satz', prompt: 'Nenne ein Beispiel.', points: 2, answer: '3-4-5.' },
      ],
    },
    [],
  );
  assert.equal(generated.value.tasks[0].criteria.length, 3);
  assert.equal(generated.value.tasks[0].criteria.reduce((sum, entry) => sum + entry.maxPoints, 0), 4);
  assert.equal(generated.value.tasks[0].criteria[0].expectation, 'Zwischenschritt zeigen.');
  assert.equal(generated.value.tasks[1].criteria.reduce((sum, entry) => sum + entry.maxPoints, 0), 3);
});

// ---------------------------------------------------------------------------
// Bewertung, Hinweise und leere Antworten
// ---------------------------------------------------------------------------

test('Aufgabe bewerten: Punkte, Prozent, Note, Urteil, Begründung und konkrete Hinweise', () => {
  const task = {
    id: 'T1',
    points: 10,
    topic: 'Ableitungen',
    prompt: 'Leite f(x) = x² ab.',
    answer: 'f′(x) = 2x.',
    userAnswer: 'f′(x) = 2x, weil der Exponent nach vorne kommt.',
    answerCriteria: undefined,
  };
  const rubric = ensureTaskRubric(task);
  const criteria = rubric.map((entry, index) => ({
    criterion: entry.criterion,
    maxPoints: entry.maxPoints,
    points: index === 0 ? entry.maxPoints : Math.max(0, entry.maxPoints - 0.5),
  }));
  const earned = criteria.reduce((sum, entry) => sum + entry.points, 0);

  const result = evaluateTaskGrade({
    task,
    earnedPoints: earned,
    criteria,
    verdict: 'Die Ableitung ist richtig, die Erklärung bleibt knapp.',
    reason: 'Die Regel wird korrekt angewandt, aber der Zwischenschritt fehlt.',
    strengths: ['Die Regel für Potenzen stimmt.'],
    improvements: ['Schreibe den Zwischenschritt auf.'],
    example: 'Beispielsatz: f(x) = x² wird zu f′(x) = 2·x^(2−1) = 2x.',
  });
  assert.equal(result.empty, false);
  assert.equal(result.points, earned);
  assert.equal(result.maxPoints, 10);
  assert.equal(result.percent, Math.round((earned / 10) * 100));
  assert.equal(result.grade, gradeForPercent(result.percent).grade);
  assert.equal(result.verdict, 'Die Ableitung ist richtig, die Erklärung bleibt knapp.');
  assert.equal(result.reason, 'Die Regel wird korrekt angewandt, aber der Zwischenschritt fehlt.');
  assert.equal(result.criteria.reduce((sum, entry) => sum + entry.earnedPoints, 0), earned);
  assert.equal(result.criteria.every((entry) => entry.earnedPoints <= entry.maxPoints), true);
  assert.equal(result.strengths.includes('Die Regel für Potenzen stimmt.'), true);
  assert.equal(result.improvements.includes('Schreibe den Zwischenschritt auf.'), true);
  assert.match(result.example, /Beispielsatz/);

  // Gleiche Maßstäbe: dieselbe Eingabe ergibt dasselbe Ergebnis.
  const again = evaluateTaskGrade({
    task,
    earnedPoints: earned,
    criteria,
    verdict: 'Die Ableitung ist richtig, die Erklärung bleibt knapp.',
    reason: 'Die Regel wird korrekt angewandt, aber der Zwischenschritt fehlt.',
    strengths: ['Die Regel für Potenzen stimmt.'],
    improvements: ['Schreibe den Zwischenschritt auf.'],
    example: 'Beispielsatz: f(x) = x² wird zu f′(x) = 2·x^(2−1) = 2x.',
  });
  assert.deepEqual(again, result);

  // Ohne KI-Felder bleiben Urteil und Hinweise deterministisch ergänzt.
  const fallback = evaluateTaskGrade({
    task: { ...task, userAnswer: 'x²' },
    earnedPoints: 3,
    criteria: null,
  });
  assert.equal(fallback.points, 3);
  assert.equal(fallback.grade, 5);
  assert.ok(fallback.verdict.length > 10);
  assert.ok(fallback.reason.length > 10);
  assert.ok(fallback.strengths.length >= 1);
  assert.ok(fallback.improvements.length >= 1);
  assert.equal(fallback.criteria.reduce((sum, entry) => sum + entry.earnedPoints, 0), 3);
});

test('Leere Antwort: 0 Punkte, ruhiger Hinweis und keine erfundene Note', () => {
  const task = { id: 'T1', points: 8, topic: 'Satz', prompt: 'Erkläre den Satz.', answer: 'a² + b² = c²', userAnswer: '   ' };
  const result = evaluateTaskGrade({
    task,
    earnedPoints: 8,
    criteria: [{ criterion: 'Inhalt', maxPoints: 8, points: 8 }],
    verdict: 'Erfundenes Lob.',
    strengths: ['Erfunden.'],
  });
  assert.equal(result.empty, true);
  assert.equal(result.points, 0);
  assert.equal(result.earnedPoints, 0);
  assert.equal(result.percent, 0);
  assert.equal(result.grade, null);
  assert.equal(result.gradeLabel, 'Keine Note');
  assert.equal(result.verdict, 'Keine Antwort abgegeben.');
  assert.match(result.reason, /keine Note/);
  assert.deepEqual(result.strengths, []);
  assert.equal(result.criteria.map((entry) => entry.earnedPoints).every((value) => value === 0), true);
  assert.equal(result.criteria.reduce((sum, entry) => sum + entry.maxPoints, 0), 8);
  assert.equal(result.improvements.length >= 1, true);

  const attempt = evaluateAttemptSummary({
    id: 'm1',
    subjectId: 's1',
    tasks: [{ ...task, earnedPoints: 0 }],
  });
  assert.equal(attempt.empty, true);
  assert.equal(attempt.grade, null);
  assert.equal(attempt.percent, 0);
  assert.match(attempt.verdict, /keine Note/);

  const mixed = evaluateAttemptSummary({
    id: 'm2',
    subjectId: 's1',
    tasks: [
      { ...task, userAnswer: 'a² + b² = c²', earnedPoints: 8 },
      { ...task, id: 'T2', userAnswer: '', earnedPoints: 0 },
    ],
  });
  assert.equal(mixed.empty, false);
  assert.equal(mixed.earnedPoints, 8);
  assert.equal(mixed.totalPoints, 16);
  assert.equal(mixed.percent, 50);
  assert.equal(mixed.grade, 4);
  assert.equal(mixed.tasks[1].grade, null);
  assert.equal(mixed.tasks[1].empty, true);
});

test('Browser-KI Bewertung: Kriterienpunkte, Urteil und leere Aufgabe werden übernommen', () => {
  const tasks = [
    { id: 'T1', points: 4, topic: 'Satz', prompt: 'Berechne c.', answer: 'c = 5 cm', userAnswer: 'c = 5 cm' },
    { id: 'T2', points: 2, topic: 'Satz', prompt: 'Erkläre.', answer: 'a² + b² = c²', userAnswer: '' },
  ];
  const graded = normalizeMockGrade(
    {
      results: [
        {
          id: 'T1',
          points: 4,
          criteria: [
            { criterion: 'Inhalt', points: 2, maxPoints: 2 },
            { criterion: 'Rechenweg', points: 2, maxPoints: 2 },
          ],
          verdict: 'Sicher gelöst.',
          reason: 'Ansatz und Rechenweg stimmen.',
          strengths: ['Rechenweg ist nachvollziehbar.'],
          improvements: ['Nichts Fachliches fehlt.'],
          example: 'Beispielsatz: c = √(a² + b²) = √(9 + 16) = 5.',
          feedback: 'Stimmt.',
          missing: '',
          repeat: '',
        },
        { id: 'T2', points: 2, feedback: 'Erfunden.', missing: '', repeat: '' },
      ],
    },
    tasks,
  );
  assert.equal(graded.error, undefined);
  const first = graded.value.results[0];
  assert.equal(first.points, 4);
  assert.equal(first.percent, 100);
  assert.equal(first.grade, 1);
  assert.equal(first.verdict, 'Sicher gelöst.');
  assert.equal(first.criteria.reduce((sum, entry) => sum + entry.earnedPoints, 0), 4);
  assert.match(first.example, /Beispielsatz/);
  const second = graded.value.results[1];
  assert.equal(second.points, 0);
  assert.equal(second.grade, null);
  assert.equal(second.empty, true);
  assert.equal(second.verdict, 'Keine Antwort abgegeben.');
});

// ---------------------------------------------------------------------------
// Vergleich zum letzten Mal
// ---------------------------------------------------------------------------

test('Vergleich: +12 % seit dem 12.12. und gleiche Note mit mehr Punkten im Aufbau', () => {
  const reference = new Date('2026-12-22T12:00:00Z');
  const previousAt = '2026-12-12T10:00:00Z';
  const prev = {
    percent: 75,
    grade: 3,
    empty: false,
    completedAt: previousAt,
    criteria: [
      { criterion: 'Inhalt', maxPoints: 4, earnedPoints: 3 },
      { criterion: 'Aufbau', maxPoints: 2, earnedPoints: 1 },
    ],
  };
  const curr = {
    percent: 87,
    grade: 2,
    empty: false,
    criteria: [
      { criterion: 'Inhalt', maxPoints: 4, earnedPoints: 4 },
      { criterion: 'Aufbau', maxPoints: 2, earnedPoints: 2 },
    ],
  };
  const ups = compareGradeResults(
    { ...curr, completedAt: '2026-12-22T10:00:00Z' },
    { entry: { completedAt: previousAt }, task: prev },
    { reference },
  );
  assert.equal(ups.label, '+12 % seit dem 12.12.');
  assert.equal(ups.detail, 'Note 3 → Note 2');
  assert.equal(ups.direction, 'up');
  assert.equal(ups.deltaPercent, 12);

  const sameGradePrev = {
    percent: 85,
    grade: 2,
    empty: false,
    criteria: [
      { criterion: 'Inhalt', maxPoints: 4, earnedPoints: 4 },
      { criterion: 'Aufbau', maxPoints: 2, earnedPoints: 0 },
    ],
  };
  const sameGradeCurr = {
    percent: 85,
    grade: 2,
    empty: false,
    criteria: [
      { criterion: 'Inhalt', maxPoints: 4, earnedPoints: 3.5 },
      { criterion: 'Aufbau', maxPoints: 2, earnedPoints: 1 },
    ],
  };
  const same = compareGradeResults(sameGradeCurr, { entry: { completedAt: previousAt }, task: sameGradePrev }, { reference });
  assert.equal(same.label, 'gleiche Note, aber mehr Punkte im Aufbau');
  assert.equal(same.detail, 'seit dem 12.12.');
  assert.equal(same.direction, 'up');

  const morePointsSame = compareGradeResults(
    {
      percent: 88,
      grade: 2,
      empty: false,
      criteria: [{ criterion: 'Aufbau', maxPoints: 2, earnedPoints: 2 }],
    },
    {
      entry: { completedAt: previousAt },
      task: {
        percent: 85,
        grade: 2,
        empty: false,
        criteria: [{ criterion: 'Aufbau', maxPoints: 2, earnedPoints: 1 }],
      },
    },
    { reference },
  );
  assert.equal(morePointsSame.label, '+3 % seit dem 12.12.');
  assert.equal(morePointsSame.detail, 'gleiche Note, aber mehr Punkte im Aufbau');

  const down = compareGradeResults(
    { percent: 67, grade: 3, empty: false },
    { entry: { completedAt: previousAt }, task: { percent: 81, grade: 2, empty: false } },
    { reference },
  );
  assert.equal(down.label, '-14 % seit dem 12.12.');
  assert.equal(down.detail, 'Note 2 → Note 3');
  assert.equal(down.direction, 'down');

  const prevEmpty = compareGradeResults(
    { percent: 60, grade: 4, empty: false },
    { entry: { completedAt: previousAt }, task: { percent: 0, grade: null, empty: true } },
    { reference },
  );
  assert.match(prevEmpty.label, /\+60 % seit dem 12\.12\./);
  assert.equal(prevEmpty.detail, 'Letztes Mal ohne Bewertung');

  const currEmpty = compareGradeResults(
    { percent: 0, grade: null, empty: true },
    { entry: { completedAt: previousAt }, task: prev },
    { reference },
  );
  assert.equal(currEmpty.label, 'Diesmal keine Bewertung');
  assert.match(currEmpty.detail, /Letztes Mal: 75 % · Note 3/);
  assert.equal(currEmpty.direction, 'down');

  assert.equal(compareGradeResults(curr, null), null);
});

test('Vergleich ohne Datum bleibt sprachlich sauber und Durchlauf-Vergleich nutzt Kriterien', () => {
  const noDate = compareGradeResults(
    { percent: 80, grade: 3, empty: false },
    { percent: 60, grade: 4, empty: false },
    {},
  );
  assert.equal(noDate.label, '+20 % seit dem letzten Mal');
  assert.equal(noDate.detail, 'Note 4 → Note 3');

  const rubric = ensureTaskRubric({ points: 10, prompt: 'Erkläre die Ableitung.' });
  const criteria = (inhalt, aufbau) => [
    { criterion: 'Inhalt', maxPoints: 8, earnedPoints: inhalt },
    { criterion: 'Aufbau', maxPoints: 2, earnedPoints: aufbau },
  ];
  const makeAttempt = (id, inhalt, aufbau, completedAt) => ({
    id,
    libraryId: 'lib-run',
    title: 'Durchlauf Ableitungen',
    subjectId: 's-math',
    sources: [],
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Erkläre die Ableitung.',
        points: 10,
        answer: 'Die Ableitung beschreibt die Steigung.',
        userAnswer: 'Die Ableitung beschreibt die Steigung.',
        earnedPoints: inhalt + aufbau,
        criteria: criteria(inhalt, aufbau),
      },
    ],
    totalPoints: 10,
    earnedPoints: inhalt + aufbau,
    durationMinutes: 30,
    timeUsedSeconds: 60,
    createdAt: completedAt,
    completedAt,
  });
  assert.equal(rubric.reduce((sum, entry) => sum + entry.maxPoints, 0), 10);
  const prev = makeAttempt('run-a', 8, 0, '2026-12-12T10:00:00Z');
  const curr = makeAttempt('run-b', 7, 1, '2026-12-22T10:00:00Z');
  const prevEntry = buildHistoryEntry(prev, 'trainer');
  assert.equal(prevEntry.criteria.length > 0, true);
  const summary = evaluateAttemptSummary(curr, 'trainer');
  const cmp = compareGradeResults(summary, prevEntry, { reference: new Date('2026-12-22T12:00:00Z') });
  assert.equal(cmp.label, 'gleiche Note, aber mehr Punkte im Aufbau');
  assert.equal(cmp.detail, 'seit dem 12.12.');
  const normalized = normalizeGradeHistory([prevEntry]);
  assert.equal(normalized[0].criteria.some((entry) => entry.criterion === 'Aufbau'), true);
});

// ---------------------------------------------------------------------------
// Speicherung, Verlauf, Wiederholung und Quiz
// ---------------------------------------------------------------------------

function gradeAttempt(id, libraryId, earned, completedAt, criteria) {
  return {
    id,
    libraryId,
    title: 'Probeklausur Ableitungen',
    subjectId: 's-math',
    sources: [],
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Leite f(x) = x² ab.',
        points: 10,
        answer: 'f′(x) = 2x.',
        userAnswer: 'f′(x) = 2x',
        earnedPoints: earned,
        criteria,
      },
    ],
    totalPoints: 10,
    earnedPoints: earned,
    durationMinutes: 45,
    timeUsedSeconds: 120,
    createdAt: completedAt,
    completedAt,
  };
}

test('Verlauf: letzte Ergebnisse je Aufgabe und Thema, Aktualisierung und Reihenfolge', () => {
  const rubric = ensureTaskRubric({ points: 10, prompt: 'Leite f(x) = x² ab.' });
  const criteriaFor = (earned) =>
    rubric.map((entry, index) => ({
      criterion: entry.criterion,
      maxPoints: entry.maxPoints,
      earnedPoints: index === 0 ? Math.min(entry.maxPoints, earned) : Math.min(entry.maxPoints, earned / 2),
    }));
  const libraryId = 'lib-math-1';
  const first = gradeAttempt('mock-a', libraryId, 6, '2026-12-12T10:00:00Z', criteriaFor(6));
  const second = gradeAttempt('mock-b', libraryId, 8, '2026-12-20T10:00:00Z', criteriaFor(8));
  const firstEntry = buildHistoryEntry(first, 'mock');
  const secondEntry = buildHistoryEntry(second, 'mock');
  assert.equal(firstEntry.percent, 60);
  assert.equal(firstEntry.grade, 4);
  assert.equal(firstEntry.tasks[0].taskKey, taskKeyFor({ libraryId, taskId: 'T1', prompt: first.tasks[0].prompt }));

  let history = appendGradeHistory([], firstEntry);
  history = appendGradeHistory(history, secondEntry);
  assert.equal(history.length, 2);
  assert.equal(history[0].attemptId, 'mock-b');
  const normalized = normalizeGradeHistory(JSON.parse(JSON.stringify(history)));
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].tasks[0].criteria.reduce((sum, entry) => sum + entry.earnedPoints, 0), 8);

  // Dieselbe Aufgabe über Bibliothek und Aufgabe finden.
  const previousSameTask = findPreviousTaskResult(history, {
    excludeAttemptId: 'mock-b',
    kind: 'mock',
    libraryId,
    subjectId: 's-math',
    taskKey: secondEntry.tasks[0].taskKey,
    topicKey: secondEntry.tasks[0].topicKey,
  });
  assert.equal(previousSameTask.entry.attemptId, 'mock-a');
  assert.equal(previousSameTask.match, 'task');
  assert.equal(previousSameTask.task.earnedPoints, 6);

  // Neues Thema mit neuem Prompt: Vergleich über das Thema greift.
  const newLibraryEntry = buildHistoryEntry(
    gradeAttempt('trainer-new', 'lib-other', 9, '2026-12-21T10:00:00Z', criteriaFor(9)),
    'mock',
  );
  const previousByTopic = findPreviousTaskResult([...history, newLibraryEntry], {
    excludeAttemptId: 'trainer-new',
    kind: 'mock',
    libraryId: 'lib-other',
    subjectId: 's-math',
    taskKey: newLibraryEntry.tasks[0].taskKey,
    topicKey: newLibraryEntry.tasks[0].topicKey,
  });
  assert.equal(previousByTopic.entry.attemptId, 'mock-b');
  assert.equal(previousByTopic.match, 'topic');

  const previousAttempt = findPreviousAttemptResult(history, {
    excludeAttemptId: 'mock-b',
    kind: 'mock',
    libraryId,
    subjectId: 's-math',
  });
  assert.equal(previousAttempt.attemptId, 'mock-a');

  // Doppeltes Speichern desselben Versuchs ersetzt den Eintrag, statt zu doppeln.
  const replaced = appendGradeHistory(history, { ...secondEntry, percent: 70, earnedPoints: 7, grade: 3 });
  assert.equal(replaced.length, 2);
  assert.equal(replaced[0].percent, 70);
  assert.equal(replaced[0].grade, 3);

  const series = gradeHistorySeries(replaced, 8);
  assert.deepEqual(series.map((entry) => entry.attemptId), ['mock-a', 'mock-b']);
  assert.equal(gradeHistorySummary(replaced).count, 2);
  assert.equal(gradeHistorySummary(replaced).latest.attemptId, 'mock-b');
});

test('Quiz: Gesamtnote, Trefferquote, Themen zum Nachholen und Erklärungen', () => {
  const attempt = {
    id: 'quiz-1',
    title: 'Quiz Ableitungen',
    subjectId: 's-math',
    completedAt: '2026-12-22T10:00:00Z',
    sources: [],
    questions: [
      {
        id: 'q1',
        type: 'mc',
        topic: 'Ableitungen',
        prompt: 'Was ist f′(x) für x²?',
        answer: '2x',
        explanation: 'Die Potenzregel bringt den Exponenten nach vorn.',
        points: 1,
        userAnswer: '2x',
        correct: true,
        earnedPoints: 1,
      },
      {
        id: 'q2',
        type: 'open',
        topic: 'Kettenregel',
        prompt: 'Erkläre die Kettenregel.',
        answer: 'Äußere mal innere Ableitung.',
        explanation: 'Die innere Funktion wird nachdifferenziert.',
        points: 2,
        userAnswer: 'Nur äußere Ableitung',
        correct: false,
        earnedPoints: 0,
        aiFeedback: 'Die innere Ableitung fehlt.',
      },
      {
        id: 'q3',
        type: 'mc',
        topic: 'Ableitungen',
        prompt: 'Ableitung von x³?',
        answer: '3x²',
        explanation: 'Exponent 3 nach vorn, Exponent um 1 verringern.',
        points: 1,
        userAnswer: '3x²',
        correct: true,
        earnedPoints: 1,
      },
      {
        id: 'q4',
        type: 'open',
        topic: 'Kettenregel',
        prompt: 'Beispiel Kettenregel.',
        answer: 'f(x) = (2x+1)² → f′(x) = 4(2x+1).',
        explanation: 'Innere Ableitung ist 2.',
        points: 2,
        userAnswer: '',
        correct: false,
        earnedPoints: 0,
      },
    ],
    totalPoints: 6,
    earnedPoints: 2,
    createdAt: '2026-12-22T09:50:00Z',
  };
  const summary = evaluateQuizSummary(attempt);
  assert.equal(summary.earnedPoints, 2);
  assert.equal(summary.totalPoints, 6);
  assert.equal(summary.percent, 33);
  assert.equal(summary.grade, 5);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.questionCount, 4);
  assert.equal(summary.hitRate, 50);
  assert.deepEqual(
    summary.topicsToReview.map((topic) => topic.topic),
    ['Kettenregel'],
  );
  assert.equal(summary.topicsToReview[0].wrong, 2);
  assert.equal(summary.questions[1].explanation, 'Die innere Funktion wird nachdifferenziert.');
  assert.equal(summary.questions[1].aiFeedback, 'Die innere Ableitung fehlt.');
  assert.equal(summary.questions[3].empty, true);
  assert.equal(summary.questions[3].grade, null);

  const allEmpty = evaluateQuizSummary({
    ...attempt,
    questions: attempt.questions.map((question) => ({ ...question, userAnswer: '', correct: false, earnedPoints: 0 })),
    earnedPoints: 0,
  });
  assert.equal(allEmpty.grade, null);
  assert.match(allEmpty.verdict, /keine Note/);

  const entry = buildHistoryEntry(attempt, 'quiz');
  assert.equal(entry.kind, 'quiz');
  assert.equal(entry.grade, 5);
  assert.equal(entry.tasks.length, 4);
  assert.equal(entry.tasks[3].empty, true);
});

test('Speicherung: Bewertungen landen im Verlauf, bleiben nach Import und nach dem Löschen des Materials erhalten', () => {
  const mockArtifact = createMockArtifact({
    title: 'Probeklausur Ableitungen',
    subjectId: 's-math',
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Leite f(x) = x² ab.',
        points: 10,
        answer: 'f′(x) = 2x.',
        criteria: ensureTaskRubric({ points: 10, prompt: 'Leite f(x) = x² ab.' }),
      },
    ],
  });
  let learning = normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    library: [mockArtifact],
  });
  const rubric = ensureTaskRubric({ points: 10, prompt: 'Leite f(x) = x² ab.' });
  const attempt = gradeAttempt(
    'mock-save',
    mockArtifact.id,
    8,
    '2026-12-22T11:00:00Z',
    rubric.map((entry, index) => ({
      criterion: entry.criterion,
      maxPoints: entry.maxPoints,
      earnedPoints: index === 0 ? entry.maxPoints : Math.min(entry.maxPoints, 1),
    })),
  );
  learning = normalizeLearning(applyMockAttempt(learning, attempt));
  assert.equal(artifactMockAttempts(learning, mockArtifact.id).length, 1);
  assert.equal(learning.gradeHistory.length, 1);
  assert.equal(learning.gradeHistory[0].percent, 80);
  assert.equal(learning.gradeHistory[0].grade, 3);
  const savedTask = learning.mockAttempts[0].tasks[0];
  assert.equal(savedTask.criteria.reduce((sum, entry) => sum + entry.earnedPoints, 0), 8);
  assert.equal(savedTask.grade, 3);
  assert.ok(savedTask.verdict);
  assert.ok(savedTask.reason);
  assert.ok(savedTask.improvements.length >= 1);

  // Sicherung/Import: JSON-Roundtrip und normalizeLearning behalten den Verlauf.
  const imported = normalizeLearning(JSON.parse(JSON.stringify({ ...learning, gradeHistory: learning.gradeHistory })));
  assert.equal(imported.gradeHistory.length, 1);
  assert.equal(imported.gradeHistory[0].attemptId, 'mock-save');
  assert.equal(imported.gradeHistory[0].tasks[0].criteria.length, rubric.length);

  // Monatswechsel: Verlauf hängt nicht am KI-Kontingent.
  const afterMonth = normalizeLearning({ ...imported });
  assert.equal(afterMonth.gradeHistory.length, 1);

  const renamed = normalizeLearning(renameLibraryArtifact(imported, mockArtifact.id, 'Neuer Titel'));
  assert.equal(renamed.gradeHistory[0].title, 'Neuer Titel');

  const summary = libraryStorageSummary(imported);
  assert.ok(summary.historyBytes > 0);

  const removed = removeLibraryArtifact(imported, mockArtifact.id);
  assert.equal(removed.library.length, 0);
  assert.equal(removed.mockAttempts.length, 0);
  // Der Notenverlauf bleibt auch nach dem Löschen/Aufräumen des Materials erhalten.
  assert.equal((removed.gradeHistory || []).length, 1);
  assert.equal(removed.gradeHistory[0].attemptId, 'mock-save');

  // Quiz-Versuch wird ebenfalls gespeichert.
  let quizLearning = normalizeLearning({ subjects: [{ id: 's-math', name: 'Mathematik' }] });
  const quizAttempt = {
    id: 'quiz-save',
    libraryId: 'lib-quiz',
    title: 'Quiz',
    subjectId: 's-math',
    sources: [],
    questions: [
      {
        id: 'q1',
        type: 'mc',
        topic: 'Ableitungen',
        prompt: 'Ableitung?',
        options: ['2x', 'x²'],
        correctIndex: 0,
        answer: '2x',
        explanation: 'Potenzregel.',
        points: 1,
        userAnswer: '2x',
        correct: true,
        earnedPoints: 1,
      },
    ],
    totalPoints: 1,
    earnedPoints: 1,
    createdAt: '2026-12-22T12:00:00Z',
    completedAt: '2026-12-22T12:01:00Z',
  };
  quizLearning = normalizeLearning(applyQuizAttempt(quizLearning, quizAttempt, '2026-12-22'));
  assert.equal(quizLearning.gradeHistory.length, 1);
  assert.equal(quizLearning.gradeHistory[0].kind, 'quiz');
  assert.equal(quizLearning.gradeHistory[0].grade, 1);
});
