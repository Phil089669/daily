import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const practice = await import(url('app/src/practiceRound.js'));
const readiness = await import(url('app/src/readiness.js'));
const learningLib = await import(url('src/lib/learning.js'));
const dates = await import(url('src/lib/dates.js'));

const TODAY = '2026-12-23';
const TOMORROW = '2026-12-24';
const NOW = '2026-12-23T15:00:00.000Z';
const SUBJECT = { id: 's-math', name: 'Mathematik' };
const ENTRY = {
  subjectId: 's-math',
  subjectName: 'Mathematik',
  topic: 'Statistik',
  kind: 'learn',
  minutes: 15,
};

function isoDaysAgo(daysAgo, today = TODAY) {
  const key = dates.addDays(today, -daysAgo);
  return new Date(`${key}T12:00:00`).toISOString();
}

function makePlan() {
  return {
    id: 'plan-math',
    subjectId: 's-math',
    examDate: '2026-12-28',
    topics: ['Statistik', 'Algebra', 'Geometrie'],
    entries: [
      { id: 'entry-learn', date: TODAY, kind: 'learn', topic: 'Statistik', minutes: 15, step: 0 },
    ],
    skipDates: [],
    pauseDates: [],
  };
}

function makeBaseHistory() {
  return ['mock-base-1', 'mock-base-2'].map((attemptId) => ({
    id: `mock:${attemptId}`,
    attemptId,
    kind: 'mock',
    title: 'Probeklausur',
    subjectId: 's-math',
    examId: null,
    totalPoints: 10,
    earnedPoints: 8,
    completedAt: isoDaysAgo(2),
    tasks: [
      {
        id: 'T1',
        topic: 'Statistik',
        prompt: 'Beschreibe den Median.',
        totalPoints: 10,
        maxPoints: 10,
        earnedPoints: 8,
        empty: false,
      },
    ],
  }));
}

function makeState({
  gradeHistory = [],
  trainerAttempts = [],
  plans = [],
  tasks = [],
} = {}) {
  const learning = learningLib.normalizeLearning({
    subjects: [SUBJECT],
    gradeHistory,
    trainerAttempts,
    plans,
  });
  return { learning, tasks };
}

function makeRound() {
  return practice.buildPracticeRound(makeState(), ENTRY, { today: TODAY });
}

function makeLearnApi(pointsByCall) {
  const calls = [];
  return {
    calls,
    learnApi: {
      async gradeMockExam(payload) {
        calls.push(payload);
        const points = pointsByCall[Math.min(calls.length - 1, pointsByCall.length - 1)];
        return {
          result: {
            results: payload.tasks.map((task, index) => ({
              id: task.id,
              points: points[index],
              verdict: 'Fachlich richtig erklärt.',
              feedback: 'Kernidee und Beispiel passen.',
              strengths: ['Kernidee richtig.'],
              improvements: [`Übe ${task.topic} noch mit einem eigenen Beispiel.`],
            })),
          },
        };
      },
    },
  };
}

function makeActionGate() {
  const gate = {
    used: 0,
    calls: [],
    async run(kind, task) {
      gate.calls.push(kind);
      gate.used += 1;
      try {
        return await task();
      } catch (error) {
        gate.used -= 1;
        throw error;
      }
    },
  };
  return gate;
}

function fullAnswers() {
  return {
    T1: 'Statistik fasst Zahlen mit Kennwerten wie Mittelwert und Median zusammen.',
    T2: 'Der Median ist der mittlere Wert einer sortierten Liste; bei 1, 3, 5 ist er 3.',
    T3: 'Bei Noten 1, 2, 2, 4, 5 ist der Median 2. Ich sortiere zuerst und achte auf die mittlere Position.',
  };
}

// ---------------------------------------------------------------------------
// 1. Runde mit 3 Aufgaben zum selben Thema
// ---------------------------------------------------------------------------

test('Jetzt üben: 3 Aufgaben zum selben Thema, leicht bis mittel, 6 Punkte je Aufgabe', () => {
  const round = makeRound();
  assert.equal(round.hasReference, true);
  assert.equal(round.tasks.length, practice.PRACTICE_ROUND_TASKS);
  assert.equal(round.tasks.length, 3);
  assert.deepEqual(round.tasks.map((task) => task.id), ['T1', 'T2', 'T3']);
  assert.deepEqual(round.tasks.map((task) => task.difficultyLabel), [
    'Leicht',
    'Leicht bis mittel',
    'Mittel',
  ]);
  assert.equal(new Set(round.tasks.map((task) => task.prompt)).size, 3);
  for (const task of round.tasks) {
    assert.equal(task.topic, 'Statistik');
    assert.equal(task.points, 6);
    assert.equal(task.maxPoints, 6);
    assert.equal(task.criteria.reduce((sum, item) => sum + item.maxPoints, 0), 6);
    assert.ok(task.prompt.includes('Statistik'));
    assert.ok(task.answer.length > 20, 'Referenztext fehlt');
  }
  assert.equal(round.totalPoints, 18);
  assert.match(round.sourceLabel, /Themenpaket Mathematik/);

  // A topic without stored material text still gets a real, honest round
  // with the general expectation for that topic (e.g. plan topic Algebra).
  const fallback = practice.buildPracticeRound(
    makeState(),
    { ...ENTRY, topic: 'Algebra' },
    { today: TODAY },
  );
  assert.equal(fallback.hasReference, false);
  assert.equal(fallback.fallbackReference, true);
  assert.equal(fallback.tasks.length, 3);
  assert.equal(fallback.tasks.length, practice.PRACTICE_ROUND_TASKS);
  assert.equal(fallback.totalPoints, 18);
  assert.equal(fallback.sourceLabel, practice.PRACTICE_ROUND_FALLBACK_SOURCE);
  assert.ok(fallback.referenceText.includes('Algebra'));
  assert.ok(
    fallback.tasks.every(
      (task) =>
        task.topic === 'Algebra' &&
        task.answer === fallback.referenceText &&
        /allgemeinem Erwartungshorizont/.test(task.explanation),
    ),
  );
});

test('Jetzt üben: Thema ohne Materialtext startet als ehrliche Runde mit 1 KI-Aufruf und Note', async () => {
  const round = practice.buildPracticeRound(
    makeState(),
    { ...ENTRY, topic: 'Algebra' },
    { today: TODAY },
  );
  const { learnApi, calls } = makeLearnApi([[4, 4, 4]]);
  const gate = makeActionGate();
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: { ...ENTRY, topic: 'Algebra' },
    subjectName: 'Mathematik',
    learnApi,
    runAiAction: gate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(calls.length, 1);
  assert.equal(gate.used, 1);
  assert.equal(calls[0].tasks.length, 3);
  assert.ok(calls[0].tasks.every((task) => task.topic === 'Algebra' && task.answer.includes('Algebra')));
  assert.equal(outcome.tasks.length, 3);
  assert.equal(outcome.view.earnedPoints, 12);
  assert.equal(outcome.view.grade, 3);
  assert.equal(outcome.attempt.title, 'Jetzt üben: Algebra');
});

// ---------------------------------------------------------------------------
// 2. Genau ein KI-Aufruf, Notenberechnung, Hinweise je Aufgabe
// ---------------------------------------------------------------------------

test('Jetzt üben: genau 1 KI-Aufruf für die ganze Runde, Note nach Notenschlüssel, Hinweis je Aufgabe', async () => {
  const round = makeRound();
  const { learnApi, calls } = makeLearnApi([[6, 5.5, 5.5]]);
  const gate = makeActionGate();

  const outcome = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi,
    runAiAction: gate.run,
    today: TODAY,
    now: NOW,
  });

  assert.equal(calls.length, 1, 'die ganze Runde braucht genau einen KI-Aufruf');
  assert.deepEqual(gate.calls, ['trainer-grade']);
  assert.equal(gate.used, 1, 'genau 1 Aktion verbraucht');
  assert.equal(outcome.usedAi, true);
  assert.equal(outcome.actionUsed, 1);
  assert.equal(outcome.requestTaskCount, 3);
  assert.equal(calls[0].examTitle, 'Jetzt üben');
  assert.equal(calls[0].tasks.length, 3);
  assert.deepEqual(Object.keys(calls[0].answers).sort(), ['T1', 'T2', 'T3']);
  for (const task of calls[0].tasks) {
    assert.equal(task.points, 6);
    assert.equal(task.topic, 'Statistik');
    assert.equal(task.criteria.length, 3);
    assert.ok(task.answer.length > 20, 'Musterlösung als Referenz fehlt');
  }

  // 17 of 18 = 94 % -> Note 1 (sehr gut).
  assert.equal(outcome.view.earnedPoints, 17);
  assert.equal(outcome.view.maxPoints, 18);
  assert.equal(outcome.view.pointsLabel, '17 von 18 Punkten');
  assert.equal(outcome.view.percent, 94);
  assert.equal(outcome.view.grade, 1);
  assert.equal(outcome.view.gradeLabel, 'Note 1');
  assert.equal(outcome.view.gradeWord, 'sehr gut');
  assert.match(outcome.view.feedback, /3 von 3 Aufgaben beantwortet/);
  assert.match(outcome.view.feedback, /sehr gut: Note 1/);
  assert.equal(outcome.view.gradeNote, 'Note 1: sehr gut.');
  assert.equal(outcome.tasks.length, 3);
  assert.deepEqual(outcome.tasks.map((task) => task.earnedPoints), [6, 5.5, 5.5]);
  for (const task of outcome.tasks) {
    assert.equal(task.empty, false);
    assert.ok(task.hint.length > 10, 'Verbesserungshinweis fehlt');
    assert.match(task.hint, /Statistik/);
  }
  assert.equal(
    outcome.attempt.id,
    practice.practiceRoundAttemptId({ subjectId: 's-math', topic: 'Statistik', today: TODAY }),
  );
  assert.equal(outcome.attempt.totalPoints, 18);
  assert.equal(outcome.attempt.earnedPoints, 17);
  assert.equal(outcome.attempt.tasks.length, 3);

  // 12 of 18 = 67 % -> Note 3 (befriedigend).
  const second = makeLearnApi([[4, 4, 4]]);
  const secondGate = makeActionGate();
  const middle = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: second.learnApi,
    runAiAction: secondGate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(second.calls.length, 1);
  assert.equal(secondGate.used, 1);
  assert.equal(middle.view.earnedPoints, 12);
  assert.equal(middle.view.percent, 67);
  assert.equal(middle.view.grade, 3);
  assert.equal(middle.view.gradeLabel, 'Note 3');
  assert.equal(middle.view.gradeWord, 'befriedigend');
  assert.equal(middle.view.gradeNote, 'Note 3: befriedigend.');

  // 6 of 18 = 33 % -> Note 5 (mangelhaft).
  const third = makeLearnApi([[2, 2, 2]]);
  const thirdGate = makeActionGate();
  const low = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    learnApi: third.learnApi,
    runAiAction: thirdGate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(thirdGate.used, 1);
  assert.equal(low.view.percent, 33);
  assert.equal(low.view.grade, 5);
  assert.equal(low.view.gradeLabel, 'Note 5');
});

// ---------------------------------------------------------------------------
// 3. Leere Antwort: 0 Punkte, Hinweis, keine erfundene Note
// ---------------------------------------------------------------------------

test('Jetzt üben: leere Einzelantwort ergibt 0 Punkte mit Hinweis und geht nicht an die KI', async () => {
  const round = makeRound();
  const { learnApi, calls } = makeLearnApi([[6, 6]]);
  const gate = makeActionGate();
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers: { T1: fullAnswers().T1, T2: '   ', T3: fullAnswers().T3 },
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi,
    runAiAction: gate.run,
    today: TODAY,
    now: NOW,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].tasks.length, 2, 'nur beantwortete Aufgaben gehen an die KI');
  assert.deepEqual(calls[0].answers, { T1: fullAnswers().T1, T2: fullAnswers().T3 });
  assert.equal(gate.used, 1);

  const emptyTask = outcome.tasks.find((task) => task.id === 'T2');
  assert.equal(emptyTask.empty, true);
  assert.equal(emptyTask.earnedPoints, 0);
  assert.equal(emptyTask.feedback, 'Keine Antwort abgegeben.');
  assert.match(emptyTask.hint, /Lies die Aufgabe noch einmal/);
  assert.equal(outcome.tasks.find((task) => task.id === 'T1').earnedPoints, 6);
  assert.equal(outcome.tasks.find((task) => task.id === 'T3').earnedPoints, 6);

  // 12 of 18 points, the empty task counts 0: Note 3 from the real answers.
  assert.equal(outcome.view.earnedPoints, 12);
  assert.equal(outcome.view.maxPoints, 18);
  assert.equal(outcome.view.percent, 67);
  assert.equal(outcome.view.grade, 3);
  assert.equal(outcome.view.allEmpty, false);
  assert.match(outcome.view.feedback, /2 von 3 Aufgaben beantwortet/);
});

test('Jetzt üben: alle Antworten leer ergeben keine Note und keinen KI-Aufruf', async () => {
  const round = makeRound();
  let learnCalls = 0;
  const learnApi = {
    async gradeMockExam() {
      learnCalls += 1;
      throw new Error('darf bei leeren Antworten nicht laufen');
    },
  };
  const gate = makeActionGate();
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers: practice.emptyPracticeAnswers(round),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi,
    runAiAction: gate.run,
    today: TODAY,
    now: NOW,
  });

  assert.equal(learnCalls, 0);
  assert.equal(gate.calls.length, 0);
  assert.equal(gate.used, 0);
  assert.equal(outcome.usedAi, false);
  assert.equal(outcome.actionUsed, 0);
  assert.equal(outcome.view.allEmpty, true);
  assert.equal(outcome.view.grade, null);
  assert.equal(outcome.view.gradeLabel, 'Keine Note');
  assert.equal(outcome.view.pointsLabel, '0 von 18 Punkten');
  assert.match(outcome.view.gradeNote, /Keine Note/);
  assert.doesNotMatch(outcome.view.gradeLabel, /Note [1-6]/);
  assert.equal(outcome.tasks.length, 3);
  for (const task of outcome.tasks) {
    assert.equal(task.empty, true);
    assert.equal(task.earnedPoints, 0);
    assert.equal(task.feedback, 'Keine Antwort abgegeben.');
    assert.ok(task.hint.length > 10);
  }

  const saved = practice.savePracticeRound(makeState().learning, {
    entry: ENTRY,
    attempt: outcome.attempt,
    today: TODAY,
    now: NOW,
  });
  assert.equal(saved.gradeHistory.length, 1);
  assert.equal(saved.gradeHistory[0].empty, true);
  assert.equal(saved.gradeHistory[0].grade, null);
  assert.equal(saved.trainerAttempts.length, 3);
  assert.equal(saved.trainerReviews.length, 0, 'ein leerer Versuch darf kein Thema schwach machen');
  const report = readiness.buildReadinessReport({ learning: saved, tasks: [] }, TODAY);
  assert.equal(readiness.readinessForSubject(report, 's-math').ratedCount, 0);
});

test('Jetzt üben: ungültige KI-Bewertung gibt die Aktion zurück und hilft beim erneuten Versuch', async () => {
  const round = makeRound();
  const gate = makeActionGate();
  const learnApi = {
    async gradeMockExam() {
      return { result: { results: [] } };
    },
  };
  await assert.rejects(
    () =>
      practice.evaluatePracticeRound({
        round,
        answers: fullAnswers(),
        entry: ENTRY,
        subjectName: 'Mathematik',
        learnApi,
        runAiAction: gate.run,
        today: TODAY,
        now: NOW,
      }),
    /ohne verwertbares Ergebnis/,
  );
  assert.deepEqual(gate.calls, ['trainer-grade']);
  assert.equal(gate.used, 0, 'bei ungültiger Antwort darf keine Aktion verloren gehen');
});

// ---------------------------------------------------------------------------
// 4. Abbrechen mitten in der Runde
// ---------------------------------------------------------------------------

test('Jetzt üben: Abbrechen mitten in der Runde verbraucht 0 Aktionen und speichert nichts', async () => {
  const round = makeRound();
  let session = practice.createPracticeSession(round);
  assert.equal(session.phase, 'running');
  assert.equal(session.step, 0);
  assert.equal(session.actionUsed, 0);
  session = practice.setPracticeAnswer(session, 'T1', 'Statistik beschreibt Daten mit Kennwerten.');
  session = practice.setPracticeStep(session, 1, round.tasks.length);
  assert.equal(session.step, 1);
  assert.equal(session.answers.T1, 'Statistik beschreibt Daten mit Kennwerten.');
  session = practice.setPracticeStep(session, 99, round.tasks.length);
  assert.equal(session.step, 2);

  const grading = practice.markPracticeGrading(session);
  assert.equal(grading.phase, 'grading');
  const failed = practice.markPracticeError(session, 'Bewertung fehlgeschlagen.');
  assert.equal(failed.phase, 'running');
  assert.equal(failed.error, 'Bewertung fehlgeschlagen.');
  assert.equal(failed.actionUsed, 0);
  assert.equal(failed.answers.T1, 'Statistik beschreibt Daten mit Kennwerten.');
  assert.equal(failed.result, null);

  const cancelled = practice.cancelPracticeSession(session);
  assert.equal(cancelled.phase, 'cancelled');
  assert.equal(cancelled.result, null);
  assert.equal(cancelled.attempt, null);
  assert.equal(cancelled.actionUsed, 0);
  assert.deepEqual(cancelled.answers, {});
  // The session itself never calls the AI; only submit does, after this point.
  assert.equal(typeof practice.cancelPracticeSession, 'function');
});

// ---------------------------------------------------------------------------
// 5. Speichern wie echte Versuche, kein Doppeltzählen am selben Tag
// ---------------------------------------------------------------------------

test('Jetzt üben: Ergebnis zählt in Prüfungsreife und Notenverlauf, kein Doppeltzählen am selben Tag', async () => {
  const round = makeRound();
  const baseLearning = makeState({
    gradeHistory: makeBaseHistory(),
    plans: [makePlan()],
  }).learning;
  const stateBefore = { learning: baseLearning, tasks: [] };
  const before = readiness.buildReadinessReport(stateBefore, TODAY);
  assert.equal(readiness.readinessForSubject(before, 's-math').ratedCount, 2);

  const first = makeLearnApi([[4, 4, 4]]);
  const firstGate = makeActionGate();
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: first.learnApi,
    runAiAction: firstGate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(firstGate.used, 1);
  assert.equal(outcome.view.grade, 3);

  const saved = practice.savePracticeRound(baseLearning, {
    entry: ENTRY,
    attempt: outcome.attempt,
    today: TODAY,
    now: NOW,
  });
  assert.equal(saved.gradeHistory.length, 3, '2 alte Prüfungen plus 1 Runde');
  const historyEntry = saved.gradeHistory.find((item) => item.attemptId === outcome.attempt.id);
  assert.ok(historyEntry, 'Notenverlauf-Eintrag fehlt');
  assert.equal(historyEntry.kind, 'trainer');
  assert.equal(historyEntry.grade, 3);
  assert.equal(historyEntry.totalPoints, 18);
  assert.equal(historyEntry.earnedPoints, 12);
  assert.equal(historyEntry.subjectId, 's-math');
  assert.equal(historyEntry.tasks.length, 3);
  assert.ok(historyEntry.tasks.every((item) => item.empty === false && item.grade !== null));

  assert.equal(saved.trainerAttempts.length, 3, '3 Trainer-Datensätze für 3 Aufgaben');
  for (const record of saved.trainerAttempts) {
    assert.ok(record.id.startsWith(`${outcome.attempt.id}-`));
    assert.equal(record.runId, outcome.attempt.id);
    assert.equal(record.subjectId, 's-math');
    assert.equal(record.topic, 'Statistik');
    assert.notEqual(record.grade, null);
    assert.notEqual(record.percent, null);
    assert.ok(record.userAnswer.length > 0);
    assert.ok(record.feedback.length > 0);
    assert.ok(record.improvements.length > 0);
  }
  assert.equal(saved.trainerReviews.length, 1);

  // 2 mock tasks (80 %) and 3 practice tasks (67 %) with trainer weight 0.8:
  // (80 + 80 + 2.4 * 67) / 4.4 = 72.9 -> 73.
  const afterReport = readiness.buildReadinessReport({ learning: saved, tasks: [] }, TODAY);
  const mathAfter = readiness.readinessForSubject(afterReport, 's-math');
  assert.equal(mathAfter.status, 'ready');
  assert.equal(mathAfter.ratedCount, 5);
  assert.equal(mathAfter.score, 73);

  // A completely empty repeat on the same day must not erase the graded
  // attempt or downgrade its review and readiness.
  const emptyRepeat = await practice.evaluatePracticeRound({
    round,
    answers: practice.emptyPracticeAnswers(round),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: {
      async gradeMockExam() {
        throw new Error('darf bei leeren Antworten nicht laufen');
      },
    },
    today: TODAY,
    now: '2026-12-23T16:00:00.000Z',
  });
  assert.equal(emptyRepeat.attempt.id, outcome.attempt.id);
  assert.equal(emptyRepeat.actionUsed, 0);
  const preserved = practice.savePracticeRound(saved, {
    entry: ENTRY,
    attempt: emptyRepeat.attempt,
    today: TODAY,
    now: '2026-12-23T16:00:00.000Z',
  });
  assert.equal(preserved.gradeHistory.length, 3);
  const keptHistory = preserved.gradeHistory.find(
    (item) => item.attemptId === outcome.attempt.id,
  );
  assert.equal(keptHistory.grade, 3);
  assert.equal(keptHistory.earnedPoints, 12);
  assert.equal(keptHistory.empty, false);
  assert.equal(preserved.trainerAttempts.length, 3);
  assert.ok(preserved.trainerAttempts.every((record) => record.grade === 3 && record.empty === false));
  assert.deepEqual(preserved.trainerReviews, saved.trainerReviews);
  const mathPreserved = readiness.readinessForSubject(
    readiness.buildReadinessReport({ learning: preserved, tasks: [] }, TODAY),
    's-math',
  );
  assert.equal(mathPreserved.ratedCount, 5);
  assert.equal(mathPreserved.score, 73);

  // Same topic on the same day with real answers replaces the earlier round:
  // no double count.
  const strong = makeLearnApi([[6, 6, 6]]);
  const strongGate = makeActionGate();
  const repeatOutcome = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: strong.learnApi,
    runAiAction: strongGate.run,
    today: TODAY,
    now: '2026-12-23T18:00:00.000Z',
  });
  assert.equal(strongGate.used, 1);
  assert.equal(repeatOutcome.attempt.id, outcome.attempt.id, 'gleiche Runde am selben Tag');

  const replaced = practice.savePracticeRound(saved, {
    entry: ENTRY,
    attempt: repeatOutcome.attempt,
    today: TODAY,
    now: '2026-12-23T18:00:00.000Z',
  });
  assert.equal(replaced.gradeHistory.length, 3);
  assert.equal(
    replaced.gradeHistory.filter((item) => item.attemptId === outcome.attempt.id).length,
    1,
  );
  const updatedHistory = replaced.gradeHistory.find(
    (item) => item.attemptId === outcome.attempt.id,
  );
  assert.equal(updatedHistory.grade, 1);
  assert.equal(updatedHistory.earnedPoints, 18);
  assert.equal(replaced.trainerAttempts.length, 3);
  assert.ok(replaced.trainerAttempts.every((record) => record.runId === outcome.attempt.id));
  assert.ok(replaced.trainerAttempts.every((record) => record.grade === 1));

  const mathRepeat = readiness.readinessForSubject(
    readiness.buildReadinessReport({ learning: replaced, tasks: [] }, TODAY),
    's-math',
  );
  assert.equal(mathRepeat.ratedCount, 5, 'die Runde darf nicht doppelt zählen');
  // (80 + 80 + 2.4 * 100) / 4.4 = 90.9 -> 91.
  assert.equal(mathRepeat.score, 91);

  // A new day is a new real attempt and counts separately.
  const nextDay = makeLearnApi([[4, 4, 4]]);
  const nextDayGate = makeActionGate();
  const tomorrowOutcome = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: nextDay.learnApi,
    runAiAction: nextDayGate.run,
    today: TOMORROW,
    now: '2026-12-24T10:00:00.000Z',
  });
  assert.equal(nextDayGate.used, 1);
  assert.notEqual(tomorrowOutcome.attempt.id, outcome.attempt.id);
  const nextSaved = practice.savePracticeRound(replaced, {
    entry: ENTRY,
    attempt: tomorrowOutcome.attempt,
    today: TOMORROW,
    now: '2026-12-24T10:00:00.000Z',
  });
  assert.equal(nextSaved.gradeHistory.length, 4);
  assert.equal(nextSaved.trainerAttempts.length, 6);
  const mathNextDay = readiness.readinessForSubject(
    readiness.buildReadinessReport({ learning: nextSaved, tasks: [] }, TOMORROW),
    's-math',
  );
  assert.equal(mathNextDay.ratedCount, 8);
});

// ---------------------------------------------------------------------------
// 6. Nächster Schritt je nach Ergebnis
// ---------------------------------------------------------------------------

test('Jetzt üben: danach Schwächstes Thema jetzt üben oder Karten dazu', async () => {
  const round = makeRound();
  const state = makeState({ plans: [makePlan()] });

  const strongApi = makeLearnApi([[6, 6, 6]]);
  const strongGate = makeActionGate();
  const strong = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: strongApi.learnApi,
    runAiAction: strongGate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(strong.view.grade, 1);
  const strongNext = practice.practiceNextStep({ state, today: TODAY, entry: ENTRY, outcome: strong });
  assert.equal(strongNext.kind, 'cards');
  assert.equal(strongNext.label, 'Karten dazu');
  assert.equal(strongNext.subjectId, 's-math');
  assert.equal(strongNext.subjectName, 'Mathematik');
  assert.equal(strongNext.topic, 'Statistik');

  const report = readiness.buildReadinessReport(state, TODAY);
  const recommendation = report.recommendations.find((item) => item.subjectId === 's-math');
  assert.ok(recommendation, 'Empfehlung der Prüfungsreife fehlt');

  // Without the cards module the direct button must still lead somewhere:
  // it falls back to the weakest topic instead of a dead "Karten dazu" button.
  const noCards = practice.practiceNextStep({
    state,
    today: TODAY,
    entry: ENTRY,
    outcome: strong,
    cardsAvailable: false,
  });
  assert.equal(noCards.kind, 'practice');
  assert.equal(noCards.label, 'Schwächstes Thema jetzt üben');
  assert.equal(noCards.entry.topic, recommendation.topic);

  const weakApi = makeLearnApi([[2, 2, 2]]);
  const weakGate = makeActionGate();
  const weak = await practice.evaluatePracticeRound({
    round,
    answers: fullAnswers(),
    entry: ENTRY,
    subjectName: 'Mathematik',
    learnApi: weakApi.learnApi,
    runAiAction: weakGate.run,
    today: TODAY,
    now: NOW,
  });
  assert.equal(weak.view.grade, 5);
  const weakNext = practice.practiceNextStep({ state, today: TODAY, entry: ENTRY, outcome: weak });
  assert.equal(weakNext.kind, 'practice');
  assert.equal(weakNext.label, 'Schwächstes Thema jetzt üben');
  assert.equal(weakNext.entry.subjectId, 's-math');
  assert.equal(weakNext.entry.subjectName, 'Mathematik');
  assert.equal(weakNext.entry.topic, recommendation.topic);
  assert.ok(weakNext.entry.topic.length > 0);
});

// ---------------------------------------------------------------------------
// 7. Oberfläche: Kostenanzeige, ehrlicher Hinweis, Abbruch, nächster Schritt
// ---------------------------------------------------------------------------

test('Jetzt üben Oberfläche: Kostenanzeige vor dem Start, ehrlicher Hinweis ohne KI, Einstellungen und Abbruch', () => {
  const view = source('app/src/StudyPlanPractice.jsx');
  assert.match(view, /AiCost/);
  assert.match(view, /quota=\{quota\}/);
  assert.match(view, /data-practice-cost/);
  assert.match(view, /data-practice-start/);
  assert.match(view, /const aiReady = [^\n]*ai\.hasKey/);
  assert.match(view, /data-practice-ai="none"/);
  assert.match(view, /READINESS_NO_AI/);
  assert.match(view, /data-practice-open-settings/);
  assert.match(view, /KI-Schlüssel einrichten/);
  assert.match(view, /onOpenSettings/);
  assert.match(view, /data-practice-close-intro/);
  assert.match(view, /data-practice-cancel/);
  assert.match(view, /data-practice-cancel-yes/);
  assert.match(view, /cancelPracticeSession/);
  assert.match(view, /keine Aktion verbraucht/);
  assert.match(view, /data-practice-result/);
  assert.match(view, /data-practice-task-result/);
  assert.match(view, /data-practice-next-action/);
  assert.match(view, /practiceNextStep/);
  assert.match(view, /cardsAvailable: typeof onCards === 'function'/);
  assert.match(view, /fallbackReference/);
  assert.match(view, /data-practice-fallback/);
  assert.match(view, /Runde abgeben und bewerten/);
  assert.match(view, /evaluatePracticeRound\(/);

  assert.equal(readiness.READINESS_NO_AI, 'Keine KI verbunden.');
  const roundSource = source('app/src/practiceRound.js');
  assert.match(roundSource, /'trainer-grade'/);
  assert.match(roundSource, /Schwächstes Thema jetzt üben/);
  assert.match(roundSource, /Karten dazu/);
  assert.match(roundSource, /gradeForPercent/);
  assert.match(roundSource, /practiceRoundAttemptId/);
  assert.match(roundSource, /PRACTICE_ROUND_FALLBACK_SOURCE/);
  assert.match(roundSource, /hadGradedResult/);
  assert.doesNotMatch(roundSource, /PRACTICE_ROUND_NO_REFERENCE/);

  const app = readAppSource();
  assert.match(app, /savePracticeRound/);
  assert.match(app, /assessPracticeTask/);
  assert.match(app, /onOpenSettings/);
  assert.match(app, /navigate\('settings'\)/);
  assert.match(app, /onOpenPlans/);
  assert.match(app, /onPracticeNext=\{openReadinessPractice\}/);
  assert.match(app, /onCards=\{selectedModules\.includes\('cards'\) \? openReadinessCards : undefined\}/);
  assert.match(app, /key=\{planPractice\.sessionKey/);
  assert.match(app, /completeStudyPlanEntry/);
  assert.match(app, /attempt\.empty === true/);
  assert.doesNotMatch(app, /addPracticeAssessment/);
  assert.equal(readiness.addPracticeAssessment, undefined);
  assert.equal(readiness.practiceAssessmentView, undefined);

  const css = source('app/src/public.css');
  assert.match(css, /\.dc-practice__result/);
  assert.match(css, /\.dc-practice__progress/);
  assert.match(css, /\.dc-practice__confirm/);
  assert.match(css, /\.dc-practice__round-results/);
  assert.match(css, /\.dc-practice__task-hint/);
});

// ---------------------------------------------------------------------------
// 8. Jetzt üben ohne KI: gespeicherte Aufgaben und lokale Bewertung
// ---------------------------------------------------------------------------

test('Jetzt üben ohne KI: gespeicherte Aufgaben werden wiederverwendet, Rest aus dem Thema, lokal bewertet', async () => {
  const learning = learningLib.normalizeLearning({
    subjects: [SUBJECT],
    library: [
      {
        id: 'lib-stat',
        kind: 'mock',
        title: 'Probeprüfung Statistik',
        subjectId: 's-math',
        subjectName: 'Mathematik',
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
      {
        id: 'ta-algebra',
        runId: 'run-algebra',
        subjectId: 's-math',
        topic: 'Algebra',
        prompt: 'Löse x + 1 = 2.',
        answer: 'x = 1',
        explanation: 'Auf beiden Seiten 1 abziehen.',
        points: 6,
      },
    ],
  });
  const local = practice.buildLocalPracticeRound({ learning }, ENTRY, { today: TODAY });
  assert.equal(local.mode, 'local');
  assert.equal(local.local, true);
  assert.equal(local.tasks.length, 3);
  assert.equal(local.storedCount, 3, 'Thema zuerst, danach gleiches Fach');
  assert.equal(local.templateCount, 0);
  assert.deepEqual(local.tasks.map((task) => task.origin), ['stored', 'stored', 'stored']);
  assert.equal(local.tasks[0].prompt, 'Was ist der Median?');
  assert.equal(local.tasks[1].prompt, 'Nenne den Mittelwert von 2, 4 und 6.');
  assert.ok(local.tasks[2].prompt.includes('x + 1 = 2'), 'bei zu wenigen Themaufgaben füllt dasselbe Fach auf');
  assert.equal(local.note, practice.PRACTICE_LOCAL_NOTE);

  const oneStored = practice.buildLocalPracticeRound(
    {
      learning: learningLib.normalizeLearning({
        subjects: [SUBJECT],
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
              },
            ],
            durationMinutes: 30,
          },
        ],
      }),
    },
    ENTRY,
    { today: TODAY },
  );
  assert.equal(oneStored.storedCount, 1);
  assert.equal(oneStored.templateCount, 2);
  assert.deepEqual(oneStored.tasks.map((task) => task.origin), ['stored', 'local', 'local']);
  assert.ok(oneStored.tasks[1].prompt.includes('Statistik'));
  assert.ok(oneStored.tasks[2].prompt.includes('Statistik'));

  const answers = Object.fromEntries(local.tasks.map((task) => [task.id, task.answer]));
  const outcome = await practice.evaluatePracticeRound({
    round: local,
    answers,
    entry: ENTRY,
    subjectName: 'Mathematik',
    local: true,
    today: TODAY,
    now: NOW,
  });
  assert.equal(outcome.usedAi, false);
  assert.equal(outcome.actionUsed, 0);
  assert.equal(outcome.requestTaskCount, 0);
  assert.equal(outcome.view.mode, 'local');
  assert.equal(outcome.attempt.usedAi, false);
  assert.equal(outcome.attempt.gradingMode, 'local');
  assert.ok(outcome.view.earnedPoints > 0, 'lokale Bewertung muss Punkte vergeben');
  assert.ok(outcome.view.grade >= 1 && outcome.view.grade <= 6);
  assert.ok(outcome.tasks.every((task) => task.origin === 'stored' || task.origin === 'local'));

  const emptyStored = practice.buildLocalPracticeRound(makeState(), ENTRY, { today: TODAY });
  assert.equal(emptyStored.mode, 'local');
  assert.equal(emptyStored.storedCount, 0);
  assert.equal(emptyStored.templateCount, 3);
  assert.ok(emptyStored.tasks.every((task) => task.origin === 'local'));
});

test('Jetzt üben Oberfläche: klarer Satz ohne KI, kein Aktionspreis im lokalen Modus', () => {
  const view = source('app/src/StudyPlanPractice.jsx');
  assert.match(view, /data-practice-mode=\{localMode \? 'local' : 'ai'\}/);
  assert.match(view, /data-practice-local-note="missing-key"/);
  assert.match(view, /localPracticeNote\('missing-key', \{ prefix: false \}\)/);
  assert.match(view, /localPracticeNote\('quota', \{ prefix: false \}\)/);
  assert.match(view, /\{quota && !localMode \? \(/);
  assert.match(view, /Runde ohne KI starten/);
  assert.match(view, /Diese Runde kostet keine KI-Aktion und funktioniert auch ohne Internet/);
  assert.match(view, /data-practice-local-result/);

  assert.equal(practice.localPracticeNote('missing-key', { prefix: false }), practice.PRACTICE_LOCAL_NOTE);
  assert.match(practice.localPracticeNote('missing-key'), /^Keine KI verbunden\./);
  assert.match(practice.localPracticeNote('quota'), /^Alle KI-Aktionen sind aufgebraucht\./);
  assert.match(practice.localPracticeNote('missing-key'), /gespeicherte Aufgaben/);
  assert.match(practice.localPracticeNote('missing-key'), /keine KI-Aktion verbraucht/);
});

test('Runde 10: Jetzt üben ohne Materialtext prüft Vorlagen nur formal und bietet Nochmal üben', async () => {
  const entry = { ...ENTRY, topic: 'Algebra' };
  const round = practice.buildLocalPracticeRound(makeState(), entry, { today: TODAY });
  assert.equal(round.fallbackReference, true);
  assert.equal(round.tasks.length, 3);
  assert.ok(round.tasks.every((task) => task.referenceFallback === true));

  const answers = {
    L1: 'Algebra beschreibt den Umgang mit Variablen und Gleichungen. Zum Beispiel löst man x + 2 = 5 nach x auf.',
    L2: 'Algebra nutzt Rechenregeln und Umformungen. Beispiel: 2x = 6 wird zu x = 3.',
    L3: 'Algebra ist ein Teilgebiet der Mathematik.',
  };
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers,
    entry,
    subjectName: 'Mathematik',
    local: true,
    today: TODAY,
    now: NOW,
  });
  assert.equal(outcome.usedAi, false);
  assert.equal(outcome.actionUsed, 0);
  assert.equal(outcome.tasks[0].earnedPoints, outcome.tasks[0].points, 'plausible Antwort ohne Materialtext wird nicht mit 0 bestraft');
  assert.ok(outcome.tasks[1].earnedPoints >= 5, 'Singular/Plural des Themas zählt als Themenbezug');
  assert.ok(outcome.view.earnedPoints > 0 && outcome.view.earnedPoints < outcome.view.maxPoints);
  assert.ok(outcome.tasks.every((task) => task.referenceFallback === true));
  assert.match(outcome.tasks[0].feedback, /Formal geprüft/);
  assert.match(outcome.tasks[0].feedback, /fachliche Richtigkeit/);
  assert.match(outcome.tasks[2].feedback, /Noch offen:/);
  const feedbackText = outcome.tasks.map((task) => `${task.feedback} ${task.hint} ${task.missing}`).join(' ');
  assert.doesNotMatch(feedbackText, /von der musterlösung fehlen|erwartet werden|mathematik|thema:/i);
  assert.doesNotMatch(feedbackText, /Es fehlen noch ein klarer/i);

  const view = source('app/src/StudyPlanPractice.jsx');
  assert.match(view, /hasFallbackTasks/);
  assert.match(view, /data-practice-restart/);
  assert.match(view, /Nochmal üben/);
  assert.match(view, /const restartRound = \(\) =>/);
});
