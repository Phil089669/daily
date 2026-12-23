import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const examDay = await import(url('app/src/examDay.js'));
const readiness = await import(url('app/src/readiness.js'));
const learningLib = await import(url('src/lib/learning.js'));
const gradesLib = await import(url('src/lib/grades.js'));
const dates = await import(url('src/lib/dates.js'));
const examHistoryPatch = await import(url('app/examHistoryPatch.js'));
const sharedGradesSource = source('src/lib/grades.js');
const patchedGradesSource = examHistoryPatch.patchPublicGrades(sharedGradesSource);
const publicGrades = await import(
  `data:text/javascript;base64,${Buffer.from(patchedGradesSource, 'utf8').toString('base64')}`
);

const TODAY = '2026-12-23';
const TOMORROW = '2026-12-24';
const DAY_AFTER = '2026-12-25';
const MATH = { id: 's-math', name: 'Mathematik' };
const GERMAN = { id: 's-de', name: 'Deutsch' };
const BIOLOGY = { id: 's-bio', name: 'Biologie' };

function isoDaysAgo(daysAgo, today = TODAY) {
  const key = dates.addDays(today, -daysAgo);
  return new Date(`${key}T12:00:00`).toISOString();
}

function task(id, earnedPoints, totalPoints = 10, topic = 'Algebra') {
  return {
    id,
    topic,
    prompt: `${topic} Aufgabe ${id}`,
    totalPoints,
    maxPoints: totalPoints,
    earnedPoints,
    empty: false,
  };
}

function historyEntry({ attemptId = 'mock-1', subjectId = 's-math', tasks, daysAgo = 2 }) {
  return {
    id: `mock:${attemptId}`,
    attemptId,
    kind: 'mock',
    title: 'Probeklausur',
    subjectId,
    examId: null,
    totalPoints: tasks.reduce((sum, item) => sum + item.totalPoints, 0),
    earnedPoints: tasks.reduce((sum, item) => sum + item.earnedPoints, 0),
    completedAt: isoDaysAgo(daysAgo),
    tasks,
  };
}

function makeExam({ id = 'exam-math', subjectId = 's-math', date = TODAY, title = 'Abschlussprüfung' } = {}) {
  return { id, subjectId, date, title, type: 'abschlusspruefung' };
}

function makePlan({ id = 'plan-math', subjectId = 's-math', examDate = TODAY } = {}) {
  return {
    id,
    subjectId,
    examDate,
    topics: ['Algebra', 'Geometrie'],
    entries: [{ id: 'entry-learn', date: TODAY, kind: 'learn', topic: 'Algebra', minutes: 20, step: 0 }],
    skipDates: [],
    pauseDates: [],
  };
}

function makeState({
  subjects = [MATH, GERMAN],
  exams = [],
  plans = [],
  gradeHistory = [],
  tasks = [],
  mockAttempts = [],
  quizzes = [],
  trainerAttempts = [],
} = {}) {
  const learning = learningLib.normalizeLearning({
    subjects,
    exams,
    plans,
    gradeHistory,
    mockAttempts,
    quizzes,
    trainerAttempts,
  });
  return { learning, tasks };
}

function makeStorage() {
  const data = new Map();
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Countdown: heute, morgen, vergangen, mehrere Fächer
// ---------------------------------------------------------------------------

test('Prüfungstag: Countdown zeigt heute, morgen und mehrere Tage ruhig an', () => {
  const todayState = makeState({ exams: [makeExam({ date: TODAY })] });
  const today = examDay.examCountdownInfo(todayState, TODAY);
  assert.equal(today.status, 'today');
  assert.equal(today.days, 0);
  assert.equal(today.text, 'Heute Prüfung: Mathematik');
  assert.equal(today.subjectName, 'Mathematik');

  const tomorrowState = makeState({ exams: [makeExam({ date: TOMORROW })] });
  const tomorrow = examDay.examCountdownInfo(tomorrowState, TODAY);
  assert.equal(tomorrow.status, 'upcoming');
  assert.equal(tomorrow.days, 1);
  assert.equal(tomorrow.text, 'Noch 1 Tag bis Mathematik');

  const inFourDays = makeState({
    exams: [makeExam({ id: 'exam-math', date: '2026-12-27' })],
  });
  const four = examDay.examCountdownInfo(inFourDays, TODAY);
  assert.equal(four.status, 'upcoming');
  assert.equal(four.days, 4);
  assert.equal(four.text, 'Noch 4 Tage bis Mathematik');
});

test('Prüfungstag: vergangene Prüfungen zählen nicht, nächste Prüfung gewinnt bei mehreren Fächern', () => {
  const pastOnly = makeState({ exams: [makeExam({ date: '2026-12-22' })] });
  const past = examDay.examCountdownInfo(pastOnly, TODAY);
  assert.equal(past.status, 'none');
  assert.equal(past.exam, null);
  assert.equal(past.text, '');

  const multiple = makeState({
    exams: [
      makeExam({ id: 'exam-math', subjectId: 's-math', date: '2026-12-27', title: 'Mathematik' }),
      makeExam({ id: 'exam-de', subjectId: 's-de', date: TOMORROW, title: 'Deutsch' }),
      makeExam({ id: 'exam-bio', subjectId: 's-bio', date: '2026-12-25', title: 'Biologie' }),
      makeExam({ id: 'exam-past', subjectId: 's-bio', date: '2026-12-21', title: 'Biologie' }),
    ],
    subjects: [MATH, GERMAN, BIOLOGY],
  });
  const next = examDay.examCountdownInfo(multiple, TODAY);
  assert.equal(next.exam.subjectName, 'Deutsch');
  assert.equal(next.days, 1);
  assert.equal(next.text, 'Noch 1 Tag bis Deutsch');

  // Without the nearer subject the next subject moves up, not the farthest one.
  const closer = makeState({
    exams: [
      makeExam({ id: 'exam-math', subjectId: 's-math', date: '2026-12-27', title: 'Mathematik' }),
      makeExam({ id: 'exam-bio', subjectId: 's-bio', date: '2026-12-25', title: 'Biologie' }),
    ],
    subjects: [MATH, BIOLOGY],
  });
  assert.equal(examDay.examCountdownInfo(closer, TODAY).text, 'Noch 2 Tage bis Biologie');

  // A study plan without a separate exam entry also counts.
  const planOnly = makeState({
    subjects: [MATH],
    plans: [makePlan({ examDate: '2026-12-27' })],
  });
  assert.equal(examDay.examCountdownInfo(planOnly, TODAY).text, 'Noch 4 Tage bis Mathematik');
});

// ---------------------------------------------------------------------------
// 2. Sichtbarkeit nur am Prüfungstag
// ---------------------------------------------------------------------------

test('Prüfungstag: Ansicht ist nur am Prüfungstag sichtbar, nicht davor oder danach', () => {
  const state = makeState({ exams: [makeExam({ date: TODAY })] });
  assert.equal(examDay.isExamDay(state, TODAY), true);
  assert.equal(examDay.isExamDay(state, '2026-12-22'), false);
  assert.equal(examDay.isExamDay(state, TOMORROW), false);

  const info = examDay.examDayInfo(state, TODAY);
  assert.equal(info.subjectName, 'Mathematik');
  assert.equal(info.text, 'Heute Prüfung: Mathematik');
  assert.equal(info.examsToday.length, 1);
  assert.equal(examDay.examDayInfo(state, TOMORROW), null);

  const tomorrowState = makeState({ exams: [makeExam({ date: TOMORROW })] });
  assert.equal(examDay.examDayInfo(tomorrowState, TODAY), null);
  assert.equal(examDay.examDayInfo(tomorrowState, TOMORROW).subjectName, 'Mathematik');

  // The start page only renders the block in today's view and gates the
  // exam-day panel on examDayInfo.
  const appSource = source('app/src/App.jsx');
  assert.match(appSource, /view === 'today'[\s\S]*<ExamDay/);
  assert.equal((appSource.match(/<ExamDay\b/g) || []).length, 1);
  const component = source('app/src/ExamDay.jsx');
  assert.match(component, /examDay \? \(/);
  assert.match(component, /data-exam-day/);
  assert.match(component, /data-exam-day-subject/);
});

test('Prüfungstag: vier Schritte, je ein Satz, Haken werden gespeichert', () => {
  assert.equal(examDay.EXAM_DAY_STEPS.length, 4);
  assert.deepEqual(
    examDay.EXAM_DAY_STEPS.map((step) => step.title),
    ['Was noch einmal ansehen', 'Was mitnehmen', 'Wann los', 'Wie ruhig bleiben'],
  );
  for (const step of examDay.EXAM_DAY_STEPS) {
    assert.match(step.sentence, /^[^.]+\.$/, `${step.id}: genau ein Satz erwartet`);
  }

  const storage = makeStorage();
  const key = 'exam-math';
  assert.deepEqual(examDay.loadExamChecklist(storage, TODAY, key), []);
  assert.deepEqual(examDay.toggleExamChecklistStep(storage, TODAY, key, 'review'), ['review']);
  assert.deepEqual(examDay.toggleExamChecklistStep(storage, TODAY, key, 'calm'), ['review', 'calm']);
  assert.deepEqual(examDay.loadExamChecklist(storage, TODAY, key), ['review', 'calm']);
  assert.deepEqual(examDay.toggleExamChecklistStep(storage, TODAY, key, 'review'), ['calm']);
  assert.deepEqual(examDay.examChecklistProgress(['calm']), { done: 1, total: 4, complete: false });
  assert.equal(examDay.examChecklistProgress(['review', 'bring', 'leave', 'calm']).complete, true);

  // Other day/exam does not share the checks; blocked storage stays harmless.
  assert.deepEqual(examDay.loadExamChecklist(storage, TOMORROW, key), []);
  assert.deepEqual(examDay.toggleExamChecklistStep(null, TODAY, key, 'bring'), ['bring']);
  assert.equal(examDay.checklistStorageKey(TODAY, key).includes(TODAY), true);
});

// ---------------------------------------------------------------------------
// 3. Ergebnis eintragen: Notenverlauf, kein Doppeltzählen, ohne KI
// ---------------------------------------------------------------------------

test('Prüfungstag: Ergebnis landet im Notenverlauf mit Note, Datum, Fach und Gefühl', () => {
  const tasks = [task('T1', 5), task('T2', 6), task('T3', 5), task('T4', 4)];
  const state = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-base', tasks })],
  });

  const saved = examDay.saveExamResult(
    state,
    { grade: 2, date: TODAY, subject: 'Mathematik', feeling: 'gut' },
    { today: TODAY },
  );
  assert.equal(saved.ok, true);
  assert.equal(saved.replaced, false);
  assert.deepEqual(
    {
      grade: saved.result.grade,
      date: saved.result.date,
      subjectId: saved.result.subjectId,
      subjectName: saved.result.subjectName,
      feeling: saved.result.feeling,
    },
    { grade: 2, date: TODAY, subjectId: 's-math', subjectName: 'Mathematik', feeling: 'gut' },
  );

  const entries = saved.learning.gradeHistory.filter(examDay.isExamHistoryEntry);
  assert.equal(entries.length, 1);
  const entry = entries[0];
  assert.equal(entry.grade, 2);
  assert.equal(entry.title, 'Prüfung Mathematik');
  assert.equal(entry.subjectId, 's-math');
  assert.equal(entry.libraryId, 'exam-result|gut');
  assert.equal(entry.tasks.length, 0);
  assert.equal(entry.empty, false);
  assert.equal(examDay.examEntryDateKey(entry), TODAY);
  assert.equal(examDay.examEntryFeeling(entry), 'gut');
  assert.equal(examDay.examGradeLabel(2), '2 – gut');

  // Visible in Notenverlauf (summary/list), but not as a fake chart percent.
  const summary = gradesLib.gradeHistorySummary(saved.learning.gradeHistory);
  assert.equal(summary.count, 2);
  const listed = summary.entries.find((item) => examDay.isExamHistoryEntry(item));
  assert.ok(listed);
  assert.equal(listed.grade, 2);
  assert.equal(gradesLib.gradeHistorySeries(saved.learning.gradeHistory, 8).length, 1);

  // Reload/normalization keeps marker, grade, date, subject and feeling.
  const reloaded = learningLib.normalizeLearning(saved.learning);
  const reloadedEntry = reloaded.gradeHistory.find(examDay.isExamHistoryEntry);
  assert.ok(reloadedEntry);
  assert.equal(reloadedEntry.grade, 2);
  assert.equal(reloadedEntry.title, 'Prüfung Mathematik');
  assert.equal(reloadedEntry.subjectId, 's-math');
  assert.equal(reloadedEntry.libraryId, 'exam-result|gut');
  assert.equal(examDay.examEntryDateKey(reloadedEntry), TODAY);
  assert.equal(reloadedEntry.tasks.length, 0);
});

test('Prüfungstag: zweimal speichern zählt nicht doppelt, optionales Fach und Gefühl gehen', () => {
  const tasks = [task('T1', 5), task('T2', 6), task('T3', 5), task('T4', 4)];
  const state = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-base', tasks })],
  });

  const first = examDay.saveExamResult(
    state,
    { grade: 2, date: TODAY, subject: 'Mathematik', feeling: 'gut' },
    { today: TODAY },
  );
  const second = examDay.saveExamResult(
    first.state,
    { grade: 3, date: TODAY, subject: 'Mathematik', feeling: 'mittel' },
    { today: TODAY },
  );
  assert.equal(second.ok, true);
  assert.equal(second.replaced, true);
  assert.equal(second.learning.gradeHistory.filter(examDay.isExamHistoryEntry).length, 1);
  assert.equal(second.learning.gradeHistory.find(examDay.isExamHistoryEntry).grade, 3);
  assert.equal(examDay.examEntryFeeling(second.learning.gradeHistory.find(examDay.isExamHistoryEntry)), 'mittel');

  // Same date, different subject is a separate result; blank subject is allowed.
  const otherSubject = examDay.saveExamResult(
    second.state,
    { grade: 1, date: TODAY, subject: 'Deutsch' },
    { today: TODAY },
  );
  assert.equal(otherSubject.learning.gradeHistory.filter(examDay.isExamHistoryEntry).length, 2);
  const german = otherSubject.learning.gradeHistory.find(
    (entry) => examDay.isExamHistoryEntry(entry) && entry.subjectId === 's-de',
  );
  assert.ok(german);
  assert.equal(german.libraryId, 'exam-result');
  assert.equal(german.title, 'Prüfung Deutsch');

  const noSubject = examDay.saveExamResult(
    otherSubject.state,
    { grade: 4, date: TODAY, feeling: 'Gut' },
    { today: TODAY },
  );
  assert.equal(noSubject.ok, true);
  assert.equal(noSubject.result.subjectName, '');
  assert.equal(noSubject.result.feeling, 'gut');
  const noSubjectEntry = noSubject.learning.gradeHistory.find(
    (entry) => examDay.isExamHistoryEntry(entry) && entry.title === 'Prüfung',
  );
  assert.ok(noSubjectEntry);
  assert.equal(noSubjectEntry.libraryId, 'exam-result|gut');

  // Invalid inputs are rejected without touching the history.
  assert.equal(examDay.saveExamResult(state, { grade: 0, date: TODAY }).ok, false);
  assert.equal(examDay.saveExamResult(state, { grade: 7, date: TODAY }).ok, false);
  assert.equal(examDay.saveExamResult(state, { grade: 'abc', date: TODAY }).ok, false);
  assert.equal(examDay.saveExamResult(state, { grade: 2, date: '2026-02-30' }).ok, false);
  const future = examDay.saveExamResult(
    state,
    { grade: 2, date: TOMORROW, subject: 'Mathematik' },
    { today: TODAY },
  );
  assert.equal(future.ok, false);
  assert.match(future.error, /Zukunft/);
});

test('Prüfungstag: Ergebnis wird nicht als vorheriger Übungsversuch gewertet', () => {
  const tasks = [task('T1', 5), task('T2', 6), task('T3', 5), task('T4', 4)];
  const state = makeState({
    subjects: [MATH],
    gradeHistory: [historyEntry({ attemptId: 'mock-base', tasks, daysAgo: 2 })],
  });
  const saved = examDay.saveExamResult(
    state,
    { grade: 2, date: TODAY, subject: 'Mathematik', feeling: 'gut' },
    { today: TODAY },
  );

  // Public build guard: the real exam is never the "previous attempt" for a
  // new mock exam, trainer round or quiz comparison.
  const previous = publicGrades.findPreviousAttemptResult(saved.learning.gradeHistory, {
    excludeAttemptId: 'new-mock',
    kind: 'mock',
    subjectId: 's-math',
  });
  assert.ok(previous);
  assert.equal(previous.attemptId, 'mock-base');
  assert.equal(previous.title, 'Probeklausur');

  const fresh = makeState({ subjects: [MATH] });
  const onlyExam = examDay.saveExamResult(
    fresh,
    { grade: 2, date: TODAY, subject: 'Mathematik' },
    { today: TODAY },
  );
  assert.equal(
    publicGrades.findPreviousAttemptResult(onlyExam.learning.gradeHistory, {
      excludeAttemptId: 'new-mock',
      kind: 'mock',
    }),
    null,
  );
  // Without the public-only transform the shared helper would return the exam.
  assert.notEqual(patchedGradesSource, sharedGradesSource);
  assert.ok(
    gradesLib.findPreviousAttemptResult(onlyExam.learning.gradeHistory, {
      excludeAttemptId: 'new-mock',
      kind: 'mock',
    }),
  );
});

test('Prüfungstag: Ergebnis zählt nicht als geübte Aufgabe', () => {
  const tasks = [task('T1', 5), task('T2', 6), task('T3', 5), task('T4', 4)];
  const baseHistory = [historyEntry({ attemptId: 'mock-base', tasks })];
  const state = makeState({
    gradeHistory: baseHistory,
    mockAttempts: [{ id: 'old-mock', subjectId: 's-math', tasks }],
    quizzes: [{ id: 'quiz-1', subjectId: 's-math', questions: [] }],
    trainerAttempts: [{ id: 'trainer-1', subjectId: 's-math', topic: 'Algebra', earnedPoints: 5, points: 10 }],
  });
  const before = readiness.collectReadinessEvidence(state, TODAY);
  const saved = examDay.saveExamResult(
    state,
    { grade: 1, date: TODAY, subject: 'Mathematik', feeling: 'gut' },
    { today: TODAY },
  );
  const after = readiness.collectReadinessEvidence(saved.state, TODAY);

  // Practiced task evidence and raw attempts are unchanged.
  assert.equal(after.tasks.length, before.tasks.length);
  assert.equal(after.tasks.some((item) => item.kind === 'exam'), false);
  assert.equal(after.examResults.length, 1);
  assert.equal(after.examResults[0].kind, 'exam');
  assert.equal(after.examResults[0].percent, 96);
  assert.equal(after.history.find(examDay.isExamHistoryEntry).tasks.length, 0);
  assert.equal(after.learning.mockAttempts.length, state.learning.mockAttempts.length);
  assert.equal(after.learning.quizzes.length, state.learning.quizzes.length);
  assert.equal(after.learning.trainerAttempts.length, state.learning.trainerAttempts.length);

  // Existing task results and weaknesses are not rewritten by the exam result.
  const weaknessBefore = readiness.collectReadinessEvidence(state, TODAY).tasks.map((item) => item.topic);
  const weaknessAfter = readiness.collectReadinessEvidence(saved.state, TODAY).tasks.map((item) => item.topic);
  assert.deepEqual(weaknessAfter, weaknessBefore);

  // The result entry is purely local: no AI or network module is imported.
  const logicSource = source('app/src/examDay.js');
  assert.doesNotMatch(logicSource, /aiApi|learnApi|fetch\(/);
});

// ---------------------------------------------------------------------------
// 4. Neuberechnung der Prüfungsreife
// ---------------------------------------------------------------------------

test('Prüfungstag: Prüfungsreife wird nach dem Ergebnis neu berechnet', () => {
  const fourTasks = [task('T1', 5), task('T2', 6), task('T3', 5), task('T4', 4)];
  const state = makeState({
    subjects: [MATH],
    gradeHistory: [historyEntry({ attemptId: 'mock-four', tasks: fourTasks, daysAgo: 1 })],
  });

  const beforeReport = readiness.buildReadinessReport(state, TODAY);
  const before = readiness.readinessForSubject(beforeReport, 's-math');
  assert.equal(before.status, 'insufficient');
  assert.equal(before.ratedCount, 4);
  assert.equal(before.taskCount, 4);
  assert.equal(before.examCount, 0);
  assert.equal(before.score, null);

  const saved = examDay.saveExamResult(
    state,
    { grade: 1, date: TODAY, subject: 'Mathematik', feeling: 'gut' },
    { today: TODAY },
  );
  const afterReport = readiness.buildReadinessReport(saved.state, TODAY);
  const after = readiness.readinessForSubject(afterReport, 's-math');
  assert.equal(after.status, 'ready');
  assert.equal(after.ratedCount, 5);
  assert.equal(after.taskCount, 4);
  assert.equal(after.examCount, 1);
  assert.equal(after.score, 59);
  assert.equal(after.sentence, '59 % aus 4 bewerteten Aufgaben und 1 Prüfung, letzte heute.');
  assert.equal(afterReport.overall.status, 'ready');
  assert.equal(afterReport.overall.score, 59);
  assert.match(
    afterReport.overall.sentence,
    /^59 % aus 4 bewerteten Aufgaben und 1 Prüfung in 1 Fach, letzte heute\.$/,
  );

  // A replacement result is recalculated, not added twice.
  const replaced = examDay.saveExamResult(
    saved.state,
    { grade: 5, date: TODAY, subject: 'Mathematik', feeling: 'schlecht' },
    { today: TODAY },
  );
  const replacedRow = readiness.readinessForSubject(
    readiness.buildReadinessReport(replaced.state, TODAY),
    's-math',
  );
  assert.equal(replacedRow.ratedCount, 5);
  assert.equal(replacedRow.examCount, 1);
  assert.equal(replacedRow.taskCount, 4);
  assert.equal(replacedRow.score, 48);
  assert.equal(replacedRow.sentence, '48 % aus 4 bewerteten Aufgaben und 1 Prüfung, letzte heute.');
});

test('Prüfungstag: bessere Note hebt die Reife, ältere Ergebnisse über 60 Tage zählen nicht', () => {
  const fiveTasks = [task('T1', 8), task('T2', 8), task('T3', 8), task('T4', 8), task('T5', 8)];
  const state = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-five', tasks: fiveTasks, daysAgo: 2 })],
  });
  const before = readiness.readinessForSubject(
    readiness.buildReadinessReport(state, TODAY),
    's-math',
  );
  assert.equal(before.status, 'ready');
  assert.equal(before.score, 80);
  assert.equal(before.taskCount, 5);

  const good = examDay.saveExamResult(
    state,
    { grade: 1, date: TODAY, subject: 'Mathematik' },
    { today: TODAY },
  );
  const goodRow = readiness.readinessForSubject(
    readiness.buildReadinessReport(good.state, TODAY),
    's-math',
  );
  assert.equal(goodRow.taskCount, 5);
  assert.equal(goodRow.examCount, 1);
  assert.equal(goodRow.ratedCount, 6);
  assert.equal(goodRow.score, 83);
  assert.ok(goodRow.score > before.score);
  assert.equal(goodRow.sentence, '83 % aus 5 bewerteten Aufgaben und 1 Prüfung, letzte heute.');

  // Same exam date saved again with a worse grade replaces the first result.
  const worse = examDay.saveExamResult(
    good.state,
    { grade: 5, date: TODAY, subject: 'Mathematik' },
    { today: TODAY },
  );
  const worseRow = readiness.readinessForSubject(
    readiness.buildReadinessReport(worse.state, TODAY),
    's-math',
  );
  assert.equal(worseRow.examCount, 1);
  assert.equal(worseRow.ratedCount, 6);
  assert.equal(worseRow.score, 73);

  // An old real exam result (older than 60 days) falls out of readiness.
  const oldDate = dates.addDays(TODAY, -80);
  const old = examDay.saveExamResult(
    state,
    { grade: 1, date: oldDate, subject: 'Mathematik' },
    { today: TODAY },
  );
  const oldRow = readiness.readinessForSubject(
    readiness.buildReadinessReport(old.state, TODAY),
    's-math',
  );
  assert.equal(oldRow.examCount, 0);
  assert.equal(oldRow.ratedCount, 5);
  assert.equal(oldRow.score, before.score);
  assert.ok(old.learning.gradeHistory.some(examDay.isExamHistoryEntry));
});

test('Prüfungstag: Prüfungsreife eines anderen Fachs bleibt unverändert', () => {
  const mathTasks = [task('T1', 8), task('T2', 8), task('T3', 8), task('T4', 8), task('T5', 8)];
  const germanTasks = [task('D1', 6), task('D2', 6), task('D3', 6), task('D4', 6), task('D5', 6)];
  const state = makeState({
    gradeHistory: [
      historyEntry({ attemptId: 'mock-math', subjectId: 's-math', tasks: mathTasks, daysAgo: 2 }),
      historyEntry({ attemptId: 'mock-de', subjectId: 's-de', tasks: germanTasks, daysAgo: 3 }),
    ],
  });
  const beforeGerman = readiness.readinessForSubject(
    readiness.buildReadinessReport(state, TODAY),
    's-de',
  );
  const saved = examDay.saveExamResult(
    state,
    { grade: 1, date: TODAY, subject: 'Mathematik' },
    { today: TODAY },
  );
  const report = readiness.buildReadinessReport(saved.state, TODAY);
  const math = readiness.readinessForSubject(report, 's-math');
  const german = readiness.readinessForSubject(report, 's-de');
  assert.equal(math.examCount, 1);
  assert.equal(german.examCount, 0);
  assert.equal(german.score, beforeGerman.score);
  assert.equal(german.sentence, beforeGerman.sentence);
});

// ---------------------------------------------------------------------------
// 5. Ruhiger Abschluss am nächsten Tag
// ---------------------------------------------------------------------------

test('Prüfungstag: nächster Tag zeigt den ruhigen Abschluss ohne Jubel und Statistiken', () => {
  const state = makeState({ exams: [makeExam({ date: TODAY })] });
  const saved = examDay.saveExamResult(
    state,
    { grade: 2, date: TODAY, subject: 'Mathematik', feeling: 'mittel' },
    { today: TODAY },
  );

  const nextDay = examDay.nextDayClosure(saved.state, TOMORROW);
  assert.ok(nextDay);
  assert.equal(nextDay.text, 'Erledigt. Nächstes Fach oder erstmal Pause?');
  assert.equal(nextDay.hasResult, true);
  assert.equal(nextDay.subjectName, 'Mathematik');
  assert.equal(nextDay.grade, 2);
  assert.equal(nextDay.feeling, 'mittel');
  assert.doesNotMatch(nextDay.text, /[!%]/);
  assert.doesNotMatch(nextDay.text, /Punkte|Schnitt|Serie/);

  assert.equal(examDay.nextDayClosure(saved.state, TODAY), null);
  assert.equal(examDay.nextDayClosure(saved.state, DAY_AFTER), null);

  // An exam yesterday also closes calmly when no result was entered yet.
  const withoutResult = makeState({ exams: [makeExam({ date: '2026-12-22' })] });
  const scheduledClosure = examDay.nextDayClosure(withoutResult, TODAY);
  assert.ok(scheduledClosure);
  assert.equal(scheduledClosure.hasResult, false);
  assert.equal(scheduledClosure.subjectName, 'Mathematik');
  assert.equal(scheduledClosure.text, 'Erledigt. Nächstes Fach oder erstmal Pause?');

  // Pause hides the closure for that day locally.
  const storage = makeStorage();
  const keyDate = nextDay.date;
  assert.equal(examDay.isExamClosureDismissed(storage, keyDate), false);
  examDay.dismissExamClosure(storage, keyDate);
  assert.equal(examDay.isExamClosureDismissed(storage, keyDate), true);
  assert.equal(examDay.isExamClosureDismissed(null, keyDate), false);

  const component = source('app/src/ExamDay.jsx');
  assert.match(component, /data-exam-closure/);
  assert.match(component, /data-exam-closure-title/);
  assert.match(component, /Nächstes Fach/);
  assert.match(component, /Erstmal Pause/);
});

// ---------------------------------------------------------------------------
// 6. Öffentliche Beschriftungen und Unverändertheit von Rechtlichem
// ---------------------------------------------------------------------------

test('Prüfungstag: Knöpfe, Formular und Notenverlauf-Beschriftung sind vorhanden', () => {
  const component = source('app/src/ExamDay.jsx');
  for (const label of [
    'Prüfungsmodus starten',
    'Ergebnis eintragen',
    'Ergebnis speichern',
    'Notenverlauf',
    'Fach (optional)',
    'Gefühl (optional)',
  ]) {
    assert.ok(component.includes(label), `Beschriftung fehlt: ${label}`);
  }
  for (const feeling of ['gut', 'mittel', 'schlecht']) {
    assert.ok(component.includes(`label: '${feeling}'`) || examDay.EXAM_FEELINGS.some((entry) => entry.id === feeling));
  }
  assert.match(component, /data-examday-start/);
  assert.match(component, /data-examday-result-open/);
  assert.match(component, /data-exam-result-form/);
  assert.match(component, /data-exam-result-readiness/);
  assert.match(component, /max=\{today\}/);

  // The shared LearnLibrary stays unchanged; the public build transform adds
  // the exam labels only to /daily/app/.
  const library = source('src/components/learn/LearnLibrary.jsx');
  assert.equal(library.includes("startsWith('exam-result')"), false);
  const patched = examHistoryPatch.patchPublicLearnLibrary(library);
  assert.notEqual(patched, library);
  assert.ok(patched.includes("'Prüfung'"));
  assert.ok(patched.includes("startsWith('exam-result')"));
  assert.ok(patched.includes('Gefühl: '));
  assert.ok(patched.includes('Noch keine Übungsbewertung gespeichert'));
  assert.equal(examHistoryPatch.patchPublicLearnLibrary(patched), patched);
  assert.equal(examHistoryPatch.patchPublicGrades(patchedGradesSource), patchedGradesSource);
  assert.equal(sharedGradesSource.includes('exam-result'), false);
});
