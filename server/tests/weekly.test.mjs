import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLearning } from '../../src/lib/learning.js';
import { buildBackup, describeBackup } from '../../src/lib/backup.js';
import { hasBackupWorthyData } from '../../src/lib/backupStatus.js';
import { prepareImportedState } from '../../src/data/store.js';
import { createEmptyState } from '../../src/data/sampleData.js';
import {
  DAY_CLOSURE_START_HOUR,
  buildDayClosure,
  buildTomorrowPreview,
  buildWeeklyOverview,
  cleanClosureDraft,
  closureHasContent,
  collectActivityDays,
  computeStreak,
  isEveningClosureTime,
  normalizeDayClosures,
} from '../../src/lib/weekly.js';

const TODAY = '2026-12-22';
const localIso = (dateKey, hour = 12, minute = 0) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, hour, minute).toISOString();
};

test('Tagesabschluss: alte oder kaputte Daten werden sicher normalisiert', () => {
  const closures = normalizeDayClosures({
    '2026-12-21': {
      achieved: '  Mathe   fertig ',
      hard: 'Ableitungen',
      tomorrow: 'Vokabeln',
      completedAt: '2026-12-21T19:05:00.000Z',
    },
    '2026-12-20': { achieved: '', hard: '  ', tomorrow: '' },
    '2026-02-30': { achieved: 'Ungültiges Datum' },
    'kein-datum': { achieved: 'Ignorieren' },
    '2026-12-19': { achieved: 'Nur Text', completedAt: 'kein datum' },
  });
  assert.deepEqual(Object.keys(closures), ['2026-12-19', '2026-12-21']);
  assert.equal(closures['2026-12-21'].achieved, 'Mathe fertig');
  assert.equal(closures['2026-12-21'].completedAt, '2026-12-21T19:05:00.000Z');
  assert.equal(closures['2026-12-19'].completedAt, '');
  assert.deepEqual(normalizeDayClosures(null), {});
  assert.deepEqual(normalizeDayClosures([]), {});
});

test('Tagesabschluss: Entwurf, Pflicht und Bearbeiten behalten den ersten Abschluss', () => {
  assert.equal(DAY_CLOSURE_START_HOUR, 18);
  assert.equal(isEveningClosureTime(new Date(2026, 11, 22, 17, 59)), false);
  assert.equal(isEveningClosureTime(new Date(2026, 11, 22, 18, 0)), true);
  assert.equal(isEveningClosureTime(new Date(2026, 11, 22, 23, 30)), true);
  assert.deepEqual(cleanClosureDraft({ achieved: '  a  b ', hard: 'x', tomorrow: null }), {
    achieved: 'a b',
    hard: 'x',
    tomorrow: '',
  });
  assert.equal(closureHasContent({ achieved: '   ', hard: '', tomorrow: '\n' }), false);
  assert.equal(closureHasContent({ tomorrow: 'Mathe' }), true);
  assert.equal(buildDayClosure({ achieved: ' ', hard: '' }), null);

  const first = buildDayClosure(
    { achieved: 'Aufgabe fertig', hard: '', tomorrow: 'Mehr Mathe' },
    { now: new Date(2026, 11, 22, 19, 0) },
  );
  assert.equal(first.achieved, 'Aufgabe fertig');
  assert.equal(first.completedAt, new Date(2026, 11, 22, 19, 0).toISOString());
  const edited = buildDayClosure(
    { achieved: 'Aufgabe fertig', hard: 'war schwer', tomorrow: '' },
    { now: new Date(2026, 11, 22, 20, 0), previous: first },
  );
  assert.equal(edited.hard, 'war schwer');
  assert.equal(edited.completedAt, first.completedAt);
});

test('Aktivität: Aufgaben, Lernen und Tagesabschluss werden ehrlich pro Tag gezählt', () => {
  const state = createEmptyState(new Date(2026, 11, 22, 10));
  state.tasks = [
    {
      id: 't1',
      title: 'Mathe-Blatt',
      dueDate: '2026-12-22',
      done: true,
      completedAt: localIso('2026-12-22', 9),
    },
    {
      id: 't2',
      title: 'Aufgabe gestern',
      dueDate: '2026-12-21',
      done: true,
      completedAt: localIso('2026-12-21', 16),
    },
    {
      id: 't3',
      title: 'Noch offen',
      dueDate: '2026-12-22',
      done: false,
      completedAt: null,
    },
  ];
  state.learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    sessions: [
      { id: 'se1', day: '2026-12-22', focusSeconds: 1500, startedAt: localIso('2026-12-22', 16) },
      { id: 'se2', day: '2026-12-21', focusSeconds: 600, startedAt: localIso('2026-12-21', 17) },
    ],
    reviews: [{ id: 'r1', cardId: 'c1', rating: 'good', day: '2026-12-22', at: localIso('2026-12-22', 16) }],
    quizzes: [
      {
        id: 'q1',
        title: 'Quiz',
        completedAt: localIso('2026-12-22', 17),
        questions: [
          {
            id: 'qa',
            type: 'open',
            prompt: 'Frage?',
            answer: 'Antwort',
            points: 2,
            correct: true,
          },
        ],
      },
    ],
    mockAttempts: [
      {
        id: 'm1',
        title: 'Probe',
        completedAt: localIso('2026-12-20', 15),
        tasks: [
          {
            id: 'T1',
            topic: 'A',
            prompt: 'Aufgabe?',
            answer: 'Lösung',
            points: 2,
            earnedPoints: 1,
          },
        ],
      },
    ],
    trainerAttempts: [
      {
        id: 'ta1',
        subjectId: 's1',
        topic: 'Thema',
        prompt: 'Aufgabe?',
        points: 5,
        earnedPoints: 4,
        completedAt: localIso('2026-12-22', 16),
        createdAt: localIso('2026-12-22', 16),
      },
    ],
  });
  state.dayClosures = normalizeDayClosures({
    '2026-12-22': { achieved: 'Alles geschafft', hard: '', tomorrow: '' },
  });

  const days = collectActivityDays(state);
  const today = days.get('2026-12-22');
  assert.equal(today.tasksDone, 1);
  assert.deepEqual(today.taskTitles, ['Mathe-Blatt']);
  assert.equal(today.focusSeconds, 1500);
  assert.equal(today.reviews, 1);
  assert.equal(today.quizzes, 1);
  assert.equal(today.trainerAttempts, 1);
  assert.equal(today.mockAttempts, 0);
  assert.equal(today.active, true);
  assert.equal(today.closure.achieved, 'Alles geschafft');

  const yesterday = days.get('2026-12-21');
  assert.equal(yesterday.tasksDone, 1);
  assert.equal(yesterday.focusSeconds, 600);
  assert.equal(days.get('2026-12-20').mockAttempts, 1);
  assert.equal(days.has('2026-12-19'), false);

  // A day with only a day closure has an entry but does not count as "erledigt" for the streak.
  const closureOnly = collectActivityDays({
    dayClosures: { '2026-12-18': { achieved: 'Kurz notiert' } },
  }).get('2026-12-18');
  assert.equal(closureOnly.active, false);
  assert.equal(closureOnly.hasEntry, true);
});

test('Serie: läuft über gestern weiter, reißt nach einem leeren Tag und ohne Druck', () => {
  const makeDays = (activeDates) => {
    const map = new Map();
    for (const date of activeDates) {
      map.set(date, {
        date,
        tasksDone: 1,
        reviews: 0,
        quizzes: 0,
        mockAttempts: 0,
        trainerAttempts: 0,
        active: true,
      });
    }
    return map;
  };

  const empty = computeStreak(makeDays([]), TODAY);
  assert.equal(empty.current, 0);
  assert.equal(empty.broken, false);
  assert.equal(empty.endedDays, 0);

  const current = computeStreak(makeDays(['2026-12-20', '2026-12-21', TODAY]), TODAY);
  assert.equal(current.current, 3);
  assert.equal(current.todayActive, true);
  assert.equal(current.broken, false);

  const stillAlive = computeStreak(makeDays(['2026-12-20', '2026-12-21']), TODAY);
  assert.equal(stillAlive.current, 2);
  assert.equal(stillAlive.todayActive, false);
  assert.equal(stillAlive.broken, false);

  const broken = computeStreak(
    makeDays(['2026-12-17', '2026-12-18', '2026-12-19']),
    TODAY,
  );
  assert.equal(broken.current, 0);
  assert.equal(broken.broken, true);
  assert.equal(broken.endedDays, 3);
  assert.equal(broken.gapDays, 3);

  const oneDay = computeStreak(makeDays(['2026-12-19']), TODAY);
  assert.equal(oneDay.current, 0);
  assert.equal(oneDay.broken, false);
  assert.equal(oneDay.endedDays, 0);
});

test('Wochenübersicht: sieben Tage, ehrliche Summen und der leere Grenzfall', () => {
  const empty = buildWeeklyOverview(createEmptyState(new Date(2026, 11, 22, 10)), TODAY);
  assert.equal(empty.days.length, 7);
  assert.equal(empty.days[0].date, '2026-12-16');
  assert.equal(empty.days[6].date, TODAY);
  assert.equal(empty.hasAnyEntry, false);
  assert.equal(empty.maxFocusSeconds, 0);
  assert.equal(empty.totals.tasksDone, 0);
  assert.equal(empty.totals.focusSeconds, 0);
  assert.equal(empty.totals.closures, 0);
  assert.equal(empty.streak.current, 0);
  assert.equal(empty.days.every((day) => day.focusSeconds === 0), true);
  assert.equal(empty.days.every((day) => day.closure === null), true);

  const state = createEmptyState(new Date(2026, 11, 22, 10));
  state.tasks = [
    { id: 't1', title: 'A', dueDate: TODAY, done: true, completedAt: localIso(TODAY, 9) },
    { id: 't2', title: 'B', dueDate: TODAY, done: true, completedAt: localIso(TODAY, 10) },
    { id: 't3', title: 'C', dueDate: '2026-12-21', done: true, completedAt: localIso('2026-12-21', 10) },
    { id: 't4', title: 'Alt', dueDate: '2026-12-10', done: true, completedAt: localIso('2026-12-10', 10) },
  ];
  state.learning = normalizeLearning({
    sessions: [
      { id: 's1', day: TODAY, focusSeconds: 1800, startedAt: localIso(TODAY, 16) },
      { id: 's2', day: '2026-12-21', focusSeconds: 900, startedAt: localIso('2026-12-21', 16) },
      { id: 's3', day: '2026-12-10', focusSeconds: 1200, startedAt: localIso('2026-12-10', 16) },
    ],
    reviews: [
      { id: 'r1', cardId: 'c1', rating: 'good', day: TODAY, at: localIso(TODAY, 16) },
      { id: 'r2', cardId: 'c2', rating: 'good', day: TODAY, at: localIso(TODAY, 16) },
    ],
    quizzes: [
      {
        id: 'q1',
        title: 'Quiz',
        completedAt: localIso(TODAY, 17),
        questions: [
          {
            id: 'qa',
            type: 'open',
            prompt: 'Frage?',
            answer: 'Antwort',
            points: 2,
            correct: true,
          },
        ],
      },
    ],
  });
  state.dayClosures = normalizeDayClosures({
    [TODAY]: { achieved: 'Mathe und Karten', hard: 'Ableitungen', tomorrow: 'Vokabeln' },
    '2026-12-21': { achieved: 'Nur eine Aufgabe', hard: '', tomorrow: '' },
    '2026-12-10': { achieved: 'Alter Eintrag', hard: '', tomorrow: '' },
  });

  const week = buildWeeklyOverview(state, TODAY);
  assert.equal(week.hasAnyEntry, true);
  assert.equal(week.days.length, 7);
  assert.equal(week.totals.tasksDone, 3);
  assert.equal(week.totals.focusSeconds, 2700);
  assert.equal(week.totals.reviews, 2);
  assert.equal(week.totals.quizzes, 1);
  assert.equal(week.totals.closures, 2);
  assert.equal(week.maxFocusSeconds, 1800);
  assert.equal(week.days.find((day) => day.date === TODAY).tasksDone, 2);
  assert.equal(week.days.find((day) => day.date === TODAY).closure.achieved, 'Mathe und Karten');
  assert.equal(week.streak.current, 2);
  // The old entry from 2026-12-10 counts in total history (streak) but not in the seven-day totals.
  assert.equal(week.streak.lastActiveDate, TODAY);
  assert.equal(week.days.some((day) => day.date === '2026-12-10'), false);
});

test('Morgen-Vorschau: offene Aufgaben bis morgen, Termine, Lernen und nächste Prüfung', () => {
  const state = createEmptyState(new Date(2026, 11, 22, 10));
  state.learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    exams: [{ id: 'e1', title: 'Abschlussprüfung', subjectId: 's1', date: '2027-01-20' }],
    cards: [{ id: 'c1', front: 'Frage', back: 'Antwort', box: 1, dueDate: '2026-12-23' }],
  });
  state.tasks = [
    { id: 't1', title: 'Morgen-Aufgabe', dueDate: '2026-12-23', done: false },
    { id: 't2', title: 'Offen von heute', dueDate: '2026-12-22', done: false },
    { id: 't3', title: 'Später', dueDate: '2026-12-24', done: false },
    { id: 't4', title: 'Schon fertig', dueDate: '2026-12-23', done: true },
  ];
  state.events = [
    { id: 'ev1', title: 'Fußball', date: '2026-12-23', start: '17:00' },
    { id: 'ev2', title: 'Anderer Tag', date: '2026-12-24', start: '10:00' },
  ];
  const preview = buildTomorrowPreview(state, TODAY);
  assert.equal(preview.date, '2026-12-23');
  assert.equal(preview.openTaskCount, 2);
  assert.deepEqual(preview.openTasks, ['Offen von heute', 'Morgen-Aufgabe']);
  assert.equal(preview.eventCount, 1);
  assert.equal(preview.events[0].title, 'Fußball');
  assert.equal(preview.learningDetails.some((line) => /Karte/.test(line)), true);
  assert.equal(preview.nextExamTitle, 'Abschlussprüfung Mathematik');
  assert.equal(preview.examLabel, 'Abschlussprüfung Mathematik · in 28 Tagen');
  assert.equal(preview.hasTomorrow, true);

  const quiet = buildTomorrowPreview(createEmptyState(new Date(2026, 11, 22, 10)), TODAY);
  assert.equal(quiet.hasTomorrow, false);
  assert.equal(quiet.openTaskCount, 0);
  assert.equal(quiet.eventCount, 0);
  assert.equal(quiet.examLabel, '');
});

test('Tagesabschluss: alte Profile bekommen dayClosures, Sicherung enthält und beschreibt sie', () => {
  const old = createEmptyState(new Date(2026, 11, 22, 10));
  delete old.dayClosures;
  const prepared = prepareImportedState(old);
  assert.deepEqual(prepared.dayClosures, {});

  const withClosure = createEmptyState(new Date(2026, 11, 22, 10));
  withClosure.dayClosures = { [TODAY]: { achieved: 'Etwas geschafft', hard: '', tomorrow: '' } };
  const imported = prepareImportedState({
    ...withClosure,
    dayClosures: { ...withClosure.dayClosures, '2026-12-21': { tomorrow: 'Mehr' } },
  });
  assert.equal(imported.dayClosures[TODAY].achieved, 'Etwas geschafft');
  assert.equal(imported.dayClosures['2026-12-21'].tomorrow, 'Mehr');

  const emptyState = createEmptyState(new Date(2026, 11, 22, 10));
  assert.equal(hasBackupWorthyData(emptyState), false);
  emptyState.dayClosures = { [TODAY]: { achieved: 'Nur Tagesabschluss' } };
  assert.equal(hasBackupWorthyData(emptyState), true);

  const storage = {
    getItem: (key) => (key === 'tagesklar.store.v1' ? JSON.stringify(withClosure) : null),
  };
  const backup = buildBackup({ storage, now: new Date(2026, 11, 22, 20) });
  assert.equal(backup.data.store.dayClosures[TODAY].achieved, 'Etwas geschafft');
  const info = describeBackup(backup);
  assert.equal(info.counts.dayClosures, 1);
});

test('Wochenübersicht: Summen runden wie die Tagesanzeige', () => {
  const state = createEmptyState(new Date(2026, 11, 22, 10));
  state.learning = normalizeLearning({
    sessions: [
      { id: 's1', day: TODAY, focusSeconds: 90, startedAt: localIso(TODAY, 16) },
      { id: 's2', day: '2026-12-21', focusSeconds: 90, startedAt: localIso('2026-12-21', 16) },
    ],
  });
  const week = buildWeeklyOverview(state, TODAY);
  assert.equal(week.totals.focusSeconds, 180);
  assert.equal(week.totals.focusDisplaySeconds, 240);
  assert.equal(week.days.find((day) => day.date === TODAY).focusSeconds, 90);
});
