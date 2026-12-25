import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

import {
  PROBELAUF_CLASS,
  PROBELAUF_EXAMS,
  PROBELAUF_GRADE_RULES,
  PROBELAUF_STRONG_PCT,
  probelaufExam,
} from '../../app/src/probelaufData.js';
import {
  PROBELAUF_SESSION_KEY,
  buildProbelaufPrintModel,
  clearProbelaufSession,
  createProbelaufSession,
  elapsedProbelaufSeconds,
  finishProbelaufSession,
  formatProbelaufClock,
  gradeForProbelauf,
  gradeProbelauf,
  isProbelaufAnswerCorrect,
  loadProbelaufSession,
  normalizeProbelaufSession,
  pauseProbelauf,
  probelaufGradeRows,
  probelaufStructure,
  probelaufTasks,
  remainingProbelaufSeconds,
  resumeProbelauf,
  saveProbelaufSession,
  setProbelaufAnswer,
  setProbelaufIndex,
} from '../../app/src/probelauf.js';
import * as mistakeBook from '../../app/src/mistakeBook.js';
import {
  BANK_CLASSES,
  buildExerciseBank,
  filterExercises,
  validateExerciseBank,
} from '../../app/src/uebungen.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const readJson = (relative) => JSON.parse(read(relative));
const T0 = Date.parse('2026-12-25T10:00:00.000Z');
const TODAY = '2026-12-25';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    raw: map,
  };
}

function answerAllCorrect(session, exam) {
  let next = session;
  for (const task of probelaufTasks(exam)) {
    next = setProbelaufAnswer(next, exam, task.id, task.type === 'mc' ? task.richtig : task.antwort);
  }
  return next;
}

test('R40: sechs vollständige Probeläufe mit Fach, Klasse 10, Zeit, Punkten, Teilen und Themen', () => {
  assert.equal(PROBELAUF_EXAMS.length, 6);
  assert.equal(PROBELAUF_CLASS, 10);
  const expected = {
    Mathematik: { minutes: 150, totalPoints: 60, tasks: 18 },
    Deutsch: { minutes: 180, totalPoints: 60, tasks: 18 },
    Englisch: { minutes: 120, totalPoints: 60, tasks: 18 },
    Physik: { minutes: 90, totalPoints: 40, tasks: 16 },
    Biologie: { minutes: 90, totalPoints: 40, tasks: 16 },
    Geschichte: { minutes: 90, totalPoints: 40, tasks: 16 },
  };
  const ids = new Set();
  for (const exam of PROBELAUF_EXAMS) {
    const want = expected[exam.fach];
    assert.ok(want, `${exam.fach} ist erwartet.`);
    assert.equal(exam.id, exam.fachKey);
    assert.equal(exam.klasse, 10);
    assert.equal(exam.minutes, want.minutes, `${exam.fach}: Prüfungszeit`);
    assert.equal(exam.totalPoints, want.totalPoints, `${exam.fach}: Gesamtpunkte`);
    assert.ok(exam.zeitHinweis.length > 20, `${exam.fach}: Zeit ehrlich erklärt`);
    assert.ok(exam.aufbauHinweis.length > 20, `${exam.fach}: Aufbau erklärt`);
    assert.ok(Array.isArray(exam.sections) && exam.sections.length >= 2, `${exam.fach}: Teile`);
    const tasks = probelaufTasks(exam);
    assert.equal(tasks.length, want.tasks, `${exam.fach}: Aufgabenanzahl`);
    assert.equal(tasks.reduce((sum, task) => sum + task.points, 0), exam.totalPoints);
    for (const task of tasks) {
      assert.ok(!ids.has(task.id), `Doppelte Aufgaben-ID ${task.id}`);
      ids.add(task.id);
      assert.match(task.id, /^pr-[a-z]{2}-\d{2}$/);
      assert.ok(['mc', 'short'].includes(task.type), `${task.id}: Aufgabentyp`);
      assert.ok(Number.isInteger(task.points) && task.points >= 1 && task.points <= 6);
      assert.ok(task.topic && task.frage.length > 15 && task.erklaerung.length > 20);
      if (task.type === 'mc') {
        assert.equal(task.antworten.length, 4, `${task.id}: vier Antworten`);
        assert.equal(new Set(task.antworten).size, 4, `${task.id}: Antworten eindeutig`);
        assert.ok(task.richtig >= 0 && task.richtig <= 3, `${task.id}: richtige Antwort`);
        assert.equal(task.antwort, undefined);
      } else {
        assert.ok(task.antwort && task.antwort.length > 0, `${task.id}: Musterantwort`);
        assert.ok(Array.isArray(task.akzeptiert) && task.akzeptiert.length >= 1);
        assert.ok(task.akzeptiert.includes(task.antwort), `${task.id}: Musterantwort akzeptiert`);
      }
    }
    const structure = probelaufStructure(exam);
    assert.equal(structure.taskCount, want.tasks);
    assert.equal(structure.totalPoints, want.totalPoints);
    assert.equal(
      structure.sections.reduce((sum, section) => sum + section.totalPoints, 0),
      exam.totalPoints,
    );
    assert.equal(
      structure.topics.reduce((sum, topic) => sum + topic.points, 0),
      exam.totalPoints,
    );
    assert.ok(structure.types.some((type) => type.type === 'mc'), `${exam.fach}: Multiple Choice`);
    assert.ok(structure.types.some((type) => type.type === 'short'), `${exam.fach}: Kurzantwort`);
  }
});

test('R40: jede Prüfung erreicht mit richtigen Antworten die volle Punktzahl und Note 1', () => {
  for (const exam of PROBELAUF_EXAMS) {
    const start = createProbelaufSession(exam, { now: T0, id: `full-${exam.id}` });
    let session = answerAllCorrect(start, exam);
    const finished = finishProbelaufSession(session, exam, { now: T0 + 60 * 1000 });
    const result = gradeProbelauf(finished, exam, { now: T0 + 60 * 1000 });
    assert.equal(result.points, exam.totalPoints, `${exam.fach}: volle Punktzahl`);
    assert.equal(result.maxPoints, exam.totalPoints);
    assert.equal(result.percent, 100);
    assert.equal(result.grade, 1);
    assert.equal(result.gradeLabel, 'sehr gut');
    assert.equal(result.passed, true);
    assert.equal(result.wrongAnswered, 0);
    assert.equal(result.unansweredCount, 0);
    assert.equal(result.strongTopics.length, result.topics.length);
    assert.equal(result.weakTopics.length, 0);
    assert.match(result.reviewSentence, /Alle Themen saßen und alle Punkte sind erreicht/);
    assert.equal(result.timeUsedSeconds, 60);
    assert.equal(result.mistakeAttempt.tasks.filter((task) => task.earnedPoints < task.points).length, 0);
  }
});

test('R40: alle akzeptierten Schreibweisen werden als richtig bewertet, falsche nicht', () => {
  for (const exam of PROBELAUF_EXAMS) {
    for (const task of probelaufTasks(exam)) {
      if (task.type === 'mc') {
        assert.equal(isProbelaufAnswerCorrect(task, task.richtig), true);
        assert.equal(isProbelaufAnswerCorrect(task, (task.richtig + 1) % 4), false);
      } else {
        for (const variant of task.akzeptiert) {
          assert.equal(
            isProbelaufAnswerCorrect(task, variant),
            true,
            `${task.id}: akzeptierte Antwort „${variant}“`,
          );
        }
        assert.equal(isProbelaufAnswerCorrect(task, 'völlig falscheantwort'), false);
        assert.equal(isProbelaufAnswerCorrect(task, '   '), false);
      }
    }
  }
});

test('R40: Rechenzeichen und Ziffernfolgen werden nicht weg-normalisiert', () => {
  const byId = Object.fromEntries(
    PROBELAUF_EXAMS.flatMap((exam) => probelaufTasks(exam)).map((task) => [task.id, task]),
  );
  // Brüche und Koordinaten dürfen nicht als zusammengezogene Zahl gelten.
  for (const [id, wrongInput, rightInput] of [
    ['pr-bi-04', '12', '1/2'],
    ['pr-ma-05', '13', '1/3'],
    ['pr-ma-16', '136', '1/36'],
    ['pr-ma-08', '25', '2|5'],
    ['pr-ma-10', '32', '3|2'],
  ]) {
    assert.equal(isProbelaufAnswerCorrect(byId[id], wrongInput), false, `${id}: „${wrongInput}“ ist falsch`);
    assert.equal(isProbelaufAnswerCorrect(byId[id], rightInput), true, `${id}: „${rightInput}“ ist richtig`);
  }
  // Erlaubte Schreibweisen bleiben erlaubt.
  for (const [id, input] of [
    ['pr-bi-04', '50 %'],
    ['pr-bi-04', '0,5'],
    ['pr-bi-04', '1:2'],
    ['pr-ma-08', '(2;5)'],
    ['pr-ma-08', 'x = 2, y = 5'],
    ['pr-ma-08', 'x=2 y=5'],
    ['pr-ma-14', '73.08'],
    ['pr-ma-14', '73,08 €'],
    ['pr-ma-18', '38.7°'],
    ['pr-de-13', 'regnet,'],
    ['pr-de-13', ' Regnet '],
    ['pr-de-03', 'Lern Apps'],
    ['pr-en-17', 'Can you help me please?'],
    ['pr-en-17', 'Could you help me, please?'],
    ['pr-ge-02', '2. Weltkrieg'],
    ['pr-ph-02', '0.5 A'],
    ['pr-ph-02', '500 mA'],
    ['pr-ph-14', '40 N/m²'],
  ]) {
    assert.equal(isProbelaufAnswerCorrect(byId[id], input), true, `${id}: „${input}“ ist erlaubt`);
  }
  // Andere falsche Zahlen bleiben falsch.
  assert.equal(isProbelaufAnswerCorrect(byId['pr-ma-14'], '7308'), false);
  assert.equal(isProbelaufAnswerCorrect(byId['pr-bi-04'], '05'), false);
  assert.equal(isProbelaufAnswerCorrect(byId['pr-ma-08'], '2,5'), false);
});

test('R40: Notenschlüssel rechnet an allen Grenzen richtig und ist offen berechenbar', () => {
  assert.equal(PROBELAUF_GRADE_RULES.length, 6);
  assert.deepEqual(
    PROBELAUF_GRADE_RULES.map((rule) => [rule.note, rule.minPercent]),
    [
      [1, 92],
      [2, 81],
      [3, 67],
      [4, 50],
      [5, 30],
      [6, 0],
    ],
  );
  // 60-Punkte-Prüfungen: 56/49/41/30/18 sind die Punktegrenzen.
  const sixty = [
    [60, 1],
    [56, 1],
    [55, 2],
    [49, 2],
    [48, 3],
    [41, 3],
    [40, 4],
    [30, 4],
    [29, 5],
    [18, 5],
    [17, 6],
    [0, 6],
  ];
  for (const [points, note] of sixty) assert.equal(gradeForProbelauf(points, 60), note, `${points}/60`);
  // 40-Punkte-Prüfungen: 37/33/27/20/12 sind die Punktegrenzen.
  const forty = [
    [40, 1],
    [37, 1],
    [36, 2],
    [33, 2],
    [32, 3],
    [27, 3],
    [26, 4],
    [20, 4],
    [19, 5],
    [12, 5],
    [11, 6],
    [0, 6],
  ];
  for (const [points, note] of forty) assert.equal(gradeForProbelauf(points, 40), note, `${points}/40`);
  assert.equal(gradeForProbelauf(0, 0), 6);

  for (const exam of PROBELAUF_EXAMS) {
    const rows = probelaufGradeRows(exam);
    assert.equal(rows.length, 6);
    assert.equal(rows[0].minPoints, exam.totalPoints === 60 ? 56 : 37);
    assert.equal(rows[0].maxPoints, exam.totalPoints);
    assert.equal(rows[5].minPoints, 0);
    assert.equal(rows[5].maxPoints, exam.totalPoints === 60 ? 17 : 11);
    for (let index = 1; index < rows.length; index += 1) {
      assert.equal(rows[index].maxPoints, rows[index - 1].minPoints - 1, `${exam.fach}: lückenlos`);
      assert.ok(rows[index].minPoints <= rows[index].maxPoints);
      assert.equal(gradeForProbelauf(rows[index].minPoints, exam.totalPoints), rows[index].note);
      assert.equal(gradeForProbelauf(rows[index].maxPoints, exam.totalPoints), rows[index].note);
      assert.equal(
        gradeForProbelauf(rows[index].maxPoints + 1, exam.totalPoints),
        rows[index - 1].note,
      );
    }
    assert.equal(rows.find((row) => row.note === 4).minPoints, exam.totalPoints / 2);
  }
});

test('R40: Timer läuft rückwärts, Pause friert ein, Abgabe speichert die genutzte Zeit', () => {
  const exam = probelaufExam('mathematik');
  const session = createProbelaufSession(exam, { now: T0, id: 'timer-1' });
  assert.equal(session.totalSeconds, 150 * 60);
  assert.equal(remainingProbelaufSeconds(session, T0), 9000);
  assert.equal(remainingProbelaufSeconds(session, T0 + 65 * 1000), 8935);
  assert.equal(formatProbelaufClock(9000), '2:30:00');
  assert.equal(formatProbelaufClock(59), '00:59');

  const paused = pauseProbelauf(session, T0 + 60 * 1000);
  assert.equal(paused.paused, true);
  assert.equal(remainingProbelaufSeconds(paused, T0 + 10 * 60 * 1000), 8940);
  assert.equal(elapsedProbelaufSeconds(paused, T0 + 10 * 60 * 1000), 60);

  const resumed = resumeProbelauf(paused, T0 + 10 * 60 * 1000);
  assert.equal(resumed.paused, false);
  assert.equal(remainingProbelaufSeconds(resumed, T0 + 10 * 60 * 1000), 8940);
  assert.equal(remainingProbelaufSeconds(resumed, T0 + 10 * 60 * 1000 + 30 * 1000), 8910);

  const finished = finishProbelaufSession(resumed, exam, {
    now: T0 + 10 * 60 * 1000 + 30 * 1000,
    reason: 'manual',
  });
  assert.equal(finished.finished, true);
  assert.equal(finished.finishReason, 'manual');
  assert.equal(finished.timeUsedSeconds, 90);
  assert.equal(elapsedProbelaufSeconds(finished, T0 + 20 * 60 * 1000), 90);
  assert.equal(remainingProbelaufSeconds(finished, T0 + 90 * 1000), 0);

  // Ablauf der Zeit: automatische Abgabe, volle Zeit gilt als genutzt.
  const timedOut = finishProbelaufSession(session, exam, {
    now: T0 + 150 * 60 * 1000 + 5000,
    reason: 'time',
  });
  assert.equal(timedOut.finished, true);
  assert.equal(timedOut.finishReason, 'time');
  assert.equal(timedOut.timeUsedSeconds, 9000);
  assert.equal(timedOut.finishedAt, new Date(T0 + 150 * 60 * 1000).toISOString());

  // Auch ohne ausdrückliches "time" wird bei 0:00 automatisch abgegeben.
  const overrun = finishProbelaufSession(session, exam, { now: T0 + 9000 * 1000 });
  assert.equal(overrun.finishReason, 'time');
  assert.equal(overrun.timeUsedSeconds, 9000);
});

test('R40: Antworten können geändert werden, Stand überlebt Neuladen, Beschädigtes wird verworfen', () => {
  const exam = probelaufExam('physik');
  const tasks = probelaufTasks(exam);
  const storage = memoryStorage();
  let session = createProbelaufSession(exam, { now: T0, id: 'edit-1' });

  const mcTask = tasks.find((task) => task.type === 'mc');
  const shortTask = tasks.find((task) => task.type === 'short');
  session = setProbelaufAnswer(session, exam, mcTask.id, (mcTask.richtig + 1) % 4);
  assert.equal(session.answers[mcTask.id], (mcTask.richtig + 1) % 4);
  session = setProbelaufAnswer(session, exam, mcTask.id, mcTask.richtig);
  assert.equal(session.answers[mcTask.id], mcTask.richtig, 'Multiple-Choice-Antwort geändert');
  session = setProbelaufAnswer(session, exam, shortTask.id, 'erste Antwort');
  session = setProbelaufAnswer(session, exam, shortTask.id, 'zweite Antwort');
  assert.equal(session.answers[shortTask.id], 'zweite Antwort', 'Kurzantwort geändert');
  session = setProbelaufAnswer(session, exam, shortTask.id, '   ');
  assert.equal(shortTask.id in session.answers, false, 'Leere Kurzantwort zählt als offen');
  session = setProbelaufAnswer(session, exam, shortTask.id, shortTask.antwort);
  assert.equal(session.answers[shortTask.id], shortTask.antwort);

  session = setProbelaufIndex(session, exam, 6);
  assert.equal(session.index, 6);
  session = setProbelaufIndex(session, exam, 999);
  assert.equal(session.index, tasks.length - 1);
  session = setProbelaufIndex(session, exam, -5);
  assert.equal(session.index, 0);
  session = setProbelaufIndex(session, exam, 3);
  session = pauseProbelauf(session, T0 + 120 * 1000);
  assert.equal(saveProbelaufSession(session, storage), true);
  const loaded = loadProbelaufSession(storage);
  assert.equal(loaded.id, 'edit-1');
  assert.equal(loaded.paused, true);
  assert.equal(loaded.pausedRemainingSeconds, 90 * 60 - 120);
  assert.equal(loaded.answers[mcTask.id], mcTask.richtig);
  assert.equal(loaded.answers[shortTask.id], shortTask.antwort);
  assert.equal(loaded.index, 3);

  // Antworten nach dem Abgeben sind nicht mehr änderbar.
  const finished = finishProbelaufSession(loaded, exam, {
    now: T0 + 200 * 1000,
    reason: 'manual',
  });
  const afterFinish = setProbelaufAnswer(finished, exam, mcTask.id, (mcTask.richtig + 1) % 4);
  assert.equal(afterFinish.answers[mcTask.id], mcTask.richtig);

  // Beschädigte oder nicht passende Stände werden verworfen.
  assert.equal(normalizeProbelaufSession(null), null);
  assert.equal(normalizeProbelaufSession({ examId: 'gibt-es-nicht' }), null);
  assert.equal(
    normalizeProbelaufSession({ ...JSON.parse(JSON.stringify(session)), totalSeconds: 5 }),
    null,
  );
  assert.equal(
    normalizeProbelaufSession({
      ...JSON.parse(JSON.stringify(session)),
      answers: { unbekannt: 'x' },
      finished: true,
      finishReason: 'quatsch',
    }),
    null,
  );
  storage.setItem(PROBELAUF_SESSION_KEY, '{kaputt');
  assert.equal(loadProbelaufSession(storage), null);
  assert.equal(clearProbelaufSession(storage), true);
  assert.equal(storage.getItem(PROBELAUF_SESSION_KEY), null);
});

test('R40: Themenschwelle ab 67 % gilt exakt und rundet nicht auf', () => {
  const exam = probelaufExam('englisch');
  const tasks = probelaufTasks(exam);
  let session = createProbelaufSession(exam, { now: T0, id: 'edge-topic' });
  for (const task of tasks) {
    if (task.id === 'pr-en-07') {
      session = setProbelaufAnswer(session, exam, task.id, 'falsch');
    } else {
      session = setProbelaufAnswer(
        session,
        exam,
        task.id,
        task.type === 'mc' ? task.richtig : task.antwort,
      );
    }
  }
  const result = gradeProbelauf(
    finishProbelaufSession(session, exam, { now: T0 + 1000 }),
    exam,
  );
  const tenses = result.topics.find((topic) => topic.topic === 'Tenses');
  assert.equal(tenses.points, 6);
  assert.equal(tenses.maxPoints, 9);
  assert.equal(tenses.strong, false, '6 von 9 = 66,67 % ist noch nicht ab 67 %');
  assert.equal(tenses.label, 'sitzt noch nicht');
  assert.equal(tenses.percent, 66, 'Anzeige rundet 66,67 % nicht auf 67 %');
  assert.ok(result.weakTopics.some((topic) => topic.topic === 'Tenses'));
  assert.match(result.reviewSentence, /Tenses/);
});

test('R40: Auswertung liefert Themenstärke, Aufgaben mit Lösung und ehrlichen Wiederholungssatz', () => {
  const exam = probelaufExam('physik');
  const tasks = probelaufTasks(exam);
  let session = createProbelaufSession(exam, { now: T0, id: 'review-1' });
  // Alle Aufgaben richtig, außer zwei Aufgaben im Thema Wärmelehre.
  const heat = tasks.filter((task) => task.topic === 'Wärmelehre').slice(0, 2);
  for (const task of tasks) {
    const wrong = heat.some((entry) => entry.id === task.id);
    const value = task.type === 'mc'
      ? (wrong ? (task.richtig + 1) % 4 : task.richtig)
      : wrong
        ? 'falsch'
        : task.antwort;
    session = setProbelaufAnswer(session, exam, task.id, value);
  }
  const finished = finishProbelaufSession(session, exam, { now: T0 + 5 * 60 * 1000 });
  const result = gradeProbelauf(finished, exam);

  assert.equal(result.points, exam.totalPoints - heat.reduce((sum, task) => sum + task.points, 0));
  assert.equal(result.wrongAnswered, 2);
  assert.equal(result.unansweredCount, 0);
  assert.equal(result.timeUsedSeconds, 300);
  const heatStat = result.topics.find((topic) => topic.topic === 'Wärmelehre');
  assert.equal(heatStat.strong, false);
  assert.equal(heatStat.label, 'sitzt noch nicht');
  assert.ok(heatStat.percent < PROBELAUF_STRONG_PCT);
  assert.deepEqual(result.weakTopics.map((topic) => topic.topic), ['Wärmelehre']);
  assert.ok(result.strongTopics.length >= 3);
  assert.match(result.reviewSentence, /^Zuerst wiederholen: Wärmelehre/);
  assert.match(result.reviewSentence, /Saß:/);
  assert.equal(
    result.reviewByTopic.map((topic) => topic.topic).join('|'),
    [...result.reviewByTopic.map((topic) => topic.topic)].sort((a, b) => a.localeCompare(b, 'de')).join('|'),
    'Themen alphabetisch sortiert',
  );
  assert.equal(result.reviewByTopic.flatMap((topic) => topic.results).length, tasks.length);
  for (const row of result.results) {
    assert.ok(row.correctAnswer && row.erklaerung, `${row.id}: Lösung und Erklärung`);
    assert.ok(row.frage && row.topic && row.number);
    if (row.answered) assert.ok(row.userAnswer);
    else assert.equal(row.userAnswer, '');
  }
  const wrongRows = result.results.filter((row) => row.answered && !row.correct);
  assert.equal(wrongRows.length, 2);
  for (const row of wrongRows) assert.equal(row.earnedPoints, 0);
  // Nicht beantwortete Aufgaben sind ehrlich als offen markiert.
  const partial = gradeProbelauf(
    finishProbelaufSession(
      setProbelaufAnswer(createProbelaufSession(exam, { now: T0, id: 'partial' }), exam, tasks[0].id, tasks[0].type === 'mc' ? tasks[0].richtig : tasks[0].antwort),
      exam,
      { now: T0 + 1000 },
    ),
    exam,
  );
  assert.equal(partial.unansweredCount, tasks.length - 1);
  assert.equal(partial.mistakeAttempt.tasks.filter((task) => task.empty).length, tasks.length - 1);
});

test('R40: Übungsrunde nur mit Probelauf-Fehlern mischt keine alten Einträge und nimmt alle offenen', () => {
  const base = mistakeBook.addManualMistakeEntry(mistakeBook.emptyMistakeBook(), {
    subjectName: 'Deutsch',
    topic: 'Altes Thema',
    prompt: 'Alte fällige Aufgabe aus dem Prüfungstrainer',
    answer: 'Alte Musterantwort',
    date: '2026-12-20',
  }).book;
  const wrongTasks = Array.from({ length: 4 }, (_, index) => ({
    id: `custom-${index + 1}`,
    topic: index < 2 ? 'Quadratische Funktionen' : 'Lineare Gleichungen',
    prompt: `Probelauf-Aufgabe Nummer ${index + 1}`,
    points: 2,
    earnedPoints: 0,
    answered: true,
    empty: false,
    type: 'short',
    userAnswer: 'falsch',
    correctAnswer: 'richtig',
    akzeptiert: ['richtig'],
    explanation: 'Erklärung',
    klasse: 10,
  }));
  const book = mistakeBook.recordProbelaufAttempt(base, {
    source: 'probelauf',
    subjectName: 'Mathematik',
    subjectId: 'bank-mathematik',
    klasse: 10,
    completedAt: '2026-12-25T10:00:00.000Z',
    tasks: wrongTasks,
  });
  assert.equal(book.entries.length, 5);
  const oldEntry = book.entries.find((entry) => entry.source === 'manual');
  assert.ok(oldEntry, 'alter fälliger Eintrag bleibt im Heft');
  const probelaufEntries = book.entries.filter((entry) => entry.source === 'probelauf');
  assert.equal(probelaufEntries.length, 4);

  const round = mistakeBook.buildProbelaufRound(book.entries);
  assert.equal(round.length, 4, 'alle vier offenen Probelauf-Aufgaben, nicht auf drei begrenzt');
  assert.ok(round.every((entry) => entry.source === 'probelauf' && entry.klasse === 10));
  assert.ok(round.every((entry) => entry.id !== oldEntry.id), 'alte Trainer-Aufgabe nicht in der Probelauf-Runde');
  assert.ok(round.some((entry) => entry.topic === 'Quadratische Funktionen'));
  assert.deepEqual(
    mistakeBook.buildProbelaufRound(book.entries, { limit: 2 }).length,
    2,
  );
  // Die normale kurze Runde bleibt auf drei begrenzt und darf weiter mischen.
  const mixed = mistakeBook.buildTodayRound(book.entries, { limit: 3, today: TODAY });
  assert.equal(mixed.length, 3);
  // Nach einer richtigen Lösung verschwindet nur die Probelauf-Aufgabe.
  const after = mistakeBook.applyMistakePracticeResult(book, probelaufEntries[0].id, true, {
    at: '2026-12-25T11:00:00.000Z',
    removeOnCorrect: true,
  });
  assert.equal(after.entries.filter((entry) => entry.source === 'probelauf').length, 3);
  assert.equal(after.entries.filter((entry) => entry.source === 'manual').length, 1);
  assert.equal(mistakeBook.buildProbelaufRound(after.entries).length, 3);
});

test('R40: Fehlerheft nimmt falsche Aufgaben aus dem Probelauf mit Fach, Klasse 10 und Thema auf', () => {
  const exam = probelaufExam('biologie');
  const tasks = probelaufTasks(exam);
  let session = createProbelaufSession(exam, { now: T0, id: 'book-1' });
  // Zwei falsch beantwortet, eine richtig, Rest offen.
  const mcWrong = tasks.find((task) => task.type === 'mc');
  const shortWrong = tasks.find((task) => task.type === 'short');
  const correctTask = tasks.find((task) => task.id !== mcWrong.id && task.id !== shortWrong.id);
  session = setProbelaufAnswer(session, exam, mcWrong.id, (mcWrong.richtig + 1) % 4);
  session = setProbelaufAnswer(session, exam, shortWrong.id, 'falsche Antwort');
  session = setProbelaufAnswer(
    session,
    exam,
    correctTask.id,
    correctTask.type === 'mc' ? correctTask.richtig : correctTask.antwort,
  );
  const finished = finishProbelaufSession(session, exam, { now: T0 + 120 * 1000 });
  const result = gradeProbelauf(finished, exam);
  assert.equal(result.mistakeAttempt.source, 'probelauf');
  assert.equal(result.mistakeAttempt.subjectName, 'Biologie');
  assert.equal(result.mistakeAttempt.klasse, 10);

  const book = mistakeBook.recordProbelaufAttempt(mistakeBook.emptyMistakeBook(), result.mistakeAttempt);
  assert.equal(book.entries.length, 2, 'Nur falsch beantwortete Aufgaben, keine leeren');
  for (const entry of book.entries) {
    assert.equal(entry.subjectName, 'Biologie');
    assert.equal(entry.klasse, 10);
    assert.equal(entry.source, 'probelauf');
    assert.ok(entry.topic && entry.prompt && entry.answer && entry.explanation);
    assert.ok(entry.points > 0);
    assert.equal(entry.settled, false);
    assert.equal(entry.nextReviewOn, TODAY, 'sofort im Fehlerheft fällig');
  }
  const mcEntry = book.entries.find((entry) => entry.prompt === mcWrong.frage);
  assert.equal(mcEntry.type, 'mc');
  assert.equal(mcEntry.options.length, 4);
  assert.equal(mcEntry.correctIndex, mcWrong.richtig);
  const shortEntry = book.entries.find((entry) => entry.prompt === shortWrong.frage);
  assert.equal(shortEntry.type, 'open');
  assert.ok(shortEntry.accepted.includes(shortWrong.antwort), 'akzeptierte Kurzantworten bleiben erhalten');
  assert.equal(mistakeBook.mistakeBookStats(book.entries).open, 2);

  // Übungsrunde aus dem Fehlerheft enthält nur diese Aufgaben.
  const round = mistakeBook.buildTodayRound(book.entries, { today: TODAY });
  assert.equal(round.length, 2);
  assert.ok(round.every((entry) => entry.source === 'probelauf' && entry.klasse === 10));
  assert.equal(mistakeBook.countWrongAttemptTasks(result.mistakeAttempt.tasks), 2);

  // Der Nachtrag aus dem Lernstand darf Probelauf-Fehler nicht als
  // Trainer-Aufgaben ein zweites Mal verbuchen (sonst wäre „heute dran“ leer).
  const synced = mistakeBook.syncMistakeBookWithLearning(book, {
    subjects: [{ id: 'bank-biologie', name: 'Biologie' }],
    trainerAttempts: result.records,
  });
  assert.equal(synced.entries.length, 2);
  for (const entry of synced.entries) {
    assert.equal(entry.source, 'probelauf');
    assert.equal(entry.nextReviewOn, TODAY);
    assert.equal(entry.wrongCount, 1);
  }
  assert.equal(mistakeBook.buildTodayRound(synced.entries, { today: TODAY }).length, 2);

  // Speicherung im Browser-Speicher.
  const storage = memoryStorage();
  const stored = mistakeBook.recordProbelaufInStorage(result.mistakeAttempt, { storage });
  assert.equal(stored.entries.length, 2);
  const reread = mistakeBook.loadMistakeBook(storage);
  assert.equal(reread.entries.length, 2);
  assert.equal(reread.entries[0].klasse, 10);
});

test('R40: Fehlerheft entfernt Probelauf-Aufgaben nach richtiger Lösung sofort', () => {
  const exam = probelaufExam('mathematik');
  const tasks = probelaufTasks(exam);
  let session = createProbelaufSession(exam, { now: T0, id: 'book-2' });
  session = setProbelaufAnswer(session, exam, tasks[0].id, tasks[0].type === 'mc' ? (tasks[0].richtig + 1) % 4 : 'falsch');
  session = setProbelaufAnswer(session, exam, tasks[1].id, tasks[1].type === 'mc' ? (tasks[1].richtig + 1) % 4 : 'falsch');
  const first = gradeProbelauf(finishProbelaufSession(session, exam, { now: T0 + 60 * 1000 }), exam);
  let book = mistakeBook.recordProbelaufAttempt(mistakeBook.emptyMistakeBook(), first.mistakeAttempt);
  assert.equal(book.entries.length, 2);
  const [entryA, entryB] = book.entries;

  // Falsche Antwort in der Übungsrunde lässt den Eintrag offen.
  const afterWrong = mistakeBook.applyMistakePracticeResult(book, entryA.id, false, {
    at: '2026-12-25T11:00:00.000Z',
    removeOnCorrect: true,
  });
  assert.equal(afterWrong.entries.length, 2);
  assert.equal(mistakeBook.mistakeBookStats(afterWrong.entries).open, 2);

  // Eine richtige Lösung entfernt den Probelauf-Eintrag ganz.
  const afterPractice = mistakeBook.applyMistakePracticeResult(book, entryA.id, true, {
    at: '2026-12-25T11:05:00.000Z',
    removeOnCorrect: true,
  });
  assert.equal(afterPractice.entries.length, 1);
  assert.equal(afterPractice.entries[0].id, entryB.id);
  assert.equal(mistakeBook.mistakeBookStats(afterPractice.entries).open, 1);

  // Spätere richtige Lösung im selben Probelauf entfernt den Eintrag ebenfalls.
  let retry = createProbelaufSession(exam, { now: T0 + 2 * 60 * 60 * 1000, id: 'book-3' });
  retry = setProbelaufAnswer(retry, exam, tasks[1].id, tasks[1].type === 'mc' ? tasks[1].richtig : tasks[1].antwort);
  retry = setProbelaufAnswer(retry, exam, tasks[0].id, 'weiter falsch');
  const second = gradeProbelauf(finishProbelaufSession(retry, exam, { now: T0 + 2 * 60 * 60 * 1000 + 60 * 1000 }), exam);
  const afterRetry = mistakeBook.recordProbelaufAttempt(book, second.mistakeAttempt);
  assert.equal(afterRetry.entries.length, 1);
  assert.equal(afterRetry.entries[0].id, entryA.id, 'richtig gelöste Aufgabe verschwindet, falsche bleibt');
  assert.equal(mistakeBook.mistakeBookStats(afterRetry.entries).open, 1);
  // Normale Alt-Einträge behalten ihr bisheriges Verhalten (zweimal richtig).
  const legacyBook = mistakeBook.addManualMistakeEntry(mistakeBook.emptyMistakeBook(), {
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    prompt: 'Alte Aufgabe aus Runde 20',
    answer: 'Muster',
    date: TODAY,
  }).book;
  const legacyOnce = mistakeBook.applyMistakePracticeResult(legacyBook, legacyBook.entries[0].id, true, {
    at: '2026-12-25T12:00:00.000Z',
  });
  assert.equal(legacyOnce.entries.length, 1, 'Alt-Einträge bleiben nach einmal richtig');
});

test('R40: Druckmodell liefert Aufgabenblatt ohne Lösungen und Lösungsblatt mit Erklärungen', () => {
  for (const exam of PROBELAUF_EXAMS) {
    const tasksModel = buildProbelaufPrintModel(exam, 'tasks');
    const solutionModel = buildProbelaufPrintModel(exam, 'solutions');
    assert.equal(tasksModel.mode, 'tasks');
    assert.equal(tasksModel.fach, exam.fach);
    assert.equal(tasksModel.klasse, 10);
    assert.equal(tasksModel.minutes, exam.minutes);
    assert.equal(tasksModel.totalPoints, exam.totalPoints);
    assert.deepEqual(tasksModel.gradeRows, []);
    const printedTasks = tasksModel.sections.flatMap((section) => section.tasks);
    const sourceTasks = probelaufTasks(exam);
    assert.equal(printedTasks.length, sourceTasks.length);
    const serialized = JSON.stringify(tasksModel);
    for (let index = 0; index < sourceTasks.length; index += 1) {
      const modelTask = printedTasks[index];
      const sourceTask = sourceTasks[index];
      assert.equal(modelTask.id, sourceTask.id);
      assert.equal(modelTask.number, index + 1);
      assert.equal(modelTask.points, sourceTask.points);
      assert.equal(modelTask.frage, sourceTask.frage);
      assert.equal('loesung' in modelTask, false, 'Aufgabenblatt hat kein Lösungsfeld');
      assert.equal('antwort' in modelTask, false, 'Aufgabenblatt hat keine Musterantwort');
      assert.equal('erklaerung' in modelTask, false, 'Aufgabenblatt hat keine Erklärung');
      assert.equal('richtig' in modelTask, false, 'Aufgabenblatt verrät die richtige Option nicht');
      assert.equal('akzeptiert' in modelTask, false);
      assert.deepEqual(
        Object.keys(modelTask).sort(),
        ['antworten', 'frage', 'id', 'material', 'materialTitle', 'number', 'points', 'type'],
        `${sourceTask.id}: Aufgabenblatt enthält nur Aufgabenfelder`,
      );
      if (sourceTask.type === 'mc') {
        assert.deepEqual(modelTask.antworten, sourceTask.antworten);
      } else {
        assert.deepEqual(modelTask.antworten, [], `${sourceTask.id}: keine Antwortfelder bei Kurzantwort`);
      }
      const modelTaskJson = JSON.stringify(modelTask);
      assert.ok(!modelTaskJson.includes(sourceTask.erklaerung), `${sourceTask.id}: Erklärung fehlt im Aufgabenblatt`);
    }

    assert.equal(solutionModel.mode, 'solutions');
    assert.equal(solutionModel.gradeRows.length, 6);
    const solutionTasks = solutionModel.sections.flatMap((section) => section.tasks);
    for (let index = 0; index < sourceTasks.length; index += 1) {
      const solution = solutionTasks[index].loesung;
      const sourceTask = sourceTasks[index];
      assert.ok(solution);
      assert.equal(solution.erklaerung, sourceTask.erklaerung);
      assert.equal(
        solution.antwort,
        sourceTask.type === 'mc' ? sourceTask.antworten[sourceTask.richtig] : sourceTask.antwort,
      );
    }
  }
  const sheet = read('app/src/ProbelaufPrintSheet.jsx');
  for (const marker of [
    'data-probelauf-print-sheet',
    'data-probelauf-print-fach',
    'data-probelauf-print-klasse',
    'data-probelauf-print-zeit',
    'data-probelauf-print-punkte',
    'Richtige Antwort:',
    'Erklärung:',
    'Aufgabenblatt ohne Lösungen',
  ]) {
    assert.ok(sheet.includes(marker), `Druckblatt enthält ${marker}`);
  }
  assert.ok(sheet.includes("buildProbelaufPrintModel(exam, mode)"));
  assert.ok(!sheet.includes('style={{'));
});

test('R40: Oberfläche, Datenattribute und Einbindung sind vorhanden', () => {
  const publicView = read('app/src/PublicProbelauf.jsx');
  const runner = read('app/src/ProbelaufRunner.jsx');
  const result = read('app/src/ProbelaufResult.jsx');
  const mistakes = read('app/src/MistakeBookView.jsx');
  const patchFile = read('app/publicViewPatch.js');
  const app = read('app/src/App.jsx');
  assert.ok(app.split(/\r?\n/).length <= 1200, 'App.jsx bleibt unter 1200 Zeilen');

  for (const marker of [
    'data-probelauf',
    'data-probelauf-card={entry.id}',
    'data-probelauf-start={entry.id}',
    'data-probelauf-print-tasks={entry.id}',
    'data-probelauf-print-solutions={entry.id}',
    'data-probelauf-details={entry.id}',
    'data-probelauf-resume',
    'Probelauf starten',
    'Notenschlüssel',
    'PROBELAUF_SOURCE_NOTE',
    'recordProbelaufInStorage',
    'window.print()',
  ]) {
    assert.ok(publicView.includes(marker), `PublicProbelauf enthält ${marker}`);
  }
  for (const marker of [
    'data-probelauf-run',
    'data-probelauf-timer',
    'data-probelauf-pause',
    'data-probelauf-submit',
    'data-probelauf-short',
    'data-probelauf-paused',
    'data-probelauf-resume',
    'data-probelauf-confirm-submit',
    'data-probelauf-confirm-abort',
    'Lösungen und Erklärungen siehst du erst',
  ]) {
    assert.ok(runner.includes(marker), `Runner enthält ${marker}`);
  }
  assert.ok(!/erklaerung|correctAnswer|akzeptiert|\.antwort\b/.test(runner), 'Im Prüfungsmodus keine Lösungshinweise');
  for (const marker of [
    'data-probelauf-result',
    'data-probelauf-points',
    'data-probelauf-time',
    'data-probelauf-grade',
    'data-probelauf-topic-strong',
    'data-probelauf-topic-weak',
    'data-probelauf-review-sentence',
    'data-probelauf-grade-table',
    'data-probelauf-review-topic',
    'data-probelauf-review-task',
    'data-probelauf-to-mistakes',
    'Richtige Antwort:',
    'Erklärung:',
  ]) {
    assert.ok(result.includes(marker), `Ergebnis enthält ${marker}`);
  }
  for (const marker of [
    'normalizeProbelaufAnswer',
    'removeOnCorrect',
    'data-mistake-klasse',
    'Probelauf',
    'data-mistake-probelauf-round',
    'data-mistake-probelauf-start',
    'Nur Probelauf-Fehler üben',
    'buildProbelaufRound',
    'Gelöste Probelauf-Aufgaben wurden aus dem Heft entfernt',
  ]) {
    assert.ok(mistakes.includes(marker), `Fehlerheft enthält ${marker}`);
  }
  const data = read('app/src/probelaufData.js');
  assert.ok(
    data.includes('automatisch auswertbare Aufgaben (Multiple Choice und Kurzantwort)') &&
      data.includes('längere Aufsätze oder Textproduktion werden nicht bewertet'),
    'Ehrlichkeit: Aufgabentypen begrenzt',
  );
  assert.ok(publicView.includes("root.setAttribute('inert', '')"), 'Hintergrund während des Prüfungsmodus gesperrt');
  assert.ok(publicView.includes('createPortal('), 'Prüfungsmodus liegt als Portal außerhalb von #root');
  assert.ok(runner.includes('event.key === \'Tab\''), 'Fokusfalle für Tab im Prüfungsmodus');
  assert.ok(runner.includes('ref={overlayRef}'), 'Overlay-Referenz für die Fokusfalle');
  assert.ok(runner.includes("event.key === 'Escape' && confirm"), 'Escape schließt Bestätigungen');
  assert.ok(!read('app/src/probelauf.js').includes('findProbelaufExam'), 'toter Wrapper entfernt');
  const occurrences = (patchFile.match(/PublicProbelauf/g) || []).length;
  assert.ok(occurrences >= 4, 'PublicProbelauf wird importiert und in beiden Zweigen eingebunden');
  assert.ok(patchFile.includes("import PublicProbelauf from '../../../app/src/PublicProbelauf.jsx';"));
  assert.ok(patchFile.includes("has('PublicProbelauf')(code)"));
  for (const file of ['PublicProbelauf.jsx', 'ProbelaufRunner.jsx', 'ProbelaufResult.jsx', 'ProbelaufPrintSheet.jsx']) {
    assert.ok(!read(`app/src/${file}`).includes('style={{'), `${file}: keine Inline-Styles`);
  }
});

test('R40: bestehende Übungen, Prüfungstrainer und Klasse-10-Pools bleiben unverändert', () => {
  const files = ['mathematik', 'deutsch', 'englisch', 'physik', 'biologie', 'geschichte'];
  const rawByFile = Object.fromEntries(files.map((file) => [file, readJson(`src/data/uebungen/${file}.json`)]));
  const rawBank = files.flatMap((file) => rawByFile[file]);
  const bank = buildExerciseBank(rawBank);
  assert.equal(rawBank.length, 704);
  assert.deepEqual(files.map((file) => rawByFile[file].length), [176, 158, 154, 72, 72, 72]);
  assert.equal(validateExerciseBank(rawBank).ok, true);
  assert.deepEqual(BANK_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);
  const class10 = filterExercises(bank, { klasse: 10 });
  assert.equal(class10.length, 156);
  const poolCounts = { Mathematik: 36, Deutsch: 34, Englisch: 38, Physik: 16, Biologie: 16, Geschichte: 16 };
  for (const [fach, count] of Object.entries(poolCounts)) {
    assert.equal(filterExercises(bank, { fach, klasse: 10 }).length, count, `${fach}: Pool Klasse 10`);
  }
  const bankIds = new Set(bank.map((item) => item.id));
  const examIds = PROBELAUF_EXAMS.flatMap((exam) => probelaufTasks(exam).map((task) => task.id));
  assert.equal(examIds.length, 102);
  assert.ok(examIds.every((id) => !bankIds.has(id)), 'Probelauf-Aufgaben sind getrennt vom 704er-Bestand');
  assert.ok(examIds.every((id) => id.startsWith('pr-')));
  assert.ok(bank.every((item) => !item.id.startsWith('pr-')));
});

test('R40: alle Themen der Klasse 10 werden in den Probeläufen abgedeckt', () => {
  const files = { Mathematik: 'mathematik', Deutsch: 'deutsch', Englisch: 'englisch', Physik: 'physik', Biologie: 'biologie', Geschichte: 'geschichte' };
  for (const [fach, file] of Object.entries(files)) {
    const bankTopics = new Set(
      readJson(`src/data/uebungen/${file}.json`)
        .filter((item) => item.klasse === 10)
        .map((item) => item.thema),
    );
    const exam = PROBELAUF_EXAMS.find((entry) => entry.fach === fach);
    const examTopics = new Set(probelaufTasks(exam).map((task) => task.topic));
    for (const topic of bankTopics) {
      assert.ok(examTopics.has(topic), `${fach}: Thema „${topic}“ kommt im Probelauf vor`);
    }
    assert.ok(probelaufStructure(exam).topics.every((topic) => topic.points > 0));
  }
});
