import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const week = await import(url('app/src/weekAhead.js'));
const planLib = await import(url('app/src/studyPlan.js'));

const NOW = '2026-12-23T08:00:00.000Z';
const TODAY = '2026-12-23';

function topic(id, subjectId, title, status = 'unsure') {
  return { id, subjectId, title, source: 'manual', status, createdAt: NOW, updatedAt: NOW };
}

function makeState(overrides = {}) {
  return {
    learning: {
      subjects: [
        { id: 's-math', name: 'Mathematik', color: 'blue' },
        { id: 's-en', name: 'Englisch', color: 'violet' },
      ],
      exams: [
        { id: 'exam-1', title: 'Klassenarbeit Algebra', subjectId: 's-math', date: '2026-12-24', type: 'klassenarbeit' },
        { id: 'exam-past', title: 'Alte Arbeit', subjectId: 's-math', date: '2026-12-22', type: 'klassenarbeit' },
        { id: 'exam-far', title: 'Weit weg', subjectId: 's-math', date: '2027-01-05', type: 'klassenarbeit' },
      ],
      trainerTopics: [
        topic('t-quad', 's-math', 'Quadratische Funktionen', 'cannot'),
        topic('t-lin', 's-math', 'Lineare Funktionen', 'safe'),
        topic('t-pyth', 's-math', 'Satz des Pythagoras', 'unsure'),
        topic('t-de', 's-en', 'Gedichtanalyse', 'unsure'),
      ],
      ...overrides.learning,
    },
    events: overrides.events ?? [
      {
        id: 'ev-1',
        source: 'webuntis',
        externalId: 'webuntis:exam:99',
        title: 'Mathematik-Test',
        date: '2026-12-26',
        note: '',
      },
      {
        id: 'ev-2',
        source: 'webuntis',
        externalId: 'webuntis:exam:99',
        title: 'Mathematik-Test',
        date: '2026-12-26',
        note: '',
      },
    ],
    tasks: overrides.tasks ?? [
      { id: 'task-1', title: 'Mathe-Buch S. 42', dueDate: '2026-12-23', done: false, priority: 'normal' },
      { id: 'task-2', title: 'Mathe-Buch S. 42', dueDate: '2026-12-23', done: false, priority: 'normal' },
      { id: 'task-done', title: 'Schon fertig', dueDate: '2026-12-23', done: true, priority: 'normal' },
      { id: 'task-far', title: 'Später', dueDate: '2027-01-10', done: false, priority: 'normal' },
      { id: 'task-overdue', title: 'Alte Aufgabe', dueDate: '2026-12-20', done: false, priority: 'high' },
      {
        id: 'task-plan-dup',
        title: 'Lernen: Quadratische Funktionen',
        dueDate: '2026-12-24',
        done: false,
        planId: 'p1',
        planEntryId: 'e1',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        topic: 'Quadratische Funktionen',
      },
      {
        id: 'task-plan-other',
        title: 'Lernen: Lineare Funktionen',
        dueDate: '2026-12-27',
        done: false,
        planId: 'p1',
        planEntryId: 'e2',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        topic: 'Lineare Funktionen',
      },
      { id: 'task-exam-dup', title: 'Klassenarbeit Algebra', dueDate: '2026-12-24', done: false, subjectId: 's-math' },
    ],
  };
}

test('Was steht diese Woche an: Prüfungen, offene Themen und Aufgaben ohne Doppelungen', () => {
  const built = week.buildWeekAhead(makeState(), TODAY);
  assert.equal(built.weekStart, '2026-12-23');
  assert.equal(built.weekEnd, '2026-12-29');
  assert.equal(built.empty, false);

  // Exams: local upcoming + webuntis event (duplicate event shown once); past/far excluded.
  assert.deepEqual(built.exams.map((exam) => exam.title).sort(), ['Klassenarbeit Algebra', 'Mathematik-Test']);
  assert.equal(built.exams.find((exam) => exam.title === 'Klassenarbeit Algebra').daysUntil, 1);
  assert.equal(built.exams.some((exam) => exam.date < TODAY || exam.date > built.weekEnd), false);

  // Open topics: only weak ones, unique, cannot before unsure.
  assert.deepEqual(
    built.topics.map((entry) => [entry.title, entry.status]),
    [
      ['Quadratische Funktionen', 'cannot'],
      ['Satz des Pythagoras', 'unsure'],
      ['Gedichtanalyse', 'unsure'],
    ],
  );
  assert.equal(built.topics[0].hasExamThisWeek, true);
  assert.equal(built.topics.some((entry) => entry.title === 'Lineare Funktionen'), false);

  // Tasks: duplicates by id/content removed, done/far excluded, overdue included.
  assert.deepEqual(
    built.tasks.map((task) => task.id),
    ['task-overdue', 'task-1', 'task-plan-other'],
  );
  assert.equal(built.tasks[0].overdue, true);
  assert.equal(built.tasks[1].title, 'Mathe-Buch S. 42');
  // A study-plan task for an open weak topic is not shown twice.
  assert.equal(built.tasks.some((task) => task.id === 'task-plan-dup'), false);
  // A task duplicating an exam title/subject/date is not shown twice.
  assert.equal(built.tasks.some((task) => task.id === 'task-exam-dup'), false);
  assert.equal(built.skippedPlanTopicDuplicates, 1);

  assert.deepEqual(built.counts, { exams: 2, topics: 3, tasks: 3 });
  assert.equal(built.summary, 'Diese Woche: 2 Prüfungen, 3 offene Themen und 3 Aufgaben.');
  assert.equal(built.total, 8);
});

test('Was steht diese Woche an: leere Woche und Schalter für Lernteil/Aufgaben', () => {
  const empty = week.buildWeekAhead({}, TODAY);
  assert.equal(empty.empty, true);
  assert.equal(empty.total, 0);
  assert.equal(empty.summary, 'Diese Woche steht nichts Offenes an.');
  assert.deepEqual(empty.exams, []);
  assert.deepEqual(empty.topics, []);
  assert.deepEqual(empty.tasks, []);

  const state = makeState();
  const onlyTasks = week.buildWeekAhead(state, TODAY, { showLearning: false, showTasks: true });
  assert.equal(onlyTasks.exams.length, 0);
  assert.equal(onlyTasks.topics.length, 0);
  // Without the learning module, exam/topic duplicates are not filtered and
  // the study-plan tasks remain visible as normal tasks.
  assert.equal(onlyTasks.tasks.length, 5);

  const onlyLearning = week.buildWeekAhead(state, TODAY, { showLearning: true, showTasks: false });
  assert.equal(onlyLearning.exams.length, 2);
  assert.equal(onlyLearning.topics.length, 3);
  assert.equal(onlyLearning.tasks.length, 0);

  const ignored = week.buildWeekAhead(state, TODAY, { showLearning: false, showTasks: false });
  assert.equal(ignored.empty, true);
});

test('Was steht diese Woche an: Duplikate bei Themen und Aufgaben werden zusammengeführt', () => {
  const state = makeState({
    learning: {
      trainerTopics: [
        topic('a1', 's-math', 'Quadratische Funktionen', 'cannot'),
        topic('a2', 's-math', 'quadratische   funktionen', 'unsure'),
      ],
    },
    events: [],
    tasks: [
      { id: 'same-id', title: 'Gleiche Aufgabe', dueDate: '2026-12-24', done: false },
      { id: 'same-id', title: 'Gleiche Aufgabe', dueDate: '2026-12-24', done: false },
      { id: 't-plan', title: 'Lernen: Quadratische Funktionen', dueDate: '2026-12-25', done: false, planId: 'p', source: 'study-plan', subjectId: 's-math', topic: 'quadratische funktionen' },
    ],
  });
  const built = week.buildWeekAhead(state, TODAY);
  assert.equal(built.topics.length, 1);
  assert.equal(built.topics[0].title, 'Quadratische Funktionen');
  assert.equal(built.tasks.length, 1);
  assert.equal(built.tasks[0].title, 'Gleiche Aufgabe');
  assert.equal(built.tasks[0].id, 'same-id');
  assert.equal(built.topics[0].planTask.id, 't-plan');
  assert.equal(built.topics[0].planTask.topic, 'quadratische funktionen');
});

test('Was steht diese Woche an: Empfehlungen werden eingemischt, Plan-Aufgaben wandern an ihr Thema, später Prüfungstermin bleibt sichtbar', () => {
  const state = makeState({
    learning: {
      trainerTopics: [topic('t-quad', 's-math', 'Quadratische Funktionen', 'unsure')],
      plans: [
        {
          id: 'p1',
          subjectId: 's-math',
          examId: 'exam-1',
          examDate: '2026-12-24',
          topics: ['Quadratische Funktionen'],
          entries: [],
        },
      ],
    },
    events: [],
    tasks: [
      {
        id: 'plan-dup',
        title: 'Lernen: Quadratische Funktionen',
        dueDate: '2026-12-23',
        done: false,
        planId: 'p1',
        planEntryId: 'entry-1',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        subject: 'Mathematik',
        topic: 'Quadratische Funktionen',
        minutes: 20,
      },
      {
        id: 'plan-dup-review',
        title: 'Wiederholen: Quadratische Funktionen',
        dueDate: '2026-12-25',
        done: false,
        planId: 'p1',
        planEntryId: 'entry-review',
        source: 'study-plan',
        planKind: 'review',
        subjectId: 's-math',
        subject: 'Mathematik',
        topic: 'Quadratische Funktionen',
        minutes: 15,
        step: 1,
      },
      {
        id: 'plan-other',
        title: 'Lernen: Satz des Pythagoras',
        dueDate: '2026-12-24',
        done: false,
        planId: 'p1',
        planEntryId: 'entry-2',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        subject: 'Mathematik',
        topic: 'Satz des Pythagoras',
        minutes: 20,
      },
      {
        id: 'regular',
        title: 'Atlas lesen',
        dueDate: '2026-12-24',
        done: false,
        priority: 'normal',
      },
    ],
  });
  const recommendations = [
    {
      key: 's-math|Quadratische Funktionen',
      subjectId: 's-math',
      subjectName: 'Mathematik',
      topic: 'Quadratische Funktionen',
      reason: 'größter Abstand',
      status: 'unsure',
      statusLabel: 'Unsicher',
    },
    {
      key: 's-en|Gedichtanalyse',
      subjectId: 's-en',
      subjectName: 'Englisch',
      topic: 'Gedichtanalyse',
      reason: 'größter Abstand',
      status: 'cannot',
      statusLabel: 'Unsicher',
    },
  ];
  const built = week.buildWeekAhead(state, TODAY, { recommendations });
  assert.equal(built.topics.length, 2, 'Empfehlung darf kein Thema doppeln.');
  const quad = built.topics.find((entry) => entry.title === 'Quadratische Funktionen');
  assert.equal(quad.recommendation.topic, 'Quadratische Funktionen');
  assert.equal(quad.planTask.id, 'plan-dup');
  assert.equal(quad.planTask.minutes, 20);
  // Canonical handoff shape for "Jetzt üben": both ids and the entry kind.
  assert.equal(quad.planTask.entryId, 'entry-1');
  assert.equal(quad.planTask.planEntryId, 'entry-1');
  assert.equal(quad.planTask.kind, 'learn');
  // Every due plan unit for the same topic stays reachable, not only the first.
  assert.deepEqual(quad.planTasks.map((task) => task.id), ['plan-dup', 'plan-dup-review']);
  assert.equal(quad.planTasks[1].kind, 'review');
  assert.equal(quad.planTasks[1].entryId, 'entry-review');
  assert.equal(built.tasks.some((task) => task.id === 'plan-dup-review'), false);

  const completed = planLib.completeStudyPlanEntry({
    learning: state.learning,
    tasks: state.tasks,
    planId: quad.planTask.planId,
    entryId: quad.planTask.entryId,
  });
  assert.equal(completed.completed, true);
  assert.equal(completed.tasks.find((task) => task.id === 'plan-dup').done, true);
  const poem = built.topics.find((entry) => entry.title === 'Gedichtanalyse');
  assert.equal(poem.recommended, true);
  assert.equal(poem.recommended === true && poem.subjectName, 'Englisch');

  assert.equal(built.tasks.some((task) => task.id === 'plan-dup'), false);
  assert.equal(built.tasks.some((task) => task.id === 'plan-other'), true);
  assert.equal(built.tasks.some((task) => task.id === 'regular'), true);
  assert.equal(built.laterExam.title, 'Weit weg');
  assert.equal(built.laterExam.daysUntil, 13);
  assert.equal(built.counts.topics, 2);

  const withoutRecommendations = week.buildWeekAhead(state, TODAY);
  assert.equal(withoutRecommendations.topics.length, 1);
  assert.equal(withoutRecommendations.topics[0].recommendation, null);
  assert.equal(withoutRecommendations.topics[0].planTask.id, 'plan-dup');
});
