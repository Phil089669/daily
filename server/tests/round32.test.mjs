import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildExerciseBank } from '../../app/src/uebungen.js';
import { addDays } from '../../src/lib/dates.js';
import { examGradeForPercent, EXAM_STRONG_PCT } from '../../app/src/pruefung.js';
import {
  DAILY_PLAN_MAX_MINUTES,
  DAILY_PLAN_MAX_TASKS,
  DAILY_PLAN_MINUTES_PER_TASK,
  DAILY_PLAN_STORAGE_KEY,
  buildDailyPlan,
  clearDailyPlan,
  dailyPlanExamOptions,
  emptyDailyPlanSettings,
  loadDailyPlan,
  markDailyPlanDayDone,
  normalizeDailyPlanSettings,
  saveDailyPlan,
  saveDailyPlanSettings,
} from '../../app/src/lernplan.js';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(readSource(file));

const files = ['mathematik.json', 'deutsch.json', 'englisch.json'];
const rawBank = files.flatMap((file) => readJson(`src/data/uebungen/${file}`));
const bank = buildExerciseBank(rawBank);

const TODAY = '2026-12-25';
const EXAM_10 = '2027-01-04';
const EXAM_12 = '2027-01-06';
const SETTINGS_MATH_9_10 = {
  examDate: EXAM_10,
  examId: '',
  examLabel: '',
  subjects: ['mathematik'],
  klasse: 9,
  done: {},
};
const SETTINGS_MATH_9_12 = { ...SETTINGS_MATH_9_10, examDate: EXAM_12 };
const SETTINGS_DEUTSCH_9_12 = {
  ...SETTINGS_MATH_9_12,
  subjects: ['deutsch'],
};

function memoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function topicsFor(subjectKey, klasse) {
  return [...new Set(bank.filter((item) => item.fachKey === subjectKey && item.klasse === klasse).map((item) => item.thema))];
}

function topicItems(subjectKey, klasse, thema) {
  return bank.filter((item) => item.fachKey === subjectKey && item.klasse === klasse && item.thema === thema);
}

let attemptCounter = 0;
function makeAttempt({
  subjectId = 'bank-mathematik',
  subjectName = 'Mathematik',
  title = 'Übungsbestand Mathematik',
  topic = '',
  prompt = '',
  correct = true,
  points = 1,
  earnedPoints,
  runId = 'run-default',
  completedAt = '2026-12-24T10:00:00.000Z',
  id,
} = {}) {
  attemptCounter += 1;
  const key = id || `r32-attempt-${attemptCounter}`;
  return {
    id: key,
    runId,
    subjectId,
    subjectName,
    title,
    topic,
    prompt: prompt || `Aufgabe ${key}`,
    points,
    earnedPoints: earnedPoints === undefined ? (correct ? points : 0) : earnedPoints,
    completedAt,
    createdAt: completedAt,
  };
}

function runAttempts(runId, thema, subjectKey, klasse, outcome) {
  const items = topicItems(subjectKey, klasse, thema);
  const subjectName = { mathematik: 'Mathematik', deutsch: 'Deutsch', englisch: 'Englisch' }[subjectKey];
  return items.slice(0, outcome.length).map((item, index) =>
    makeAttempt({
      subjectId: `bank-${subjectKey}`,
      subjectName,
      title: `Übungsbestand ${subjectName}`,
      topic: thema,
      prompt: item.frage,
      correct: Boolean(outcome[index]),
      runId,
      completedAt: '2026-12-24T11:00:00.000Z',
      id: `${runId}-${index}`,
    }),
  );
}

function simulationAttempts(runId, subjectKey, correctCount, completedAt, total = 10) {
  const subjectName = { mathematik: 'Mathematik', deutsch: 'Deutsch', englisch: 'Englisch' }[subjectKey];
  const items = bank.filter((item) => item.fachKey === subjectKey).slice(0, total);
  return items.map((item, index) =>
    makeAttempt({
      subjectId: `bank-${subjectKey}`,
      subjectName,
      title: `Prüfungssimulation ${subjectName}`,
      topic: item.thema,
      prompt: item.frage,
      correct: index < correctCount,
      runId,
      completedAt,
      id: `${runId}-${index}`,
    }),
  );
}

function openEntries(plan) {
  return plan.days.flatMap((day, dayIndex) =>
    day.status === 'open' ? day.entries.map((entry) => ({ ...entry, dayIndex, date: day.date })) : [],
  );
}

function build(settings, extra = {}) {
  return buildDailyPlan({
    bank,
    today: TODAY,
    settings,
    learning: { trainerAttempts: [], trainerReviews: [] },
    mistakeBook: { entries: [], processed: [] },
    ...extra,
  });
}

test('R32: Tagesplan verteilt Themen auf die Tage bis zur Prüfung, höchstens 30 Minuten pro Tag', () => {
  const plan = build(SETTINGS_MATH_9_10);
  assert.equal(plan.status, 'ok');
  assert.equal(plan.daysLeft, 10);
  assert.equal(plan.days.length, 10);
  assert.equal(plan.examDate, EXAM_10);

  const expectedDates = Array.from({ length: 10 }, (_, index) => addDays(TODAY, index));
  assert.deepEqual(plan.days.map((day) => day.date), expectedDates);

  for (const day of plan.days) {
    assert.ok(day.minutes <= DAILY_PLAN_MAX_MINUTES, `${day.date} hat ${day.minutes} Minuten.`);
    assert.ok(day.tasks.length <= DAILY_PLAN_MAX_TASKS, `${day.date} hat ${day.tasks.length} Aufgaben.`);
    if (day.status === 'open') {
      assert.equal(day.tasks.length, day.entries.reduce((sum, entry) => sum + entry.count, 0));
      assert.equal(day.minutes, day.entries.reduce((sum, entry) => sum + entry.minutes, 0));
      assert.equal(day.minutes, day.tasks.length * DAILY_PLAN_MINUTES_PER_TASK);
      assert.ok(day.entries.length > 0);
      assert.equal(day.entries.every((entry) => entry.fach === 'Mathematik'), true);
    }
    if (day.status === 'pause') {
      assert.equal(day.entries.length, 0);
      assert.equal(day.tasks.length, 0);
      assert.equal(day.minutes, 0);
    }
  }

  const allTaskIds = plan.days.flatMap((day) => day.taskIds);
  assert.equal(new Set(allTaskIds).size, allTaskIds.length, 'Aufgaben dürfen nicht doppelt geplant werden.');
  assert.equal(plan.totalTasks, allTaskIds.length);
  assert.equal(plan.totalTasks > 0, true);
  assert.equal(plan.totalMinutes, plan.totalTasks * DAILY_PLAN_MINUTES_PER_TASK);
  assert.ok(plan.totalMinutes <= plan.days.length * DAILY_PLAN_MAX_MINUTES);

  const math9Ids = new Set(bank.filter((item) => item.fachKey === 'mathematik' && item.klasse === 9).map((item) => item.id));
  assert.ok(allTaskIds.every((id) => math9Ids.has(id)), 'Nur Aufgaben der gewählten Fächer und Klasse planen.');
  const topics = new Set(plan.topics.map((topic) => topic.thema));
  assert.equal(topics.has('Trigonometrie'), false, 'Themen der falschen Klasse dürfen nicht im Plan stehen.');

  // Forced break after three learning days, and never two entries of the same topic on one day.
  assert.equal(plan.days[3].status, 'pause');
  assert.equal(plan.days[7].status, 'pause');
  for (const day of plan.days) {
    if (day.status !== 'open') continue;
    const keys = day.entries.map((entry) => `${entry.subjectKey}|${entry.thema}`);
    assert.equal(new Set(keys).size, keys.length);
  }

  const finalDay = plan.days[plan.days.length - 1];
  assert.equal(finalDay.date, addDays(EXAM_10, -1));
  assert.equal(finalDay.isFinal, true);
  assert.equal(finalDay.reviewOnly, true);
  assert.ok(finalDay.entries.every((entry) => entry.kind !== 'new'), 'Am Tag vor der Prüfung keine neuen Themen.');
  assert.ok(plan.days.some((day) => day.status === 'pause'));

  const again = build(SETTINGS_MATH_9_10);
  assert.deepEqual(
    again.days.map((day) => [day.date, day.status, day.entries.map((entry) => [entry.thema, entry.kind, entry.count])]),
    plan.days.map((day) => [day.date, day.status, day.entries.map((entry) => [entry.thema, entry.kind, entry.count])]),
    'Der Plan ist bei gleichen Daten stabil.',
  );
});

test('R32: Schwache Themen kommen zuerst und öfter, starke später nur zur Wiederholung', () => {
  const [weakTopic, strongTopic, otherStrongTopic] = topicsFor('mathematik', 9);
  const attempts = [
    ...runAttempts('weak-run', weakTopic, 'mathematik', 9, [true, false, false]),
    ...runAttempts('strong-run', strongTopic, 'mathematik', 9, [true, true]),
    ...runAttempts('strong-run-2', otherStrongTopic, 'mathematik', 9, [true, true]),
  ];
  const plan = build(SETTINGS_MATH_9_12, {
    learning: { trainerAttempts: attempts, trainerReviews: [] },
  });
  assert.equal(plan.status, 'ok');
  assert.ok(plan.weakTopics.some((topic) => topic.thema === weakTopic));
  assert.ok(plan.strongTopics.some((topic) => topic.thema === strongTopic));
  assert.ok(plan.strongTopics.some((topic) => topic.thema === otherStrongTopic));
  assert.equal(plan.weakTopics.some((topic) => topic.thema === strongTopic), false);

  const weakEntry = plan.weakTopics.find((topic) => topic.thema === weakTopic);
  const strongEntry = plan.strongTopics.find((topic) => topic.thema === strongTopic);
  assert.ok(weakEntry.pct < EXAM_STRONG_PCT, `Schwaches Thema hat ${weakEntry.pct} %.`);
  assert.ok(weakEntry.sessions >= 2, 'Schwache Themen bekommen mehr als eine Sitzung.');
  assert.equal(strongEntry.sessions, 1, 'Starke Themen werden nur wiederholt.');

  const entries = openEntries(plan);
  const firstOpenDay = plan.days.find((day) => day.status === 'open');
  assert.equal(firstOpenDay.entries[0].thema, weakTopic, 'Das schwache Thema steht am ersten Tag zuerst.');
  assert.equal(firstOpenDay.entries[0].kind, 'weak');

  const weakEntries = entries.filter((entry) => entry.thema === weakTopic);
  const strongEntries = entries.filter((entry) => entry.thema === strongTopic);
  const otherStrongEntries = entries.filter((entry) => entry.thema === otherStrongTopic);
  assert.ok(weakEntries.length >= 2, 'Schwaches Thema erscheint häufiger.');
  assert.ok(weakEntries.length > strongEntries.length);
  assert.ok(strongEntries.every((entry) => entry.kind === 'review'), 'Starke Themen nur als Wiederholung.');
  assert.ok(otherStrongEntries.every((entry) => entry.kind === 'review'));

  const firstWeakDay = Math.min(...weakEntries.map((entry) => entry.dayIndex));
  const strongDays = [...strongEntries, ...otherStrongEntries].map((entry) => entry.dayIndex);
  assert.ok(Math.min(...strongDays) > firstWeakDay, 'Starke Themen kommen später als schwache Themen.');
  assert.equal(
    plan.days.flatMap((day) => day.entries).some((entry) => [strongTopic, otherStrongTopic].includes(entry.thema) && entry.kind === 'new'),
    false,
    'Starke Themen werden nicht als neu eingeplant.',
  );

  // The first weak round starts with the tasks that were wrong.
  const rawWeakItems = topicItems('mathematik', 9, weakTopic);
  const wrongPrompt = rawWeakItems[0].frage;
  const wrongItem = rawBank.find((item) => item.frage === wrongPrompt);
  const wrongPrompt2 = rawWeakItems[1].frage;
  const withWrongAttempts = runAttempts('weak-wrong', weakTopic, 'mathematik', 9, [false, false, true]).map(
    (attempt, index) =>
      index === 0
        ? { ...attempt, prompt: wrongPrompt }
        : index === 1
          ? { ...attempt, prompt: wrongPrompt2 }
          : { ...attempt, prompt: rawWeakItems[2].frage },
  );
  const wrongPlan = build(SETTINGS_MATH_9_12, {
    learning: { trainerAttempts: [...withWrongAttempts, ...runAttempts('strong-run', strongTopic, 'mathematik', 9, [true, true])], trainerReviews: [] },
  });
  const firstWeakRound = wrongPlan.days.find((day) => day.status === 'open').entries[0];
  assert.equal(firstWeakRound.kind, 'weak');
  assert.ok(firstWeakRound.taskIds.includes(wrongItem.id), 'Falsche Aufgaben kommen in der ersten Runde zuerst.');
  assert.equal(firstWeakRound.taskIds[0], wrongItem.id);
});

test('R32: Fällige Wiederholungen stehen vor normalen starken Wiederholungen', () => {
  const [weakTopic, dueStrongTopic, laterStrongTopic] = topicsFor('mathematik', 9);
  const reviews = [
    {
      id: 'rev-weak',
      subjectId: 'bank-mathematik',
      topic: weakTopic,
      step: 1,
      lastPct: 60,
      nextDueDate: '2027-02-01',
      lastAttemptAt: '2026-12-20T09:00:00.000Z',
    },
    {
      id: 'rev-due',
      subjectId: 'bank-mathematik',
      topic: dueStrongTopic,
      step: 3,
      lastPct: 100,
      nextDueDate: TODAY,
      lastAttemptAt: '2026-12-20T09:00:00.000Z',
    },
    {
      id: 'rev-later',
      subjectId: 'bank-mathematik',
      topic: laterStrongTopic,
      step: 2,
      lastPct: 100,
      nextDueDate: '2027-02-01',
      lastAttemptAt: '2026-12-20T09:00:00.000Z',
    },
  ];
  const plan = build(SETTINGS_MATH_9_12, {
    learning: { trainerAttempts: [], trainerReviews: reviews },
  });
  assert.equal(plan.status, 'ok');
  assert.equal(plan.dueCount, 1);
  assert.ok(plan.dueCount >= 1);

  const entries = openEntries(plan);
  const dueEntry = entries.find((entry) => entry.thema === dueStrongTopic);
  const laterEntry = entries.find((entry) => entry.thema === laterStrongTopic);
  assert.ok(dueEntry, 'Fällige starke Wiederholung muss im Plan stehen.');
  assert.equal(dueEntry.kind, 'review');
  assert.equal(dueEntry.due, true);
  assert.ok(laterEntry, 'Starke Themen kommen später zur Wiederholung.');
  assert.equal(laterEntry.kind, 'review');
  assert.equal(laterEntry.due, false);
  const flattened = plan.days.flatMap((day) => day.entries.map((entry) => ({ thema: entry.thema, due: entry.due })));
  assert.ok(
    flattened.findIndex((entry) => entry.thema === dueStrongTopic) <
      flattened.findIndex((entry) => entry.thema === laterStrongTopic),
    'Fällige Wiederholung kommt vor der normalen starken Wiederholung.',
  );

  const weakEntries = entries.filter((entry) => entry.thema === weakTopic);
  assert.ok(weakEntries.length >= 2);
  assert.equal(weakEntries.some((entry) => entry.kind === 'weak'), true);
});

test('R32: Fällige starke Wiederholung bleibt trotz erledigtem Tag im Restplan', () => {
  const [strongTopic] = topicsFor('mathematik', 9);
  const attempts = runAttempts('strong-done-review', strongTopic, 'mathematik', 9, [true, true]);
  const reviews = [
    {
      id: 'rev-done-due',
      subjectId: 'bank-mathematik',
      topic: strongTopic,
      step: 3,
      lastPct: 100,
      nextDueDate: TODAY,
      lastAttemptAt: '2026-12-20T09:00:00.000Z',
    },
  ];
  const settings = {
    ...SETTINGS_MATH_9_12,
    done: {
      [TODAY]: {
        completedAt: '2026-12-25T10:00:00.000Z',
        correct: 2,
        total: 2,
        entries: [
          {
            subjectKey: 'mathematik',
            thema: strongTopic,
            count: 2,
            minutes: 10,
            kind: 'review',
            due: true,
          },
        ],
      },
    },
  };
  const plan = build(settings, {
    learning: { trainerAttempts: attempts, trainerReviews: reviews },
  });
  assert.equal(plan.status, 'ok');
  assert.equal(plan.days[0].status, 'done');
  assert.equal(plan.dueCount, 1);
  const dueEntries = openEntries(plan).filter((entry) => entry.due);
  assert.ok(dueEntries.length >= 1, 'Fällige Wiederholung muss im Restplan stehen.');
  assert.ok(dueEntries.some((entry) => entry.thema === strongTopic && entry.kind === 'review'));
  assert.ok(dueEntries.every((entry) => entry.kind === 'review'));
  assert.equal(dueEntries.length >= plan.dueCount, true, 'Statistik und sichtbarer Plan widersprechen sich nicht.');
});

test('R32: Letzte Simulationsnote je Fach zählt und eine neue Simulation ändert den Restplan', () => {
  const [weakTopic] = topicsFor('deutsch', 9);
  const weakAttempts = runAttempts('deutsch-weak', weakTopic, 'deutsch', 9, [true, true, true, false, false]);
  const baseline = build(SETTINGS_DEUTSCH_9_12, {
    learning: { trainerAttempts: weakAttempts, trainerReviews: [] },
  });
  assert.equal(baseline.status, 'ok');
  const baselineTopic = baseline.topics.find((topic) => topic.thema === weakTopic);
  assert.equal(baselineTopic.pct, 60);
  assert.equal(baselineTopic.sessions, 2, 'Ohne schlechte Simulation bleiben zwei Sitzungen.');
  assert.equal(openEntries(baseline).filter((entry) => entry.thema === weakTopic).length, 2);
  assert.equal(baseline.subjectSummaries[0].lastSim, null);

  const oldSim = simulationAttempts('sim-old', 'deutsch', 10, '2026-12-20T10:00:00.000Z');
  const newSim = simulationAttempts('sim-new', 'deutsch', 4, '2026-12-24T10:00:00.000Z');
  const withSim = build(SETTINGS_DEUTSCH_9_12, {
    learning: { trainerAttempts: [...weakAttempts, ...oldSim, ...newSim], trainerReviews: [] },
  });
  assert.equal(withSim.status, 'ok');
  const summary = withSim.subjectSummaries.find((entry) => entry.key === 'deutsch');
  assert.ok(summary.lastSim);
  assert.equal(summary.lastSim.runId, 'sim-new');
  assert.equal(summary.lastSim.percent, 40);
  assert.equal(summary.lastSim.grade, examGradeForPercent(40));
  assert.equal(summary.lastSim.grade, 5);
  const topicAfter = withSim.topics.find((topic) => topic.thema === weakTopic);
  assert.equal(topicAfter.sessions, 3, 'Note 5 erhöht die Übungssitzungen.');
  assert.ok(openEntries(withSim).filter((entry) => entry.thema === weakTopic).length > 2);

  const oldOnly = build(SETTINGS_DEUTSCH_9_12, {
    learning: { trainerAttempts: [...weakAttempts, ...oldSim], trainerReviews: [] },
  });
  assert.equal(oldOnly.subjectSummaries[0].lastSim.grade, 1, 'Eine frühere Simulation wird korrekt gelesen.');
});

test('R32: Pausen sind sichtbar, Tage ohne Aufgaben bleiben Pause und der letzte Tag hat keine neuen Themen', () => {
  const plan = build(SETTINGS_MATH_9_10);
  assert.ok(plan.pauseCount >= 2);
  const pauses = plan.days.filter((day) => day.status === 'pause');
  assert.ok(pauses.some((day) => day.forcedPause === true));
  assert.ok(pauses.every((day) => day.entries.length === 0 && day.minutes === 0));

  const [weakTopic] = topicsFor('mathematik', 9);
  const attempts = runAttempts('weak-for-final', weakTopic, 'mathematik', 9, [true, false, false]);
  const withReview = build({ ...SETTINGS_MATH_9_10, examDate: '2026-12-29' }, {
    learning: { trainerAttempts: attempts, trainerReviews: [] },
  });
  assert.equal(withReview.status, 'ok');
  assert.equal(withReview.days.length, 4);
  const finalDay = withReview.days[3];
  assert.equal(finalDay.date, '2026-12-28');
  assert.equal(finalDay.isFinal, true);
  assert.equal(finalDay.reviewOnly, true);
  assert.ok(finalDay.entries.length > 0, 'Der Tag vor der Prüfung wiederholt alte Themen.');
  assert.ok(finalDay.entries.every((entry) => entry.kind !== 'new'));
  assert.ok(finalDay.minutes <= DAILY_PLAN_MAX_MINUTES);

  const tomorrowPlan = build({ ...SETTINGS_MATH_9_10, examDate: '2026-12-26' });
  assert.equal(tomorrowPlan.status, 'ok');
  assert.equal(tomorrowPlan.days.length, 1);
  assert.equal(tomorrowPlan.days[0].isFinal, true);
  assert.equal(tomorrowPlan.days[0].reviewOnly, true);
  assert.equal(tomorrowPlan.days[0].status, 'pause');
  assert.equal(tomorrowPlan.days[0].pauseLabel, 'Pause vor der Prüfung');
  assert.equal(tomorrowPlan.days[0].entries.length, 0);

  const allNewShort = build({ ...SETTINGS_MATH_9_10, examDate: '2026-12-27' });
  assert.equal(allNewShort.status, 'ok');
  assert.equal(allNewShort.days[allNewShort.days.length - 1].isFinal, true);
  assert.ok(
    allNewShort.days[allNewShort.days.length - 1].entries.every((entry) => entry.kind !== 'new'),
    'Am letzten Tag stehen auch bei kurzer Frist keine neuen Themen.',
  );
});

test('R32: Erledigte Aufgaben werden abgehakt und neue Fehler Planen die restlichen Tage neu', () => {
  const baseline = build(SETTINGS_MATH_9_10);
  assert.equal(baseline.status, 'ok');
  const firstDay = baseline.days[0];
  assert.equal(firstDay.status, 'open');
  const doneSettings = markDailyPlanDayDone(SETTINGS_MATH_9_10, firstDay.date, {
    completedAt: '2026-12-25T12:00:00.000Z',
    correct: firstDay.tasks.length,
    total: firstDay.tasks.length,
    entries: firstDay.entries,
  });
  assert.ok(doneSettings.done[firstDay.date]);
  assert.equal(doneSettings.done[firstDay.date].entries[0].thema, firstDay.entries[0].thema);

  const afterDone = build(doneSettings);
  assert.equal(afterDone.days[0].status, 'done');
  assert.equal(afterDone.days[0].doneInfo.total, firstDay.tasks.length);
  assert.equal(afterDone.days[0].entries[0].thema, firstDay.entries[0].thema);
  assert.equal(afterDone.totalTasks, baseline.totalTasks - firstDay.tasks.length);
  assert.equal(afterDone.days[0].tasks.length, 0);
  assert.equal(afterDone.days.slice(1).some((day) => day.status === 'open'), true);

  // New errors in a topic that was still planned for a later day.
  const laterOpenDay = afterDone.days.find((day) => day.status === 'open' && day.date > firstDay.date);
  assert.ok(laterOpenDay);
  const targetEntry = laterOpenDay.entries[0];
  const targetItems = topicItems(targetEntry.subjectKey, 9, targetEntry.thema);
  const errorAttempts = targetItems.slice(0, 3).map((item, index) =>
    makeAttempt({
      subjectId: `bank-${targetEntry.subjectKey}`,
      subjectName: targetEntry.fach,
      topic: targetEntry.thema,
      prompt: item.frage,
      correct: index === 2,
      runId: 'new-errors',
      completedAt: '2026-12-25T13:00:00.000Z',
      id: `err-${index}`,
    }),
  );
  const changed = build(doneSettings, {
    learning: { trainerAttempts: errorAttempts, trainerReviews: [] },
  });
  assert.equal(changed.status, 'ok');
  assert.equal(changed.days[0].status, 'done', 'Der erledigte Tag bleibt abgehakt.');
  const changedTarget = changed.topics.find((topic) => topic.thema === targetEntry.thema);
  assert.equal(changedTarget.status, 'weak');
  assert.equal(changedTarget.due, false);
  assert.ok(changedTarget.sessions >= 2);
  const changedWeakEntries = openEntries(changed).filter((entry) => entry.thema === targetEntry.thema && entry.kind === 'weak');
  assert.ok(changedWeakEntries.length >= 2, 'Das Thema mit neuen Fehlern kommt häufiger.');
  assert.ok(changedWeakEntries[0].taskIds.includes(targetItems[0].id), 'Falsche Aufgaben stehen zuerst.');
  assert.notDeepEqual(
    changed.days.slice(1).map((day) => day.entries.map((entry) => [entry.thema, entry.kind, entry.count])),
    afterDone.days.slice(1).map((day) => day.entries.map((entry) => [entry.thema, entry.kind, entry.count])),
    'Neue Fehler ändern den Plan für die restlichen Tage.',
  );

  // Same plan settings keep completed days, changed exam date starts fresh.
  const saved = saveDailyPlanSettings(doneSettings, { ...SETTINGS_MATH_9_10 }, TODAY);
  assert.ok(saved.done[firstDay.date]);
  const changedExam = saveDailyPlanSettings(doneSettings, { ...SETTINGS_MATH_9_10, examDate: EXAM_12 }, TODAY);
  assert.deepEqual(changedExam.done, {});
});

test('R32: Wer nichts übrig hat, sieht einen ruhigen Hinweis statt eines leeren Plans', () => {
  const topics = topicsFor('mathematik', 9);
  const reviews = topics.map((topic, index) => ({
    id: `rev-calm-${index}`,
    subjectId: 'bank-mathematik',
    topic,
    step: 3,
    lastPct: 100,
    nextDueDate: '2027-02-01',
    lastAttemptAt: '2026-12-20T09:00:00.000Z',
  }));
  const calm = build(SETTINGS_MATH_9_12, {
    learning: { trainerAttempts: [], trainerReviews: reviews },
  });
  assert.equal(calm.status, 'nothing-left');
  assert.equal(calm.nothingLeft, true);
  assert.equal(calm.days.length, 0);
  assert.equal(calm.weakTopics.length, 0);
  assert.ok(calm.message.includes('nichts offen'));
  assert.ok(calm.message.includes('nichts tun'));
  assert.equal(/adaptiv|Algorithmus/i.test(calm.message), false);

  const dueReviews = reviews.map((review, index) =>
    index === 0 ? { ...review, nextDueDate: TODAY } : review,
  );
  const duePlan = build(SETTINGS_MATH_9_12, {
    learning: { trainerAttempts: [], trainerReviews: dueReviews },
  });
  assert.equal(duePlan.status, 'ok');
  assert.ok(duePlan.days.some((day) => day.status === 'open'));
  assert.ok(openEntries(duePlan).every((entry) => entry.kind === 'review'));
  assert.equal(openEntries(duePlan).some((entry) => entry.kind === 'new'), false);
});

test('R32: Zu kurzer Zeitraum verschweigt offene Aufgaben nicht', () => {
  const plan = build({
    examDate: '2026-12-27',
    examId: '',
    examLabel: '',
    subjects: ['mathematik', 'deutsch', 'englisch'],
    klasse: 10,
    done: {},
  });
  assert.equal(plan.status, 'ok');
  assert.equal(plan.days.length, 2);
  assert.ok(plan.queueLeft > 0, 'Bei zwei Tagen und drei Fächern bleibt etwas offen.');
  assert.equal(plan.queueLeft, 13);
  assert.equal(plan.unplannedTasks, 39);
  assert.equal(plan.unplannedTopics, 13);
  assert.ok(plan.totalTasks > 0);
  assert.ok(plan.unplannedTasks > 0);
  assert.equal(plan.totalTasks + plan.unplannedTasks, 45, 'Geplante und offene Aufgaben ergeben den ganzen Bedarf.');
});

test('R32: Kein Plan bei zu wenig Daten oder ungültigem Datum', () => {
  const empty = build(emptyDailyPlanSettings());
  assert.equal(empty.status, 'setup');
  assert.equal(empty.days.length, 0);
  assert.ok(empty.message.includes('Wähle Prüfungsdatum'));

  const noSubjects = build({ ...SETTINGS_MATH_9_10, subjects: [] });
  assert.equal(noSubjects.status, 'incomplete');
  assert.ok(noSubjects.message.includes('mindestens ein Fach'));

  const past = build({ ...SETTINGS_MATH_9_10, examDate: TODAY });
  assert.equal(past.status, 'past');
  assert.ok(past.message.includes('nach heute'));

  const earlier = build({ ...SETTINGS_MATH_9_10, examDate: '2026-12-01' });
  assert.equal(earlier.status, 'past');

  const invalidDate = build({ ...SETTINGS_MATH_9_10, examDate: '25.12.2027' });
  assert.equal(invalidDate.status, 'setup');

  const noTasks = buildDailyPlan({
    bank: [],
    today: TODAY,
    settings: SETTINGS_MATH_9_10,
    learning: { trainerAttempts: [], trainerReviews: [] },
    mistakeBook: { entries: [], processed: [] },
  });
  assert.equal(noTasks.status, 'no-data');
  assert.equal(noTasks.days.length, 0);
  assert.ok(noTasks.message.includes('keine Aufgaben'));

  const unknownSubject = build({ ...SETTINGS_MATH_9_10, subjects: ['sport'] });
  assert.equal(unknownSubject.status, 'incomplete');
  assert.equal(unknownSubject.days.length, 0);

  const missingToday = buildDailyPlan({
    bank,
    today: '',
    settings: SETTINGS_MATH_9_10,
    learning: {},
  });
  assert.equal(missingToday.status, 'no-data');
  assert.equal(missingToday.days.length, 0);
});

test('R32: Speicherhelfer, Prüfungsdatum aus vorhandener Klausur und lokale Ablage', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadDailyPlan(storage), emptyDailyPlanSettings());
  assert.equal(saveDailyPlan({ ...SETTINGS_MATH_9_10 }, storage), true);
  assert.equal(storage.getItem(DAILY_PLAN_STORAGE_KEY).includes('2027-01-04'), true);
  const loaded = loadDailyPlan(storage);
  assert.equal(loaded.examDate, EXAM_10);
  assert.deepEqual(loaded.subjects, ['mathematik']);
  assert.equal(loaded.klasse, 9);
  assert.equal(clearDailyPlan(storage), true);
  assert.equal(loadDailyPlan(storage).examDate, '');

  storage.setItem(DAILY_PLAN_STORAGE_KEY, '{kaputt');
  assert.deepEqual(loadDailyPlan(storage), emptyDailyPlanSettings());
  const normalized = normalizeDailyPlanSettings({
    examDate: '2027-01-04',
    subjects: ['Mathematik', 'physik', 'deutsch'],
    klasse: 99,
    done: {
      '2026-12-25': { completedAt: '2026-12-25T10:00:00.000Z', total: 3, correct: 2, entries: [{ subjectKey: 'mathematik', thema: 'Satz des Pythagoras', count: 3, minutes: 15, kind: 'new' }] },
      'kein-datum': { total: 1 },
    },
  });
  assert.deepEqual(normalized.subjects, ['mathematik', 'deutsch', 'physik']);
  assert.equal(normalized.klasse, 10);
  assert.ok(normalized.done['2026-12-25']);
  assert.equal(normalized.done['kein-datum'], undefined);

  const kept = saveDailyPlanSettings(SETTINGS_MATH_9_10, { ...SETTINGS_MATH_9_10 }, TODAY);
  assert.equal(kept.examDate, EXAM_10);
  const ignoredPast = saveDailyPlanSettings(SETTINGS_MATH_9_10, { ...SETTINGS_MATH_9_10, examDate: '2026-12-01' }, TODAY);
  assert.equal(ignoredPast.examDate, EXAM_10, 'Ungültiges Datum überschreibt einen guten Plan nicht.');

  const state = {
    learning: {
      subjects: [{ id: 'sub-math', name: 'Mathematik' }],
      exams: [
        { id: 'exam-1', title: 'Klassenarbeit Analysis', subjectId: 'sub-math', date: '2027-01-10' },
        { id: 'exam-2', title: 'Mathe alt', subjectId: 'sub-math', date: '2026-12-01' },
        { id: 'exam-3', title: 'Geschichte', subjectId: 'sub-other', date: '2027-01-11' },
      ],
    },
    events: [
      {
        id: 'ev-1',
        source: 'webuntis',
        externalId: 'webuntis:exam:77',
        title: 'Deutsch Klausur',
        date: '2027-01-12',
        note: '',
      },
    ],
  };
  const options = dailyPlanExamOptions(state, TODAY);
  assert.equal(options.length, 3);
  assert.deepEqual(options.map((option) => [option.date, option.subjectKey]), [
    ['2027-01-10', 'mathematik'],
    ['2027-01-11', 'geschichte'],
    ['2027-01-12', 'deutsch'],
  ]);
  assert.ok(options[0].label.includes('Mathematik'));
  assert.ok(options[0].label.includes('Klassenarbeit Analysis'));
  assert.equal(options.some((option) => option.date <= TODAY), false);

  const withOptions = dailyPlanExamOptions(
    { learning: { subjects: [{ id: 's', name: 'Englisch' }], exams: [{ id: 'e', title: 'Vokabeltest', subjectId: 's', date: '2027-01-05' }] } },
    TODAY,
  );
  assert.equal(withOptions.length, 1);
  assert.equal(withOptions[0].subjectKey, 'englisch');
});

test('R32: Lernplan ist im Prüfungstrainer eingebunden, ohne neuen Reiter, ohne KI und in einfacher Sprache', () => {
  const patch = readSource('app/publicViewPatch.js');
  assert.ok(patch.includes("import PublicDailyPlan from '../../../app/src/PublicDailyPlan.jsx';"));
  assert.ok(patch.includes('<PublicDailyPlan'));
  assert.equal((patch.match(/<PublicDailyPlan/g) || []).length, 2, 'Leerzustand und Normalfall einbinden.');
  assert.ok(patch.includes("has('PublicDailyPlan')(code)"));

  const component = readSource('app/src/PublicDailyPlan.jsx');
  for (const marker of [
    'data-daily-plan',
    'data-dplan-form',
    'data-dplan-exam',
    'data-dplan-date',
    'data-dplan-klasse',
    'data-dplan-subject',
    'data-dplan-save',
    'data-dplan-edit',
    'data-dplan-summary',
    'data-dplan-note',
    'data-dplan-days',
    'data-dplan-day-start',
    'data-dplan-pause',
    'data-dplan-review-only',
    'data-dplan-nothing-left',
    'data-dplan-no-data',
    'data-dplan-overflow',
    'data-dplan-reset-note',
    'unplannedTasks',
    'Nicht alles passt bis zur Prüfung in den Plan.',
    'data-dplan-round',
    'data-dplan-option',
    'data-dplan-feedback',
    'data-dplan-round-next',
    'data-dplan-result',
    'data-dplan-result-save',
    'data-dplan-result-finish',
    'data-dplan-result-mistakes',
    'markDailyPlanDayDone',
    'gradeExerciseRound',
    'updateTrainerReviews',
    'recordTrainerInStorage',
    'onNavigate',
    'Höchstens',
    'Pause',
    'Erledigt',
    'Nur Wiederholung',
  ]) {
    assert.ok(component.includes(marker), `${marker} fehlt in PublicDailyPlan.jsx.`);
  }
  for (const banned of [/adaptiv/i, /Algorithmus/i, /garantiert/i, /bestehen/i, /Traumnote/i, /schaffst du/i, /100\s*%/i]) {
    assert.equal(banned.test(component), false, `Unerlaubter Text ${banned} in PublicDailyPlan.jsx.`);
  }
  assert.equal(component.includes('learnApi'), false, 'Der Lernplan darf keine KI aufrufen.');
  assert.equal(component.includes('fetch('), false, 'Der Lernplan braucht kein Netz.');
  assert.equal(component.includes('style={{'), false, 'Keine Inline-Styles.');

  const logic = readSource('app/src/lernplan.js');
  assert.equal(logic.includes('learnApi'), false);
  assert.equal(logic.includes('fetch('), false);
  assert.equal(/adaptiv|Algorithmus/i.test(logic), false);
  assert.equal(logic.includes('style={{'), false);
  assert.ok(logic.includes("'dayclear.dailyPlan.v1'"));

  const modules = readSource('app/src/modules.js');
  assert.equal(modules.includes('PublicDailyPlan'), false);
  assert.equal(modules.includes('dailyPlan'), false);
  assert.equal(modules.includes('daily-plan'), false);
  assert.equal(/id:\s*'daily/i.test(modules), false, 'Kein neuer Reiter für den Lernplan.');

  const polish = readSource('app/src/publicPolish.css');
  for (const marker of [
    '.dc-dplan-day',
    '.dc-dplan-day__card',
    '.dc-dplan-day.is-pause',
    '.dc-dplan-empty',
    '.dc-dplan-sim',
    '.dc-dplan-form',
    '.modal:has(.dc-dplan-result)',
    '@media (max-width: 420px)',
    'prefers-reduced-motion',
    "data-dc-motion='reduce'",
    '@media print',
  ]) {
    assert.ok(polish.includes(marker), `${marker} fehlt im R32-CSS.`);
  }

  const app = readSource('app/src/App.jsx');
  assert.ok(app.split('\n').length < 1200, 'App.jsx muss unter 1200 Zeilen bleiben.');
  const pkg = JSON.parse(readSource('package.json'));
  assert.ok(pkg.scripts.test.includes('server/tests/round32.test.mjs'));
});
