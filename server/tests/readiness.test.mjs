import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const readiness = await import(url('app/src/readiness.js'));
const learningLib = await import(url('src/lib/learning.js'));
const dates = await import(url('src/lib/dates.js'));
const planLib = await import(url('app/src/studyPlan.js'));

const TODAY = '2026-12-23';

function isoDaysAgo(daysAgo) {
  const key = dates.addDays(TODAY, -daysAgo);
  return new Date(`${key}T12:00:00`).toISOString();
}

function task(id, topic, earnedPoints, totalPoints = 10) {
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

function historyEntry({ attemptId, kind = 'mock', subjectId = 's-math', tasks, daysAgo = 3 }) {
  return {
    id: `${kind}:${attemptId}`,
    attemptId,
    kind,
    title: kind === 'quiz' ? 'Quiz' : 'Probeklausur',
    subjectId,
    examId: null,
    totalPoints: tasks.reduce((sum, entry) => sum + entry.totalPoints, 0),
    earnedPoints: tasks.reduce((sum, entry) => sum + entry.earnedPoints, 0),
    completedAt: isoDaysAgo(daysAgo),
    tasks,
  };
}

function makeState({
  subjects = [{ id: 's-math', name: 'Mathematik' }],
  gradeHistory = [],
  mockAttempts = [],
  quizzes = [],
  trainerAttempts = [],
  plans = [],
  tasks = [],
  missedQuestions = [],
  cards = [],
} = {}) {
  const learning = learningLib.normalizeLearning({
    subjects,
    gradeHistory,
    mockAttempts,
    quizzes,
    trainerAttempts,
    plans,
    missedQuestions,
    cards,
  });
  return { learning, tasks };
}

function makePlan({
  id = 'plan-math',
  subjectId = 's-math',
  examDate = '2026-12-28',
  topics = ['Algebra', 'Geometrie', 'Statistik'],
  entries = [],
} = {}) {
  return {
    id,
    subjectId,
    examDate,
    topics,
    entries: entries.length
      ? entries
      : [{ id: 'entry-learn', date: TODAY, kind: 'learn', topic: topics[0], minutes: 20, step: 0 }],
    skipDates: [],
    pauseDates: [],
  };
}

function donePlanTask({ planId = 'plan-math', planEntryId, kind = 'review', topic = 'Statistik', daysAgo = 1 }) {
  return {
    id: `task-${planId}-${planEntryId}`,
    planId,
    planEntryId,
    done: true,
    completedAt: isoDaysAgo(daysAgo),
    dueDate: dates.addDays(TODAY, -daysAgo),
    source: 'study-plan',
    subjectId: 's-math',
    topic,
    planKind: kind,
    planTitle: topic,
  };
}

// ---------------------------------------------------------------------------
// 1. Genug Daten, Quellen und sichtbarer Zuschlag
// ---------------------------------------------------------------------------

test('Prüfungsreife: 0 bis 100 aus Prüfungsmodus, Trainer, Quiz und Probeklausur, Satz mit Quelle', () => {
  const mockTasks = [
    task('T1', 'Algebra', 6),
    task('T2', 'Geometrie', 8),
    task('T3', 'Statistik', 4),
  ];
  const quizTasks = [
    task('q1', 'Algebra', 1, 2),
    task('q2', 'Statistik', 2, 2),
  ];
  const trainerTasks = [
    task('tr1', 'Algebra', 5),
    task('tr2', 'Geometrie', 5),
    task('tr3', 'Statistik', 5),
    task('tr4', 'Geometrie', 10),
  ];
  const state = makeState({
    plans: [
      makePlan({
        topics: ['Algebra', 'Geometrie', 'Statistik'],
        entries: [
          { id: 'entry-review', date: TODAY, kind: 'review', topic: 'Statistik', minutes: 15, step: 1 },
        ],
      }),
    ],
    gradeHistory: [
      historyEntry({ attemptId: 'mock-1', kind: 'mock', tasks: mockTasks, daysAgo: 4 }),
      historyEntry({ attemptId: 'quiz-1', kind: 'quiz', tasks: quizTasks, daysAgo: 2 }),
      historyEntry({ attemptId: 'trainer-1', kind: 'trainer', tasks: trainerTasks, daysAgo: 7 }),
    ],
  });
  let report = readiness.buildReadinessReport(state, TODAY);
  let math = readiness.readinessForSubject(report, 's-math');
  // Weighted base: mock 180/3, quiz 105/1.4, trainer 200/3.2 = 485/7.6 = 63.8 -> 64.
  assert.equal(math.status, 'ready');
  assert.equal(math.ratedCount, 9);
  assert.equal(math.score, 64);
  assert.match(math.sentence, /^64 % aus 9 bewerteten Aufgaben, letzte vor 2 Tagen\.$/);
  assert.equal(report.overall.status, 'ready');
  assert.equal(report.overall.score, 64);
  assert.match(report.overall.sentence, /64 % aus 9 bewerteten Aufgaben in 1 Fach, letzte vor 2 Tagen\./);

  // One completed review in the active plan raises the visible score by 2 points.
  const withReview = {
    ...state,
    tasks: [donePlanTask({ planEntryId: 'entry-review', kind: 'review', daysAgo: 1 })],
  };
  report = readiness.buildReadinessReport(withReview, TODAY);
  const mathWithReview = readiness.readinessForSubject(report, 's-math');
  assert.equal(mathWithReview.score, math.score + 2);
  assert.equal(mathWithReview.ratedCount, 9);
  assert.match(
    mathWithReview.sentence,
    /^66 % aus 9 bewerteten Aufgaben, letzte vor 2 Tagen, dazu 1 Wiederholung erledigt\.$/,
  );

  // A second review makes the rise visible again, still without counting twice.
  const withTwoReviews = {
    ...withReview,
    learning: {
      ...withReview.learning,
      plans: [
        {
          ...withReview.learning.plans[0],
          entries: [
            ...withReview.learning.plans[0].entries,
            { id: 'entry-review-2', date: TODAY, kind: 'review', topic: 'Algebra', minutes: 15, step: 2 },
          ],
        },
      ],
    },
    tasks: [
      ...withReview.tasks,
      donePlanTask({ planEntryId: 'entry-review-2', kind: 'review', topic: 'Algebra', daysAgo: 0 }),
    ],
  };
  report = readiness.buildReadinessReport(withTwoReviews, TODAY);
  const mathTwo = readiness.readinessForSubject(report, 's-math');
  assert.equal(mathTwo.score, 68);
  assert.equal(mathTwo.ratedCount, 9);
  assert.match(mathTwo.sentence, /dazu 2 Wiederholungen erledigt\./);
});

test('Prüfungsreife: Gesamtring nur mit genug Daten für alle Prüfungsfächer', () => {
  const fiveMath = Array.from({ length: 5 }, (_, index) => task(`T${index + 1}`, 'Algebra', 8));
  const state = makeState({
    subjects: [
      { id: 's-math', name: 'Mathematik' },
      { id: 's-de', name: 'Deutsch' },
    ],
    plans: [
      makePlan({ id: 'plan-math', subjectId: 's-math', topics: ['Algebra'] }),
      makePlan({ id: 'plan-de', subjectId: 's-de', topics: ['Aufsatz'], entries: [{ id: 'de-entry', date: TODAY, kind: 'learn', topic: 'Aufsatz', minutes: 20, step: 0 }] }),
    ],
    gradeHistory: [historyEntry({ attemptId: 'mock-math', subjectId: 's-math', tasks: fiveMath, daysAgo: 1 })],
  });
  const report = readiness.buildReadinessReport(state, TODAY);
  assert.equal(readiness.readinessForSubject(report, 's-math').status, 'ready');
  assert.equal(readiness.readinessForSubject(report, 's-math').score, 80);
  assert.equal(readiness.readinessForSubject(report, 's-de').status, 'insufficient');
  // A second subject with an active plan but no data blocks a false overall number.
  assert.equal(report.overall.status, 'insufficient');
  assert.equal(report.overall.score, null);
  assert.equal(report.overall.sentence, readiness.READINESS_TOO_LITTLE);
  assert.deepEqual(report.overall.missingSubjects, ['Deutsch']);
});

// ---------------------------------------------------------------------------
// 2. Zu wenig Daten
// ---------------------------------------------------------------------------

test('Prüfungsreife: zu wenig Daten erfindet weder Prozent noch Note', () => {
  const fourTasks = Array.from({ length: 4 }, (_, index) => task(`T${index + 1}`, 'Algebra', 10));
  const state = makeState({
    plans: [
      makePlan({
        topics: ['Algebra'],
        entries: [{ id: 'done-learn', date: TODAY, kind: 'learn', topic: 'Algebra', minutes: 20, step: 0 }],
      }),
    ],
    gradeHistory: [historyEntry({ attemptId: 'mock-four', tasks: fourTasks, daysAgo: 1 })],
    tasks: [donePlanTask({ planEntryId: 'done-learn', kind: 'learn', topic: 'Algebra' })],
  });
  const report = readiness.buildReadinessReport(state, TODAY);
  const math = readiness.readinessForSubject(report, 's-math');
  assert.equal(math.status, 'insufficient');
  assert.equal(math.score, null);
  assert.equal(math.percent, null);
  assert.equal(math.ratedCount, 4);
  assert.equal(math.sentence, 'Zu wenig Daten. Mach eine Probeklausur, dann kann ich es einschätzen.');
  assert.equal(report.overall.status, 'insufficient');
  assert.equal(report.overall.score, null);
  assert.equal(report.overall.sentence, readiness.READINESS_TOO_LITTLE);

  // Empty answers never count as graded tasks.
  const emptyTasks = Array.from({ length: 5 }, (_, index) => ({
    ...task(`E${index + 1}`, 'Algebra', 0),
    empty: true,
  }));
  const emptyState = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-empty', tasks: emptyTasks, daysAgo: 1 })],
  });
  const emptyReport = readiness.buildReadinessReport(emptyState, TODAY);
  assert.equal(readiness.readinessForSubject(emptyReport, 's-math').status, 'insufficient');
  assert.equal(readiness.readinessForSubject(emptyReport, 's-math').ratedCount, 0);

  // No subject at all: the ring stays honest too.
  const none = readiness.buildReadinessReport({ learning: { subjects: [] }, tasks: [] }, TODAY);
  assert.equal(none.overall.status, 'insufficient');
  assert.equal(none.overall.score, null);
});

// ---------------------------------------------------------------------------
// 3. Alte Ergebnisse
// ---------------------------------------------------------------------------

test('Prüfungsreife: alte Ergebnisse zählen weniger und älter als 60 Tage gar nicht', () => {
  const fresh = Array.from({ length: 5 }, (_, index) => task(`F${index + 1}`, 'Algebra', 8));
  const freshState = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-fresh', tasks: fresh, daysAgo: 3 })],
  });
  assert.equal(readiness.readinessForSubject(readiness.buildReadinessReport(freshState, TODAY), 's-math').score, 80);

  const old = Array.from({ length: 5 }, (_, index) => task(`O${index + 1}`, 'Algebra', 2));
  const onlyOldState = makeState({
    gradeHistory: [historyEntry({ attemptId: 'mock-old', tasks: old, daysAgo: 75 })],
  });
  const onlyOld = readiness.readinessForSubject(readiness.buildReadinessReport(onlyOldState, TODAY), 's-math');
  assert.equal(onlyOld.status, 'insufficient');
  assert.equal(onlyOld.score, null);
  assert.equal(onlyOld.ratedCount, 0);
  assert.equal(onlyOld.sentence, readiness.READINESS_TOO_LITTLE);

  const mid = Array.from({ length: 5 }, (_, index) => task(`M${index + 1}`, 'Algebra', 4));
  const mixedState = makeState({
    gradeHistory: [
      historyEntry({ attemptId: 'mock-fresh', tasks: fresh, daysAgo: 3 }),
      historyEntry({ attemptId: 'mock-mid', tasks: mid, daysAgo: 50 }),
    ],
  });
  const mixed = readiness.readinessForSubject(readiness.buildReadinessReport(mixedState, TODAY), 's-math');
  // 5 fresh tasks at 80 % (weight 1) + 5 older tasks at 40 % (weight 0.5) = 500 / 7.5 = 66.7 -> 67.
  assert.equal(mixed.status, 'ready');
  assert.equal(mixed.ratedCount, 10);
  assert.equal(mixed.score, 67);
  assert.equal(mixed.lastDays, 3);
  assert.match(mixed.sentence, /^67 % aus 10 bewerteten Aufgaben, letzte vor 3 Tagen\.$/);

  // An old result never lowers or raises the recent picture when it is past 60 days.
  const withTooOld = makeState({
    gradeHistory: [
      historyEntry({ attemptId: 'mock-fresh', tasks: fresh, daysAgo: 3 }),
      historyEntry({ attemptId: 'mock-too-old', tasks: old, daysAgo: 61 }),
    ],
  });
  const tooOld = readiness.readinessForSubject(readiness.buildReadinessReport(withTooOld, TODAY), 's-math');
  assert.equal(tooOld.score, 80);
  assert.equal(tooOld.ratedCount, 5);
});

// ---------------------------------------------------------------------------
// 4. Kein Doppeltzählen
// ---------------------------------------------------------------------------

test('Prüfungsreife: gleiche Versuche und gleiche Plan-Einheiten zählen genau einmal', () => {
  const tasks = Array.from({ length: 5 }, (_, index) => task(`T${index + 1}`, 'Algebra', 6));
  const rawAttempt = {
    id: 'attempt-1',
    subjectId: 's-math',
    title: 'Probeklausur',
    completedAt: isoDaysAgo(2),
    tasks: tasks.map((entry) => ({
      id: entry.id,
      topic: entry.topic,
      prompt: entry.prompt,
      points: 10,
      earnedPoints: 6,
    })),
  };
  const state = makeState({
    gradeHistory: [historyEntry({ attemptId: 'attempt-1', tasks, daysAgo: 2 })],
    mockAttempts: [rawAttempt],
  });
  const report = readiness.buildReadinessReport(state, TODAY);
  const math = readiness.readinessForSubject(report, 's-math');
  assert.equal(math.ratedCount, 5);
  assert.equal(math.score, 60);
  const evidence = readiness.collectReadinessEvidence(state, TODAY);
  assert.equal(evidence.tasks.length, 5);

  // Same quiz in grade history and raw quiz list: still once.
  const quizQuestions = [
    { id: 'q1', topic: 'Geometrie', prompt: 'Winkel?', points: 2, earnedPoints: 2, correct: true, userAnswer: '90 Grad' },
    { id: 'q2', topic: 'Geometrie', prompt: 'Fläche?', points: 2, earnedPoints: 0, correct: false, userAnswer: 'falsch' },
  ];
  const quizState = makeState({
    gradeHistory: [
      historyEntry({ attemptId: 'attempt-1', tasks, daysAgo: 2 }),
      {
        ...historyEntry({
          attemptId: 'quiz-1',
          kind: 'quiz',
          tasks: [
            task('q1', 'Geometrie', 2, 2),
            task('q2', 'Geometrie', 0, 2),
          ],
          daysAgo: 2,
        }),
      },
    ],
    mockAttempts: [rawAttempt],
    quizzes: [
      {
        id: 'quiz-1',
        subjectId: 's-math',
        completedAt: isoDaysAgo(2),
        questions: quizQuestions,
      },
    ],
  });
  const quizEvidence = readiness.collectReadinessEvidence(quizState, TODAY);
  assert.equal(quizEvidence.tasks.length, 7);
  const quizReport = readiness.buildReadinessReport(quizState, TODAY);
  assert.equal(readiness.readinessForSubject(quizReport, 's-math').ratedCount, 7);

  // Older raw attempts still work when no grade history entry exists.
  const legacyState = makeState({ mockAttempts: [rawAttempt] });
  const legacy = readiness.readinessForSubject(readiness.buildReadinessReport(legacyState, TODAY), 's-math');
  assert.equal(legacy.status, 'ready');
  assert.equal(legacy.ratedCount, 5);
  assert.equal(legacy.score, 60);

  // Duplicate done task for the same plan entry only adds one plan unit.
  const plan = makePlan({
    topics: ['Algebra'],
    entries: [
      { id: 'entry-review', date: TODAY, kind: 'review', topic: 'Algebra', minutes: 15, step: 1 },
    ],
  });
  const planState = makeState({
    plans: [plan],
    gradeHistory: [historyEntry({ attemptId: 'attempt-1', tasks, daysAgo: 2 })],
    tasks: [
      donePlanTask({ planEntryId: 'entry-review', kind: 'review', topic: 'Algebra', daysAgo: 1 }),
      donePlanTask({ planEntryId: 'entry-review', kind: 'review', topic: 'Algebra', daysAgo: 1 }),
    ],
  });
  const planMath = readiness.readinessForSubject(readiness.buildReadinessReport(planState, TODAY), 's-math');
  assert.equal(planMath.planDoneCount, 1);
  assert.equal(planMath.planBoost, 2);
  assert.equal(planMath.score, 62);
});

test('Prüfungsreife: zwei getrennte gleichartige Versuche am selben Tag zählen beide', () => {
  const practiceTask = {
    id: 'T1',
    topic: 'Statistik',
    prompt: 'Erkläre Statistik aus dem Kopf.',
    points: 6,
    earnedPoints: 2,
    totalPoints: 6,
    maxPoints: 6,
    empty: false,
  };
  const practiceState = makeState({
    gradeHistory: [
      historyEntry({ attemptId: 'practice-a', kind: 'trainer', tasks: [practiceTask], daysAgo: 0 }),
      historyEntry({ attemptId: 'practice-b', kind: 'trainer', tasks: [practiceTask], daysAgo: 0 }),
    ],
  });
  const practiceEvidence = readiness.collectReadinessEvidence(practiceState, TODAY);
  assert.equal(practiceEvidence.tasks.length, 2);
  const practiceMath = readiness.readinessForSubject(
    readiness.buildReadinessReport(practiceState, TODAY),
    's-math',
  );
  assert.equal(practiceMath.ratedCount, 2);

  // Two raw mock attempts on the same day with the same points pattern stay separate too.
  const mockTasks = Array.from({ length: 5 }, (_, index) => ({
    id: `T${index + 1}`,
    topic: 'Algebra',
    prompt: 'Aufgabe 1',
    points: 10,
    earnedPoints: 6,
  }));
  const rawAttempt = (id) => ({
    id,
    subjectId: 's-math',
    completedAt: isoDaysAgo(0),
    tasks: mockTasks,
  });
  const mockState = makeState({
    mockAttempts: [rawAttempt('mock-a'), rawAttempt('mock-b'), rawAttempt('mock-b')],
  });
  const mockEvidence = readiness.collectReadinessEvidence(mockState, TODAY);
  assert.equal(mockEvidence.tasks.length, 10);
  const mockMath = readiness.readinessForSubject(
    readiness.buildReadinessReport(mockState, TODAY),
    's-math',
  );
  assert.equal(mockMath.status, 'ready');
  assert.equal(mockMath.ratedCount, 10);
  assert.equal(mockMath.score, 60);
});

// ---------------------------------------------------------------------------
// 5. Was jetzt am meisten bringt
// ---------------------------------------------------------------------------

test('Was jetzt am meisten bringt: sortiert nach Abstand, nicht nach Datum, 2 bis 3 Themen', () => {
  const tasks = [
    // Topic with the largest gap is the oldest result; it must still rank first.
    task('T1', 'Statistik', 4),
    task('T2', 'Statistik', 4),
    task('T3', 'Geometrie', 6),
    task('T4', 'Geometrie', 6),
    task('T5', 'Algebra', 9),
  ];
  const state = makeState({
    plans: [makePlan({ topics: ['Statistik', 'Geometrie', 'Algebra'] })],
    gradeHistory: [historyEntry({ attemptId: 'mock-topics', tasks: [...tasks], daysAgo: 10 })],
  });
  const report = readiness.buildReadinessReport(state, TODAY);
  assert.equal(report.recommendations.length, 3);
  assert.deepEqual(
    report.recommendations.map((rec) => [rec.topic, rec.gap]),
    [
      ['Statistik', 60],
      ['Geometrie', 40],
      ['Algebra', 10],
    ],
  );
  assert.equal(report.recommendations[0].subjectName, 'Mathematik');
  assert.equal(report.recommendations[0].percent, 40);
  assert.match(report.recommendations[0].reason, /Noch 60 Punkte Abstand/);
  assert.match(report.recommendations[0].reason, /2 bewertete Aufgaben/);

  // With fewer than 2 measured topics, plan topics without results fill up honestly.
  const oneMeasured = makeState({
    plans: [makePlan({ topics: ['Statistik', 'Zinsrechnung', 'Prozentrechnung'] })],
    gradeHistory: [
      historyEntry({
        attemptId: 'mock-one',
        tasks: [task('T1', 'Statistik', 3), task('T2', 'Statistik', 3)],
        daysAgo: 2,
      }),
    ],
  });
  const small = readiness.buildReadinessReport(oneMeasured, TODAY);
  assert.equal(small.recommendations.length, 3);
  assert.equal(small.recommendations[0].topic, 'Statistik');
  assert.equal(small.recommendations[0].gap, 70);
  assert.equal(small.recommendations[1].gap, null);
  assert.match(small.recommendations[1].reason, /Noch keine Ergebnisse/);
  assert.equal(small.recommendations[1].inPlan, true);
  assert.equal(small.recommendations[1].subjectId, 's-math');
});

// ---------------------------------------------------------------------------
// 6. Jetzt üben: kurze echte Bewertung und Verbindung zum Lernplan
// ---------------------------------------------------------------------------

test('Jetzt üben: Punkte, kurze Rückmeldung, Note nur ab 3 Aufgaben', () => {
  const one = readiness.practiceAssessmentView(
    { maxPoints: 6, points: 4.5, feedback: 'Kernidee richtig, ein Beispiel fehlt.' },
    { taskCount: 1 },
  );
  assert.equal(one.pointsLabel, '4,5 von 6 Punkten');
  assert.equal(one.percent, 75);
  assert.equal(one.feedback, 'Kernidee richtig, ein Beispiel fehlt.');
  assert.equal(one.grade, null);
  assert.equal(one.gradeLabel, '');
  assert.match(one.gradeNote, /Noch keine Note/);
  assert.match(one.gradeNote, /3 bewertete Aufgaben/);

  const three = readiness.practiceAssessmentView(
    { maxPoints: 6, points: 4.5, feedback: 'Kernidee richtig.' },
    { taskCount: 3 },
  );
  assert.equal(three.grade, 3);
  assert.equal(three.gradeLabel, 'Note 3');
  assert.equal(three.gradeNote, 'Note 3: befriedigend.');
});

test('Jetzt üben: Bewertung zählt in die Prüfungsreife und macht schwache Themen im Plan sichtbar', () => {
  const fourTasks = Array.from({ length: 4 }, (_, index) => task(`T${index + 1}`, 'Algebra', 8));
  const baseLearning = learningLib.normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    gradeHistory: [historyEntry({ attemptId: 'mock-base', tasks: fourTasks, daysAgo: 2 })],
  });
  const before = readiness.buildReadinessReport({ learning: baseLearning, tasks: [] }, TODAY);
  assert.equal(readiness.readinessForSubject(before, 's-math').status, 'insufficient');
  assert.equal(readiness.readinessForSubject(before, 's-math').ratedCount, 4);

  const graded = {
    maxPoints: 6,
    points: 2,
    feedback: 'Kernidee fehlt noch, Beispiel fehlt.',
    prompt: 'Erkläre Statistik aus dem Kopf.',
    percent: 33,
    earnedPoints: 2,
  };
  const afterLearning = readiness.addPracticeAssessment(baseLearning, {
    entry: { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Statistik', minutes: 15 },
    graded,
    attemptId: 'practice-1',
    now: isoDaysAgo(0),
  });
  // No invented grade: the assessment is a trainer attempt with points and
  // feedback, but no grade history entry and no grade fields.
  assert.equal(afterLearning.gradeHistory.length, baseLearning.gradeHistory.length);
  assert.equal(
    afterLearning.gradeHistory.some((entry) => entry.attemptId === 'practice-1'),
    false,
  );
  assert.equal(afterLearning.trainerAttempts.length, 1);
  const saved = afterLearning.trainerAttempts[0];
  assert.equal(saved.id, 'practice-1');
  assert.equal(saved.runId, 'practice-1');
  assert.equal(saved.points, 6);
  assert.equal(saved.earnedPoints, 2);
  assert.equal(saved.feedback, graded.feedback);
  for (const field of ['grade', 'percent', 'verdict', 'criteria', 'empty']) {
    assert.equal(Object.hasOwn(saved, field), false, `practice attempt must not store ${field}`);
  }
  const normalizedAfter = learningLib.normalizeLearning(afterLearning);
  assert.equal(normalizedAfter.gradeHistory.length, baseLearning.gradeHistory.length);
  assert.equal(normalizedAfter.trainerAttempts.length, 1);
  assert.equal(Object.hasOwn(normalizedAfter.trainerAttempts[0], 'grade'), false);
  assert.equal(Object.hasOwn(normalizedAfter.trainerAttempts[0], 'percent'), false);
  assert.equal(normalizedAfter.trainerAttempts[0].earnedPoints, 2);
  assert.equal(normalizedAfter.trainerAttempts[0].feedback, graded.feedback);

  const after = readiness.buildReadinessReport({ learning: normalizedAfter, tasks: [] }, TODAY);
  const mathAfter = readiness.readinessForSubject(after, 's-math');
  assert.equal(mathAfter.status, 'ready');
  assert.equal(mathAfter.ratedCount, 5);
  // (4 * 80 + 0.8 * 33) / 4.8 = 72.2 -> 72.
  assert.equal(mathAfter.score, 72);

  // Saving the same attempt again replaces it; nothing counts twice.
  const repeated = readiness.addPracticeAssessment(afterLearning, {
    entry: { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Statistik', minutes: 15 },
    graded,
    attemptId: 'practice-1',
    now: isoDaysAgo(0),
  });
  assert.equal(repeated.gradeHistory.length, afterLearning.gradeHistory.length);
  assert.equal(repeated.trainerAttempts.length, 1);
  const repeatedMath = readiness.readinessForSubject(
    readiness.buildReadinessReport({ learning: repeated, tasks: [] }, TODAY),
    's-math',
  );
  assert.equal(repeatedMath.ratedCount, 5);
  assert.equal(repeatedMath.score, mathAfter.score);

  // A second real practice attempt on the same day stays separate, even with
  // the same topic, prompt and points as the first one.
  const second = readiness.addPracticeAssessment(afterLearning, {
    entry: { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Statistik', minutes: 15 },
    graded,
    attemptId: 'practice-2',
    now: isoDaysAgo(0),
  });
  assert.equal(second.gradeHistory.length, afterLearning.gradeHistory.length);
  assert.equal(second.trainerAttempts.length, 2);
  const secondMath = readiness.readinessForSubject(
    readiness.buildReadinessReport({ learning: second, tasks: [] }, TODAY),
    's-math',
  );
  assert.equal(secondMath.ratedCount, 6);
  // (4 * 80 + 1.6 * 33) / 5.6 = 66.6 -> 67.
  assert.equal(secondMath.score, 67);

  // The low practice result now marks Statistik as weak for the study plan.
  const scores = planLib.topicWeaknessScores({ learning: afterLearning }, 's-math');
  const statKey = planLib.planTopicKey('Statistik');
  assert.equal(scores[statKey].weak, true);
  assert.equal(scores[statKey].count, 1);
});

// ---------------------------------------------------------------------------
// 7. Ruhige Oberfläche, klare Sätze, kein KI-Zwang
// ---------------------------------------------------------------------------

test('Prüfungsreife-Oberfläche: Ring, Fachzeilen, Wirkungsblock und ehrlicher KI-Hinweis', () => {
  const view = source('app/src/StudyReadiness.jsx');
  assert.match(view, /Was jetzt am meisten bringt/);
  assert.match(view, /Nach Wirkung sortiert: der größte Abstand zur Prüfungsreife zuerst\./);
  assert.match(view, /dc-readiness-ring/);
  assert.match(view, /data-readiness-score/);
  assert.match(view, /aria-label="Prüfungsreife je Fach"/);
  assert.match(view, /data-readiness-bar/);
  assert.match(view, /data-readiness-action="practice"/);
  assert.match(view, /data-readiness-action="cards"/);
  assert.match(view, /data-readiness-action="mock"/);
  assert.match(readiness.READINESS_TOO_LITTLE, /^Zu wenig Daten\. Mach eine Probeklausur, dann kann ich es einschätzen\.$/);
  assert.equal(readiness.READINESS_NO_AI, 'Keine KI verbunden.');

  const practice = source('app/src/StudyPlanPractice.jsx');
  assert.match(practice, /data-practice-ai="none"/);
  assert.match(practice, /READINESS_NO_AI/);
  assert.match(practice, /Antwort bewerten/);
  assert.match(practice, /Ohne Bewertung abschließen/);
  assert.match(practice, /practiceAssessmentView/);
  assert.match(practice, /onAssess/);

  const app = source('app/src/App.jsx');
  assert.match(app, /<StudyReadiness/);
  assert.match(app, /assessPracticeTask/);
  assert.match(app, /addPracticeAssessment/);
  assert.match(app, /openReadinessCards/);
  assert.match(app, /StudyReadinessCards/);
  assert.match(app, /data-readiness-handoff/);
  assert.match(source('app/src/StudyReadinessCards.jsx'), /PracticeSession/);

  const planView = source('app/src/StudyPlanView.jsx');
  assert.match(planView, /data-plan-readiness/);
  assert.match(planView, /Erledigte Wiederholungen erhöhen die Prüfungsreife sichtbar\./);
});
