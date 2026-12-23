import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const week = await import(url('app/src/weekAhead.js'));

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
});
