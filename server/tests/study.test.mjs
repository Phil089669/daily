import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import { buildGenerationInput, defaultMaterialSelection, eligibleMaterials, notesWithContent } from '../../src/lib/learnSources.js';
import {
  LEARNING_METHODS,
  PLAN_UNIT_MINUTES,
  addToMissedPool,
  buildPlanEntries,
  buildPlanTopicProgress,
  buildProgressReport,
  completePlanTasksForTrainer,
  dueMissedQuestions,
  formatPoints,
  formatStudyTime,
  masteryStats,
  missedDueLabel,
  mockTopicSummary,
  normalizePlanTopics,
  planEntryUnitLabel,
  planShortfall,
  planTaskTitle,
  questionSourceText,
  rebuildPlanData,
  recommendStudyMethod,
  resolveMissedQuestions,
  sourceLabelFor,
  suggestTopicsForExam,
  todayPlanEntries,
} from '../../src/lib/study.js';

const TODAY = '2026-12-22';

// ---------------------------------------------------------------------------
// Normalisierung der neuen Lerndaten
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: normalizeLearning säubert Quiz, Fehlerkorb, Klausuren, Pläne, Sitzungen und Verlauf', () => {
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    exams: [{ id: 'e1', title: 'KA', subjectId: 's1', date: '2027-01-15' }],
    materials: [{ id: 'm1', title: 'Merkblatt', subjectId: 's1', text: 'Inhalt' }],
    quizzes: [
      {
        id: 'q1',
        title: 'Quiz',
        subjectId: 's1',
        examId: 'e1',
        sources: [{ id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' }],
        questions: [
          {
            id: 'qa',
            type: 'mc',
            topic: 'A',
            prompt: 'Frage?',
            options: ['A', 'B', 'C'],
            correctIndex: 1,
            answer: 'B',
            explanation: 'weil',
            sourceIds: ['m1', 'fremd'],
            sourceQuote: 'Inhalt',
            points: 1,
            correct: true,
            earnedPoints: 99,
            userAnswer: 'B',
          },
          {
            id: 'qb',
            type: 'open',
            topic: 'B',
            prompt: 'Offen?',
            answer: 'Muster',
            points: 2,
            correct: false,
            earnedPoints: 2,
            userAnswer: 'falsch',
          },
          { id: 'bad', type: 'mc', prompt: 'Kaputt', options: ['A'], correctIndex: 5 },
        ],
      },
      { id: 'q2', questions: [] },
    ],
    missedQuestions: [
      {
        id: 'miss1',
        type: 'open',
        topic: 'B',
        prompt: 'Offen?',
        answer: 'Muster',
        explanation: 'E',
        sourceIds: ['m1'],
        sourceQuote: 'Inhalt',
        points: 2,
        sources: [{ id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' }],
        subjectId: 's1',
        examId: 'e1',
        wrongCount: 0,
        dueDate: '2026-12-23',
      },
      {
        id: 'miss2',
        type: 'open',
        topic: 'C',
        prompt: 'Zweite?',
        answer: 'Muster 2',
        wrongCount: 3,
        dueDate: 'bald',
      },
      { id: 'miss3', type: 'mc', prompt: 'Kaputt', options: ['A'], correctIndex: 0 },
    ],
    mockAttempts: [
      {
        id: 'ma1',
        title: 'Probe',
        subjectId: 's1',
        examId: 'e1',
        sources: [{ id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' }],
        durationMinutes: 500,
        timeUsedSeconds: 130,
        tasks: [
          {
            id: 'T1',
            topic: 'A',
            prompt: 'Aufgabe',
            points: 6,
            answer: 'L',
            sourceIds: ['m1'],
            sourceQuote: 'Inhalt',
            userAnswer: 'A',
            earnedPoints: 5,
            feedback: 'Gut',
          },
          { id: 'T2', topic: 'B', prompt: 'Aufgabe 2', points: 2, answer: 'L', earnedPoints: 99 },
        ],
      },
    ],
    plans: [
      {
        id: 'p1',
        examId: 'e1',
        subjectId: 's1',
        examDate: '2027-01-15',
        topics: ['A', 'a', 'B', ''],
        entries: [
          { id: 'en1', date: '2026-12-22', kind: 'learn', topic: 'A', planId: 'p1' },
          { id: 'en2', date: 'bald', kind: 'learn', topic: 'X' },
          { id: 'en3', date: '2026-12-23', kind: 'quatsch', topic: '' },
        ],
        skipDates: ['2026-12-24', 'blöd', '2026-12-24'],
        pauseDates: ['2027-01-14', 'xx'],
      },
      { id: 'p2', examDate: 'bald', topics: ['A'] },
      { id: 'p3', examDate: '2027-01-15', topics: [] },
    ],
    sessions: [
      {
        id: 'se1',
        subjectId: 's1',
        examId: 'e1',
        startedAt: '2026-12-22T15:00:00.000Z',
        endedAt: '2026-12-22T15:25:00.000Z',
        focusSeconds: 1500.4,
        breakSeconds: 300,
        rhythm: '25',
        day: '2026-12-22',
      },
      { id: 'se2', focusSeconds: 0 },
      {
        id: 'se3',
        subjectId: 'weg',
        examId: '',
        focusSeconds: 60,
        endedAt: '2026-12-22T16:00:00.000Z',
        day: '2026-12-22',
      },
    ],
    reviews: [
      {
        id: 'r1',
        cardId: 'c1',
        subjectId: 's1',
        rating: 'good',
        at: '2026-12-22T15:10:00.000Z',
        day: '2026-12-22',
      },
      { id: 'r2', cardId: 'c1', rating: 'quatsch', at: '2026-12-22T15:11:00.000Z' },
      {
        id: 'r3',
        cardId: 'c2',
        rating: 'again',
        at: '2026-12-22T23:30:00.000Z',
        day: '2026-12-22',
      },
    ],
  });

  assert.equal(learning.quizzes.length, 1);
  const quiz = learning.quizzes[0];
  assert.equal(quiz.questions.length, 2);
  assert.equal(quiz.totalPoints, 3);
  assert.equal(quiz.earnedPoints, 1);
  assert.deepEqual(quiz.questions[0].sourceIds, ['m1']);
  assert.deepEqual(quiz.questions[1].sourceIds, []);
  assert.equal(quiz.questions[1].earnedPoints, 0);

  assert.equal(learning.missedQuestions.length, 2);
  assert.equal(learning.missedQuestions[0].wrongCount, 1);
  assert.equal(learning.missedQuestions[0].dueDate, '2026-12-23');
  assert.equal(learning.missedQuestions[1].wrongCount, 3);
  assert.equal(learning.missedQuestions[1].dueDate, '');
  assert.deepEqual(learning.missedQuestions[0].sources, [
    { id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' },
  ]);

  assert.equal(learning.mockAttempts.length, 1);
  const mock = learning.mockAttempts[0];
  assert.equal(mock.durationMinutes, 180);
  assert.equal(mock.timeUsedSeconds, 130);
  assert.equal(mock.totalPoints, 8);
  assert.equal(mock.earnedPoints, 7);

  assert.equal(learning.plans.length, 1);
  const plan = learning.plans[0];
  assert.deepEqual(plan.topics, ['A', 'B']);
  assert.deepEqual(
    plan.entries.map((entry) => [entry.id, entry.kind, entry.topic, 'planId' in entry]),
    [
      ['en1', 'learn', 'A', false],
      ['en3', 'learn', 'Alle Themen', false],
    ],
  );
  assert.deepEqual(plan.skipDates, ['2026-12-24']);
  assert.deepEqual(plan.pauseDates, ['2027-01-14']);

  assert.equal(learning.sessions.length, 2);
  assert.equal(learning.sessions[0].focusSeconds, 1500);
  assert.equal(learning.sessions[0].breakSeconds, 300);
  assert.equal(learning.sessions[1].subjectId, '');
  assert.equal(learning.sessions[1].examId, null);

  assert.equal(learning.reviews.length, 2);
  assert.equal(learning.reviews[0].rating, 'good');
  assert.equal(learning.reviews[0].day, '2026-12-22');
});

// ---------------------------------------------------------------------------
// Fehlerkorb
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: falsche Fragen kommen später wieder und verschwinden nach richtiger Antwort', () => {
  const sources = [{ id: 'm1', title: 'Merkblatt Demografie', kind: 'material', code: 'M1' }];
  const question = {
    type: 'open',
    topic: 'Demografie',
    prompt: 'Was beschreibt der demografische Wandel?',
    options: [],
    correctIndex: -1,
    answer: 'Die Veränderung der Altersstruktur der Bevölkerung.',
    explanation: 'Es geht um die Entwicklung der Altersgruppen.',
    sourceIds: ['m1'],
    sourceQuote: 'Veränderung der Altersstruktur',
    points: 2,
  };
  let pool = addToMissedPool([], [question], {
    quizId: 'q1',
    subjectId: 's1',
    examId: 'e1',
    sources,
    today: TODAY,
  });
  assert.equal(pool.length, 1);
  assert.equal(pool[0].wrongCount, 1);
  assert.equal(pool[0].dueDate, '2026-12-23');
  assert.equal('userAnswer' in pool[0], false);
  assert.equal(missedDueLabel(pool[0], TODAY), 'Morgen wiederholen');
  assert.equal(missedDueLabel(pool[0], '2026-12-23'), 'Heute fällig');
  assert.equal(dueMissedQuestions(pool, TODAY).length, 0);
  assert.equal(dueMissedQuestions(pool, '2026-12-23').length, 1);

  // Same question with different spacing/case counts as the same mistake.
  pool = addToMissedPool(
    pool,
    [{ ...question, prompt: '  was beschreibt der   demografische wandel? ' }],
    { quizId: 'q2', subjectId: 's1', examId: 'e1', sources, today: '2026-12-23' },
  );
  assert.equal(pool.length, 1);
  assert.equal(pool[0].wrongCount, 2);
  assert.equal(pool[0].dueDate, '2026-12-24');

  assert.equal(questionSourceText(question, sources), 'M1 · Merkblatt Demografie – „Veränderung der Altersstruktur“');
  assert.equal(sourceLabelFor(sources, ['m1', 'fehlt']), 'M1 · Merkblatt Demografie');

  const resolved = resolveMissedQuestions(pool, [question]);
  assert.equal(resolved.length, 0);
});

// ---------------------------------------------------------------------------
// Probeklausur-Themen
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: Themenauswertung trennt sichere und unsichere Themen', () => {
  const topics = mockTopicSummary([
    { topic: 'Ableitungen', points: 10, earnedPoints: 8 },
    { topic: 'ableitungen', points: 2, earnedPoints: 1 },
    { topic: 'Kettenregel', points: 6, earnedPoints: 4 },
    { topic: 'Integral', points: 6, earnedPoints: 3 },
    { topic: '', points: 4, earnedPoints: 0 },
  ]);
  const byTopic = Object.fromEntries(topics.map((topic) => [topic.topic.toLowerCase(), topic]));
  assert.equal(byTopic.ableitungen.points, 9);
  assert.equal(byTopic.ableitungen.maxPoints, 12);
  assert.equal(byTopic.ableitungen.pct, 75);
  assert.equal(byTopic.ableitungen.strong, true);
  assert.equal(byTopic.kettenregel.pct, 67);
  assert.equal(byTopic.kettenregel.strong, true);
  assert.equal(byTopic.integral.pct, 50);
  assert.equal(byTopic.integral.strong, false);
  assert.equal(byTopic.allgemein.strong, false);
  // Strong topics come first, sorted by percent.
  assert.equal(topics[0].topic, 'Ableitungen');
  assert.equal(topics[topics.length - 1].topic, 'Allgemein');
  assert.equal(formatPoints(2.5), '2,5');
  assert.equal(formatPoints(3), '3');
});

// ---------------------------------------------------------------------------
// Lernplan
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: Lernplan verteilt Themen ruhig, mit kleinen Einheiten und Wiederholungen', () => {
  const topics = ['Ableitungen', 'Kettenregel', 'Extremstellen', 'Integrale', 'Stochastik'];
  const build = (examDate, extra = {}) =>
    buildPlanEntries({ planId: 'p1', examDate, today: TODAY, topics, ...extra });

  // Plenty of time (21 days): every topic, every review after 1, 3 and 7 days fits.
  const plan = build('2027-01-12');
  assert.deepEqual(plan.pauseDates, ['2027-01-11']);
  const entries = plan.entries;
  assert.equal(entries.filter((entry) => entry.kind === 'learn').length, 5);
  assert.equal(entries.some((entry) => entry.date === '2027-01-11'), false);
  assert.equal(entries.some((entry) => entry.date === '2027-01-12'), false);
  assert.equal(entries.every((entry) => entry.planId === 'p1'), true);

  // Calm: at most one new topic per day, at most two small units per day.
  const firstDates = entries
    .filter((entry) => entry.kind === 'learn')
    .map((entry) => entry.date);
  assert.deepEqual(firstDates, [
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-26',
    '2026-12-28',
  ]);
  const perDay = new Map();
  for (const entry of entries) perDay.set(entry.date, (perDay.get(entry.date) || 0) + 1);
  assert.ok([...perDay.values()].every((count) => count <= 2));

  // Every unit is a small 15 to 25 minute session.
  for (const entry of entries) {
    assert.ok(entry.minutes >= 15 && entry.minutes <= 25, `minutes ${entry.minutes}`);
  }
  assert.equal(entries.find((entry) => entry.kind === 'learn').minutes, PLAN_UNIT_MINUTES.learn);
  assert.equal(entries.find((entry) => entry.kind === 'review').minutes, PLAN_UNIT_MINUTES.review);

  // Spaced reviews after 1, 3 and 7 days for every topic; steps are numbered 1 to 3.
  const reviewsOf = (topic) =>
    entries
      .filter((entry) => entry.kind === 'review' && entry.topic === topic)
      .sort((a, b) => a.date.localeCompare(b.date));
  for (const topic of topics) {
    const own = reviewsOf(topic);
    assert.equal(own.length, 3, `${topic} has 3 reviews`);
    const intro = entries.find((entry) => entry.kind === 'learn' && entry.topic === topic).date;
    // Reviews come after 1, 3 and 7 days; a full day pushes one to the next day.
    assert.ok(own[0].date >= addDays(intro, 1) && own[0].date <= addDays(intro, 2));
    assert.ok(own[1].date >= addDays(intro, 3));
    assert.ok(own[2].date >= addDays(intro, 7));
    assert.deepEqual(own.map((entry) => entry.step), [1, 2, 3]);
  }
  const finals = entries.filter((entry) => entry.kind === 'final');
  assert.equal(finals.length, 1);
  assert.equal(finals[0].date, '2027-01-10');
  assert.equal(finals[0].minutes, PLAN_UNIT_MINUTES.final);
  assert.deepEqual(planShortfall({ topics, entries }), {
    unscheduled: [],
    missingReviews: [],
    complete: true,
  });

  // Little time (10 days): all topics fit, but the app says openly which reviews are tight.
  const short = build('2027-01-01');
  assert.deepEqual(short.pauseDates, ['2026-12-31']);
  assert.equal(short.entries.filter((entry) => entry.kind === 'learn').length, 5);
  const shortfall = planShortfall({ topics, entries: short.entries });
  assert.deepEqual(shortfall.unscheduled, []);
  assert.ok(shortfall.missingReviews.length > 0);
  assert.equal(shortfall.complete, false);
  assert.ok(shortfall.missingReviews.some((item) => item.topic === 'Stochastik'));
  assert.ok(shortfall.missingReviews.every((item) => item.reviews < 3 && item.missing >= 1));

  // A skipped day moves all its topics to the remaining days.
  const skipped = build('2027-01-01', { skipDates: [TODAY] });
  assert.equal(skipped.entries.some((entry) => entry.date === TODAY), false);
  assert.equal(skipped.entries.some((entry) => entry.date === '2026-12-31'), false);
  assert.equal(skipped.entries.filter((entry) => entry.kind === 'learn').length, 5);
  assert.equal(
    skipped.entries
      .filter((entry) => entry.kind === 'learn')
      .every((entry) => entry.date >= '2026-12-23'),
    true,
  );

  // A later exam date moves the pause day and keeps spaced repetitions.
  const later = build('2027-01-08');
  assert.deepEqual(later.pauseDates, ['2027-01-07']);
  assert.equal(later.entries.some((entry) => entry.date === '2027-01-07'), false);
  assert.equal(later.entries.find((entry) => entry.kind === 'final').date, '2027-01-06');

  // Exam tomorrow: no pause, only one calm unit today; the rest is openly unscheduled.
  const tomorrow = build('2026-12-23');
  assert.deepEqual(tomorrow.pauseDates, []);
  assert.equal(tomorrow.entries.length, 1);
  assert.equal(tomorrow.entries[0].date, TODAY);
  assert.equal(tomorrow.entries[0].kind, 'learn');
  assert.equal(tomorrow.entries[0].topic, 'Ableitungen');
  const tomorrowShortfall = planShortfall({ topics, entries: tomorrow.entries });
  assert.deepEqual(tomorrowShortfall.unscheduled, [
    'Kettenregel',
    'Extremstellen',
    'Integrale',
    'Stochastik',
  ]);
  assert.deepEqual(tomorrowShortfall.missingReviews, [
    { topic: 'Ableitungen', reviews: 0, missing: 3 },
  ]);

  // Exam today or in the past: nothing to plan.
  assert.deepEqual(build(TODAY), { entries: [], pauseDates: [] });
  assert.deepEqual(build('2026-12-20'), { entries: [], pauseDates: [] });
  assert.deepEqual(build('2026-12-23', { skipDates: [TODAY] }), { entries: [], pauseDates: [] });

  assert.deepEqual(normalizePlanTopics('Mathe\n\nMathe\nLernen :  mit  Abstand\n'), ['Mathe', 'Lernen : mit Abstand']);
  assert.equal(planTaskTitle({ kind: 'learn', topic: 'Ableitungen' }, 'Mathematik'), 'Lernen: Ableitungen');
  assert.equal(planTaskTitle({ kind: 'review', topic: 'Ableitungen' }, 'Mathematik'), 'Wiederholen: Ableitungen');
  assert.equal(planTaskTitle({ kind: 'final', topic: 'Alle Themen' }, 'Mathematik'), 'Alles wiederholen: Mathematik');
  assert.equal(planEntryUnitLabel({ kind: 'learn' }), 'Neues Thema');
  assert.equal(planEntryUnitLabel({ kind: 'review', step: 2 }), 'Wiederholung 2 von 3');
  assert.equal(planEntryUnitLabel({ kind: 'final' }), 'Alles wiederholen');
});

test('Lernen Schritt 2: Plan erzeugt Aufgaben im Tagesplan und passt sich an Ausfälle und Termine an', () => {
  const examDate = '2027-01-01';
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: examDate }],
    notes: [
      {
        id: 'n1',
        title: 'Lernzettel',
        subjectId: 's1',
        examId: 'e1',
        origin: 'manual',
        sections: [
          { heading: 'Ableitungen', points: [{ text: 'Punkt' }] },
          { heading: 'Kettenregel', points: [{ text: 'Punkt' }] },
        ],
      },
    ],
  });
  assert.deepEqual(suggestTopicsForExam(learning, learning.exams[0]), ['Ableitungen', 'Kettenregel']);

  const plan = {
    id: 'plan-1',
    examId: 'e1',
    subjectId: 's1',
    examDate,
    topics: ['Ableitungen', 'Kettenregel', 'Extremstellen'],
    skipDates: [],
  };
  let result = rebuildPlanData({ learning, tasks: [], plan, today: TODAY });
  assert.equal(result.plan.id, 'plan-1');
  assert.ok(result.tasks.length > 0);
  assert.equal(result.tasks.length, result.plan.entries.filter((entry) => entry.date >= TODAY).length);
  const learnTask = result.tasks.find((task) => task.planKind === 'learn');
  assert.equal(learnTask.title, 'Lernen: Ableitungen');
  assert.equal(learnTask.subject, 'Mathematik');
  assert.equal(learnTask.source, 'learn');
  assert.equal(learnTask.planId, 'plan-1');
  assert.equal(
    result.plan.entries.some((entry) => entry.id === learnTask.planEntryId),
    true,
  );
  assert.equal(
    result.tasks.some((task) => task.dueDate === '2026-12-31'),
    false,
  );

  // Mark one task done and skip today: done stays, open tasks are redistributed.
  const doneTask = { ...learnTask, done: true, completedAt: '2026-12-22T16:00:00.000Z' };
  const otherTask = {
    id: 'task-other',
    title: 'Hausaufgabe',
    subject: 'Mathematik',
    dueDate: TODAY,
    done: false,
    repeat: 'none',
  };
  const previousTasks = [
    doneTask,
    otherTask,
    ...result.tasks.filter((task) => task.id !== learnTask.id),
  ];
  result = rebuildPlanData({
    learning: result.learning,
    tasks: previousTasks,
    plan: { ...result.plan, skipDates: [TODAY] },
    today: TODAY,
  });
  assert.equal(result.tasks.some((task) => task.id === doneTask.id && task.done === true), true);
  assert.equal(result.tasks.some((task) => task.id === 'task-other'), true);
  const openPlanTasks = result.tasks.filter(
    (task) => task.planId === 'plan-1' && !task.done,
  );
  assert.ok(openPlanTasks.length > 0);
  assert.equal(openPlanTasks.every((task) => task.dueDate > TODAY), true);
  assert.equal(
    result.tasks.filter((task) => task.planId === 'plan-1' && !task.done).length,
    openPlanTasks.length,
  );
  assert.equal(result.plan.skipDates.includes(TODAY), true);

  // Exam date moves earlier: pause day and tasks follow the new date.
  result = rebuildPlanData({
    learning: result.learning,
    tasks: result.tasks,
    plan: { ...result.plan, examDate: '2026-12-28' },
    today: TODAY,
  });
  assert.equal(result.plan.examDate, '2026-12-28');
  assert.equal(result.plan.pauseDates.includes('2026-12-27'), true);
  assert.equal(
    result.tasks
      .filter((task) => task.planId === 'plan-1' && !task.done)
      .every((task) => task.dueDate < '2026-12-28' && task.dueDate >= TODAY),
    true,
  );
  assert.equal(
    result.tasks.filter((task) => task.planId === 'plan-1').some((task) => task.id === doneTask.id),
    true,
  );
});

test('Lernen Schritt 2: erledigte Plan-Einträge werden nicht doppelt neu angelegt', () => {
  const examDate = '2027-01-01';
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    notes: [
      {
        id: 'n1',
        title: 'Lernzettel',
        subjectId: 's1',
        origin: 'manual',
        sections: [{ heading: 'Ableitungen', points: [{ text: 'Punkt' }] }],
      },
    ],
  });
  const topics = ['Ableitungen', 'Kettenregel', 'Extremstellen', 'Integrale', 'Stochastik'];
  const plan = {
    id: 'plan-done',
    examId: null,
    subjectId: 's1',
    examDate,
    topics,
    skipDates: [],
  };
  let result = rebuildPlanData({ learning, tasks: [], plan, today: TODAY });
  // The second topic starts tomorrow. Complete it today, then skip the day after tomorrow.
  const tomorrow = '2026-12-23';
  const doneTask = result.tasks.find(
    (task) => task.planKind === 'learn' && task.topic === 'Kettenregel' && task.dueDate === tomorrow,
  );
  assert.ok(doneTask);
  assert.equal(doneTask.minutes, 20);
  const completed = { ...doneTask, done: true, completedAt: '2026-12-22T18:00:00.000Z' };
  result = rebuildPlanData({
    learning: result.learning,
    tasks: result.tasks.map((task) => (task.id === doneTask.id ? completed : task)),
    plan: { ...result.plan, skipDates: ['2026-12-24'] },
    today: TODAY,
  });
  const slotEntries = result.plan.entries.filter(
    (entry) => entry.date === tomorrow && entry.kind === 'learn' && entry.topic === 'Kettenregel',
  );
  assert.equal(slotEntries.length, 1);
  assert.equal(slotEntries[0].id, doneTask.planEntryId);
  const slotTasks = result.tasks.filter(
    (task) => task.planId === 'plan-done' && task.dueDate === tomorrow && task.topic === 'Kettenregel',
  );
  assert.equal(slotTasks.length, 1);
  assert.equal(slotTasks[0].done, true);
  assert.equal(result.tasks.some((task) => task.id === doneTask.id && task.done === true), true);
  assert.equal(result.plan.skipDates.includes('2026-12-24'), true);
});

test('Lernen Schritt 2: offene Einträge aus der Vergangenheit behalten ihre Aufgabe beim Neuplanen', () => {
  const learning = normalizeLearning({ subjects: [{ id: 's1', name: 'Mathematik' }] });
  const plan = {
    id: 'plan-past',
    examId: null,
    subjectId: 's1',
    examDate: '2027-01-12',
    topics: ['Ableitungen', 'Kettenregel'],
    skipDates: [],
  };
  let result = rebuildPlanData({ learning, tasks: [], plan, today: TODAY });
  const pastEntry = result.plan.entries.find((entry) => entry.date === TODAY);
  assert.ok(pastEntry);
  assert.ok(result.tasks.some((task) => task.planEntryId === pastEntry.id && !task.done));

  // Next day the plan is rebuilt: the open entry from yesterday stays linked to its task.
  const tomorrow = '2026-12-23';
  result = rebuildPlanData({
    learning: result.learning,
    tasks: result.tasks,
    plan: result.plan,
    today: tomorrow,
  });
  const keptEntry = result.plan.entries.find((entry) => entry.id === pastEntry.id);
  assert.ok(keptEntry);
  const keptTask = result.tasks.find((task) => task.planEntryId === pastEntry.id);
  assert.ok(keptTask, 'offener Eintrag aus der Vergangenheit hat weiter eine Aufgabe');
  assert.equal(keptTask.done, false);
  const planTasks = result.tasks.filter((task) => task.planId === 'plan-past');
  assert.equal(planTasks.length, result.plan.entries.length);
  for (const entry of result.plan.entries) {
    assert.ok(planTasks.some((task) => task.planEntryId === entry.id), `Aufgabe für ${entry.date}`);
  }

  const before = buildPlanTopicProgress(result.plan, result.tasks).find(
    (item) => item.topic === 'Ableitungen',
  );
  assert.ok(before.total >= 1);
  assert.equal(before.done, 0);
  const doneTasks = result.tasks.map((task) =>
    task.planEntryId === pastEntry.id ? { ...task, done: true } : task,
  );
  const after = buildPlanTopicProgress(result.plan, doneTasks).find(
    (item) => item.topic === 'Ableitungen',
  );
  assert.equal(after.done, 1);
});

test('Lernen Schritt 2: Fortschritt pro Thema in Zahlen und heutige Einheiten', () => {
  const learning = normalizeLearning({
    subjects: [
      { id: 's1', name: 'Mathematik' },
      { id: 's2', name: 'Deutsch' },
    ],
    plans: [
      {
        id: 'plan-1',
        examId: 'e1',
        subjectId: 's1',
        examDate: '2027-01-12',
        topics: ['Ableitungen', 'Kettenregel', 'Extremstellen'],
        entries: [],
        skipDates: [],
      },
      {
        id: 'plan-2',
        examId: 'e2',
        subjectId: 's2',
        examDate: '2027-02-01',
        topics: ['Erörterung'],
        entries: [],
        skipDates: [],
      },
    ],
  });
  let result = rebuildPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'plan-1',
      examId: 'e1',
      subjectId: 's1',
      examDate: '2027-01-12',
      topics: ['Ableitungen', 'Kettenregel', 'Extremstellen'],
      skipDates: [],
    },
    today: TODAY,
  });
  result = rebuildPlanData({
    learning: result.learning,
    tasks: result.tasks,
    plan: {
      id: 'plan-2',
      examId: 'e2',
      subjectId: 's2',
      examDate: '2027-02-01',
      topics: ['Erörterung'],
      skipDates: [],
    },
    today: TODAY,
  });

  const todayAll = todayPlanEntries({
    learning: result.learning,
    tasks: result.tasks,
    today: TODAY,
  });
  assert.deepEqual(
    todayAll.map((entry) => [entry.subjectName, entry.topic, entry.minutes, entry.done]),
    [
      ['Deutsch', 'Erörterung', 20, false],
      ['Mathematik', 'Ableitungen', 20, false],
    ],
  );
  const todayMath = todayPlanEntries({
    learning: result.learning,
    tasks: result.tasks,
    today: TODAY,
    subjectId: 's1',
  });
  assert.deepEqual(todayMath.map((entry) => entry.topic), ['Ableitungen']);
  assert.equal(todayPlanEntries({ learning: result.learning, tasks: result.tasks, today: '2026-12-21' }).length, 0);

  // Mark today's maths task as done: progress counts per topic in plain numbers.
  const firstTask = result.tasks.find(
    (task) => task.planId === 'plan-1' && task.planEntryId === todayMath[0].id,
  );
  assert.ok(firstTask);
  const doneTasks = result.tasks.map((task) =>
    task.id === firstTask.id ? { ...task, done: true } : task,
  );
  const doneToday = todayPlanEntries({
    learning: result.learning,
    tasks: doneTasks,
    today: TODAY,
    subjectId: 's1',
  });
  assert.equal(doneToday[0].done, true);
  const plan = result.learning.plans.find((entry) => entry.id === 'plan-1');
  const progress = buildPlanTopicProgress(plan, doneTasks.filter((task) => task.planId === 'plan-1'));
  const ableitungen = progress.find((item) => item.topic === 'Ableitungen');
  assert.equal(ableitungen.done, 1);
  assert.ok(ableitungen.total >= 2);
  assert.equal(ableitungen.reviews, 3);
  assert.equal(ableitungen.reviewsDone, 0);
  const kettenregel = progress.find((item) => item.topic === 'Kettenregel');
  assert.equal(kettenregel.done, 0);
  assert.ok(kettenregel.total >= 2);
  assert.equal(progress.length, 3);
});

// ---------------------------------------------------------------------------
// Lernmethoden
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: Empfehlung wählt die passende Methode für heute', () => {
  assert.equal(LEARNING_METHODS.length, 5);
  assert.deepEqual(
    LEARNING_METHODS.map((method) => method.id),
    ['active-recall', 'karteikasten', 'zusammenfassen', 'erklaeren', 'alte-arbeiten'],
  );
  for (const method of LEARNING_METHODS) {
    assert.ok(method.steps.length >= 3);
    assert.ok(method.tip.length > 10);
  }

  const baseLearning = {
    subjects: [{ id: 's1', name: 'Mathematik' }],
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: '2027-01-05' }],
    materials: [{ id: 'm1', title: 'Merkblatt', subjectId: 's1', text: 'Inhalt' }],
    cards: [
      { id: 'c1', front: 'Frage', back: 'Antwort', subjectId: 's1', box: 1, dueDate: TODAY },
    ],
  };
  const stateWith = (learning, tasks = []) => ({ learning, tasks, events: [] });

  // Due wrong questions come first.
  const missedState = stateWith({
    ...baseLearning,
    missedQuestions: [
      {
        id: 'miss1',
        type: 'open',
        topic: 'A',
        prompt: 'Frage?',
        answer: 'Antwort',
        dueDate: TODAY,
        sources: [],
      },
    ],
  });
  const dueMissed = recommendStudyMethod({ state: missedState, today: TODAY });
  assert.equal(dueMissed.tab, 'quiz');
  assert.equal(dueMissed.title, 'Falsche Quizfragen wiederholen');
  assert.equal(dueMissed.actionLabel, 'Zum Quiz');

  // Then open plan tasks for today.
  const planState = stateWith(baseLearning, [
    { id: 't1', title: 'Lernen: Ableitungen', planId: 'p1', dueDate: TODAY, done: false },
  ]);
  const planRec = recommendStudyMethod({ state: planState, today: TODAY });
  assert.equal(planRec.tab, 'plan');
  assert.equal(planRec.title, 'Lernplan für heute');

  // Then due cards.
  const cardRec = recommendStudyMethod({ state: stateWith(baseLearning), today: TODAY });
  assert.equal(cardRec.methodId, 'karteikasten');
  assert.equal(cardRec.tab, 'cards');

  // No due cards: exam soon => mock exam.
  const soonLearning = {
    ...baseLearning,
    cards: [{ id: 'c1', front: 'Frage', back: 'Antwort', subjectId: 's1', box: 3, dueDate: '2027-01-20' }],
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: '2026-12-24' }],
  };
  const mockRec = recommendStudyMethod({ state: stateWith(soonLearning), today: TODAY });
  assert.equal(mockRec.methodId, 'alte-arbeiten');
  assert.equal(mockRec.tab, 'mock');

  // Exam in 8 days => summarize from memory.
  const weekLearning = {
    ...soonLearning,
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: '2026-12-30' }],
  };
  const weekRec = recommendStudyMethod({ state: stateWith(weekLearning), today: TODAY });
  assert.equal(weekRec.methodId, 'zusammenfassen');
  assert.equal(weekRec.tab, 'notes');

  // Nothing due and no exam => explain in own words.
  const quietLearning = {
    ...baseLearning,
    exams: [],
    cards: [{ id: 'c1', front: 'Frage', back: 'Antwort', subjectId: 's1', box: 3, dueDate: '2027-01-20' }],
  };
  const quietRec = recommendStudyMethod({ state: stateWith(quietLearning), today: TODAY });
  assert.equal(quietRec.methodId, 'erklaeren');
  assert.equal(quietRec.tab, 'materials');

  const emptyRec = recommendStudyMethod({ state: { learning: {}, tasks: [], events: [] }, today: TODAY });
  assert.equal(emptyRec.tab, 'subjects');
  assert.equal(emptyRec.title, 'Erster Schritt');
});

// ---------------------------------------------------------------------------
// Fortschritt
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: Fortschritt zählt Karten, Quiz, Zeit und Verlauf ehrlich', () => {
  const learning = normalizeLearning({
    subjects: [
      { id: 's1', name: 'Mathematik' },
      { id: 's2', name: 'Physik' },
    ],
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: '2027-01-05' }],
    cards: [
      { id: 'c1', front: 'F1', back: 'A1', subjectId: 's1', examId: 'e1', box: 1 },
      { id: 'c2', front: 'F2', back: 'A2', subjectId: 's1', examId: 'e1', box: 3 },
      { id: 'c3', front: 'F3', back: 'A3', subjectId: 's1', examId: 'e1', box: 5 },
      { id: 'c4', front: 'F4', back: 'A4', subjectId: '', box: 4 },
    ],
    quizzes: [
      {
        id: 'q1',
        title: 'Quiz 1',
        subjectId: 's1',
        examId: 'e1',
        completedAt: '2026-12-22T10:00:00',
        questions: [
          { type: 'open', prompt: 'F1', answer: 'A1', points: 8, correct: true, earnedPoints: 8 },
          { type: 'open', prompt: 'F2', answer: 'A2', points: 2, correct: false, earnedPoints: 0 },
        ],
      },
      {
        id: 'q2',
        title: 'Quiz 2',
        subjectId: 's1',
        examId: null,
        completedAt: '2026-12-21T10:00:00',
        questions: [
          { type: 'open', prompt: 'F1', answer: 'A1', points: 3, correct: true, earnedPoints: 3 },
          { type: 'open', prompt: 'F2', answer: 'A2', points: 2, correct: false, earnedPoints: 0 },
        ],
      },
    ],
    mockAttempts: [
      {
        id: 'm1',
        title: 'Probe',
        subjectId: 's1',
        examId: 'e1',
        durationMinutes: 45,
        completedAt: '2026-12-22T11:00:00',
        tasks: [
          { id: 'T1', topic: 'Ableitungen', prompt: 'A', points: 6, earnedPoints: 6, answer: 'L' },
          { id: 'T2', topic: 'Kettenregel', prompt: 'B', points: 6, earnedPoints: 2, answer: 'L' },
        ],
      },
    ],
    sessions: [
      {
        id: 'se1',
        subjectId: 's1',
        examId: 'e1',
        focusSeconds: 1500,
        day: '2026-12-21',
        startedAt: '2026-12-21T15:00:00',
        endedAt: '2026-12-21T15:25:00',
      },
      {
        id: 'se2',
        subjectId: 's2',
        focusSeconds: 3600,
        day: '2026-12-22',
        startedAt: '2026-12-22T14:00:00',
        endedAt: '2026-12-22T15:00:00',
      },
    ],
    reviews: [
      {
        id: 'r1',
        cardId: 'c2',
        subjectId: 's1',
        examId: 'e1',
        rating: 'good',
        at: '2026-12-22T10:05:00',
        day: '2026-12-22',
      },
    ],
  });
  const report = buildProgressReport({
    learning,
    exams: learning.exams,
    today: TODAY,
    days: 14,
  });

  assert.deepEqual(report.totals.cards, { total: 4, mastered: 3, pct: 75 });
  assert.equal(report.totals.studySeconds, 5100);
  assert.deepEqual(report.totals.quiz, { count: 2, earned: 11, total: 15, pct: 73 });
  assert.equal(report.totals.mockCount, 1);
  assert.deepEqual(report.totals.mock, { count: 1, earned: 8, total: 12, pct: 67 });
  assert.deepEqual(report.withoutSubject, { total: 1, mastered: 1, pct: 100 });
  assert.equal(formatStudyTime(5100), '1 Std. 25 Min.');
  assert.equal(formatStudyTime(20), '< 1 Min.');
  assert.deepEqual(masteryStats([{ box: 2 }, { box: 3 }]), { total: 2, mastered: 1, pct: 50 });

  const math = report.subjects.find((entry) => entry.subject.id === 's1');
  assert.deepEqual(math.cards, { total: 3, mastered: 2, pct: 67 });
  assert.equal(math.studySeconds, 1500);
  assert.deepEqual(math.quiz, { count: 2, earned: 11, total: 15, pct: 73 });
  assert.equal(math.mockCount, 1);
  const examReport = math.exams[0];
  assert.equal(examReport.exam.id, 'e1');
  assert.deepEqual(examReport.cards, { total: 3, mastered: 2, pct: 67 });
  assert.equal(examReport.studySeconds, 1500);
  assert.deepEqual(examReport.quiz, { count: 1, earned: 8, total: 10, pct: 80 });
  assert.deepEqual(examReport.mock, { count: 1, earned: 8, total: 12, pct: 67 });
  assert.deepEqual(
    examReport.topicsStrong.map((topic) => topic.topic),
    ['Ableitungen'],
  );
  assert.deepEqual(
    examReport.topicsWeak.map((topic) => topic.topic),
    ['Kettenregel'],
  );

  const physics = report.subjects.find((entry) => entry.subject.id === 's2');
  assert.deepEqual(physics.cards, { total: 0, mastered: 0, pct: 0 });
  assert.equal(physics.studySeconds, 3600);
  assert.equal(physics.exams.length, 0);

  assert.equal(report.history.length, 14);
  const todayEntry = report.history[report.history.length - 1];
  assert.equal(todayEntry.date, TODAY);
  assert.equal(todayEntry.focusSeconds, 3600);
  assert.equal(todayEntry.reviews, 1);
  assert.equal(todayEntry.quizzes, 1);
  assert.equal(todayEntry.mocks, 1);
  assert.equal(todayEntry.quiz.pct, 80);

  const yesterday = report.history[report.history.length - 2];
  assert.equal(yesterday.date, '2026-12-21');
  assert.equal(yesterday.focusSeconds, 1500);
  assert.equal(yesterday.reviews, 0);
  assert.equal(yesterday.quizzes, 1);
  assert.equal(yesterday.quiz.pct, 60);

  const oldest = report.history[0];
  assert.equal(oldest.focusSeconds, 0);
  assert.equal(oldest.reviews, 0);
  assert.equal(oldest.quizzes, 0);
  assert.equal(oldest.mocks, 0);
  assert.equal(
    report.history.reduce((sum, day) => sum + day.focusSeconds, 0),
    5100,
  );
});

// ---------------------------------------------------------------------------
// Gemeinsame Quellenwahl für Quiz und Probeklausur
// ---------------------------------------------------------------------------

test('Lernen Schritt 2: Quellenwahl baut Eingaben aus Lernzettel oder Materialien', () => {
  const learning = normalizeLearning({
    subjects: [
      { id: 's1', name: 'Mathematik' },
      { id: 's2', name: 'Leer' },
    ],
    exams: [{ id: 'e1', title: 'Klassenarbeit: Ableitungen', subjectId: 's1', date: '2027-01-05' }],
    materials: [
      { id: 'm1', title: 'Merkblatt', subjectId: 's1', examId: 'e1', text: 'Ableitungen Potenzregel' },
      { id: 'm2', title: 'Ohne Text', subjectId: 's1', text: '' },
      { id: 'm3', title: 'Lang 1', subjectId: 's2', text: 'x'.repeat(20000) },
      { id: 'm4', title: 'Lang 2', subjectId: 's2', text: 'y'.repeat(20000) },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Zettel',
        subjectId: 's1',
        examId: 'e1',
        origin: 'manual',
        sections: [{ heading: 'Regeln', points: [{ text: 'Potenzregel', sourceIds: [] }] }],
      },
    ],
  });
  const state = { learning, events: [] };

  assert.deepEqual(notesWithContent(learning).map((note) => note.id), ['n1']);
  assert.deepEqual(eligibleMaterials(learning, 's1', 'e1').map((material) => material.id), ['m1']);
  assert.equal(defaultMaterialSelection(eligibleMaterials(learning, 's1', '')).has('m1'), true);

  const noteInput = buildGenerationInput({
    state,
    learning,
    mode: 'note',
    note: learning.notes[0],
    subjectId: '',
    examId: '',
    selectedIds: new Set(),
  });
  assert.equal(noteInput.topic, 'Zettel');
  assert.equal(noteInput.subjectName, 'Mathematik');
  assert.equal(noteInput.examTitle, 'Klassenarbeit: Ableitungen');
  assert.equal(noteInput.sources[0].kind, 'note');
  assert.match(noteInput.sources[0].text, /## Regeln/);
  assert.deepEqual(
    buildGenerationInput({
      state,
      learning,
      mode: 'note',
      note: null,
      subjectId: '',
      examId: '',
      selectedIds: new Set(),
    }),
    { error: 'Bitte wähle einen Lernzettel aus.' },
  );

  const materialInput = buildGenerationInput({
    state,
    learning,
    mode: 'materials',
    note: null,
    subjectId: 's1',
    examId: 'e1',
    selectedIds: new Set(['m1']),
  });
  assert.equal(materialInput.topic, 'Klassenarbeit: Ableitungen');
  assert.equal(materialInput.subjectName, 'Mathematik');
  assert.equal(materialInput.examTitle, 'Klassenarbeit: Ableitungen');
  assert.equal(materialInput.sources.length, 1);
  assert.equal(materialInput.sources[0].id, 'm1');
  assert.equal(materialInput.totalChars, 'Ableitungen Potenzregel'.length);

  assert.match(
    buildGenerationInput({
      state,
      learning,
      mode: 'materials',
      note: null,
      subjectId: 's1',
      examId: '',
      selectedIds: new Set(),
    }).error,
    /mindestens ein Material/,
  );
  assert.match(
    buildGenerationInput({
      state,
      learning,
      mode: 'materials',
      note: null,
      subjectId: 's2',
      examId: '',
      selectedIds: new Set(['m3', 'm4']),
    }).error,
    /zu lang/,
  );
});

test('Lernen Schritt 2: erledigte Trainer-Aufgabe hakt den passenden Plan-Eintrag für heute ab', () => {
  const learning = normalizeLearning({
    subjects: [
      { id: 's1', name: 'Mathematik' },
      { id: 's2', name: 'Deutsch' },
    ],
    plans: [
      { id: 'p1', subjectId: 's1', examDate: '2027-01-12', topics: ['Ableitungen'] },
      { id: 'p2', subjectId: 's2', examDate: '2027-01-12', topics: ['Ableitungen'] },
    ],
  });
  const tasks = [
    { id: 't1', planId: 'p1', planEntryId: 'e1', dueDate: TODAY, done: false, subject: 'Mathematik', topic: 'Ableitungen', planKind: 'learn' },
    { id: 't2', planId: 'p1', planEntryId: 'e2', dueDate: TODAY, done: false, subject: 'Mathematik', topic: 'Kettenregel', planKind: 'learn' },
    { id: 't3', planId: 'p1', planEntryId: 'e3', dueDate: '2026-12-23', done: false, subject: 'Mathematik', topic: 'Ableitungen', planKind: 'review' },
    { id: 't4', planId: 'p2', planEntryId: 'e4', dueDate: TODAY, done: false, subject: 'Deutsch', topic: 'Ableitungen', planKind: 'learn' },
  ];
  const now = '2026-12-22T10:00:00.000Z';
  const single = completePlanTasksForTrainer({
    tasks,
    learning,
    subjectId: 's1',
    topic: 'Ableitungen',
    mode: 'single',
    today: TODAY,
    now,
  });
  assert.equal(single.completed, 1);
  assert.equal(single.tasks.find((task) => task.id === 't1').done, true);
  assert.equal(single.tasks.find((task) => task.id === 't1').completedAt, now);
  assert.equal(single.tasks.find((task) => task.id === 't2').done, false);
  assert.equal(single.tasks.find((task) => task.id === 't3').done, false, 'morgen ist noch nicht dran');
  assert.equal(single.tasks.find((task) => task.id === 't4').done, false, 'anderes Fach bleibt offen');

  const full = completePlanTasksForTrainer({
    tasks: single.tasks,
    learning,
    subjectId: 's1',
    mode: 'full',
    today: TODAY,
    now,
  });
  assert.equal(full.completed, 1);
  assert.equal(full.tasks.find((task) => task.id === 't2').done, true);
  assert.equal(full.tasks.find((task) => task.id === 't4').done, false);

  const again = completePlanTasksForTrainer({
    tasks: full.tasks,
    learning,
    subjectId: 's1',
    mode: 'full',
    today: TODAY,
    now,
  });
  assert.equal(again.completed, 0);
});

test('Lernen Schritt 2: ohne Lerninhalte werden keine Themen erfunden', () => {
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Deutsch' }],
    exams: [{ id: 'e1', title: 'Abschlussprüfung Deutsch', subjectId: 's1', date: '2027-01-20' }],
  });
  assert.deepEqual(suggestTopicsForExam(learning, learning.exams[0]), []);
});
