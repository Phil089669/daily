import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const planLib = await import(url('app/src/studyPlan.js'));
const learningLib = await import(url('src/lib/learning.js'));

const FRIDAY = '2026-12-18';
const TUESDAY = '2026-12-22';

function makeLearning(extra = {}) {
  return learningLib.normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    ...extra,
  });
}

function countBy(entries, predicate) {
  return entries.filter(predicate).length;
}

function assertNoDuplicateSlots(result) {
  const ids = new Set();
  const slots = new Set();
  for (const entry of result.entries) {
    assert.equal(ids.has(entry.id), false, `doppelte Entry-ID ${entry.id}`);
    ids.add(entry.id);
    const key = `${entry.date}|${entry.kind}|${entry.topic.toLowerCase()}|${entry.step || 0}`;
    assert.equal(slots.has(key), false, `doppelter Slot ${key}`);
    slots.add(key);
  }
  const taskIds = new Set();
  const taskEntries = new Set();
  for (const task of result.tasks) {
    assert.equal(taskIds.has(task.id), false, `doppelte Task-ID ${task.id}`);
    taskIds.add(task.id);
    assert.equal(taskEntries.has(task.planEntryId), false, 'doppelte Aufgabe je Eintrag');
    taskEntries.add(task.planEntryId);
  }
}

test('Lernplan: Rückrechnung vom Prüfungsdatum, Wochenende mehr Zeit, Ruhetag', () => {
  const horizon = planLib.planHorizon({ examDate: TUESDAY, today: FRIDAY });
  assert.equal(horizon.valid, true);
  assert.equal(horizon.restDate, '2026-12-21');
  // Backward from the day before the exam to today.
  assert.deepEqual(horizon.daysBackward, ['2026-12-21', '2026-12-20', '2026-12-19', '2026-12-18']);
  assert.deepEqual(horizon.learningDays, ['2026-12-18', '2026-12-19', '2026-12-20']);
  assert.equal(horizon.weekendLearningDays, 2);
  assert.equal(horizon.totalLearningCapacity, 8);
  assert.ok(
    planLib.studyPlanCapacity('2026-12-19', horizon.restDate) >
      planLib.studyPlanCapacity('2026-12-18', horizon.restDate),
  );
  assert.equal(planLib.studyPlanCapacity('2026-12-21', horizon.restDate), 2);

  const built = planLib.buildStudyPlanEntries({
    planId: 'p1',
    subjectId: 's-math',
    examDate: TUESDAY,
    today: FRIDAY,
    topics: ['Terme', 'Funktionen', 'Pythagoras'],
  });
  assert.deepEqual(built.pauseDates, ['2026-12-21']);
  assert.equal(built.entries.some((entry) => entry.date === TUESDAY), false);
  assert.equal(built.entries.some((entry) => entry.date > '2026-12-21'), false);
  const restEntries = built.entries.filter((entry) => entry.date === '2026-12-21');
  assert.ok(restEntries.some((entry) => entry.kind === 'final'));
  assert.equal(restEntries.some((entry) => entry.kind === 'learn'), false);
  assert.equal(restEntries.every((entry) => ['review', 'final'].includes(entry.kind)), true);
  assert.equal(built.entries.some((entry) => entry.date < FRIDAY), false);

  // Calm daily load and weekend with more room than a school day.
  for (const date of horizon.learningDays) {
    const own = built.entries.filter((entry) => entry.date === date);
    assert.ok(own.length <= planLib.studyPlanCapacity(date, horizon.restDate));
  }
  const friday = built.entries.filter((entry) => entry.date === FRIDAY);
  const saturday = built.entries.filter((entry) => entry.date === '2026-12-19');
  assert.equal(friday.length <= 2, true);
  assert.equal(saturday.length >= 1, true);
  assert.ok(
    planLib.studyPlanMinutes('learn', '2026-12-19') > planLib.studyPlanMinutes('learn', '2026-12-18'),
  );
  assert.equal(planLib.planHorizon({ examDate: FRIDAY, today: FRIDAY }).valid, false);
  assert.equal(planLib.planHorizon({ examDate: '2026-12-17', today: FRIDAY }).valid, false);
  assert.equal(planLib.planHorizon({ examDate: FRIDAY, today: FRIDAY }).learningDays.length, 0);
});

test('Lernplan: zu wenig Zeit mit ehrlicher Meldung und Vorschlag nach Ergebnissen', () => {
  const topics = Array.from({ length: 24 }, (_, index) => `Thema ${String(index + 1).padStart(2, '0')}`);
  const result = planLib.buildStudyPlanEntries({
    planId: 'p-short',
    subjectId: 's-math',
    examDate: TUESDAY,
    today: FRIDAY,
    topics,
  });
  assert.equal(result.learningDays.length, 3);
  assert.equal(result.fitCount, 8);
  assert.equal(result.scheduledTopics.length, 8);
  assert.equal(result.unscheduled.length, 16);
  assert.equal(
    planLib.studyPlanShortfallMessage(result),
    'Für 24 Themen sind es 3 Tage. Nimm die 8 wichtigsten, oder plane mehr Tage.',
  );
  assert.equal(countBy(result.entries, (entry) => entry.kind === 'learn'), 8);
  assert.equal(
    result.entries.some((entry) => entry.date === '2026-12-21' && entry.kind === 'learn'),
    false,
  );

  const learning = makeLearning({
    materials: [
      {
        id: 'mat-1',
        title: 'Arbeitsblatt: Lineare Gleichungssysteme',
        subjectId: 's-math',
        text: 'Gleichungen mit zwei Variablen lösen.',
      },
    ],
    notes: [
      {
        id: 'note-1',
        title: 'Lernzettel',
        subjectId: 's-math',
        sections: [{ heading: 'Quadratische Funktionen', points: [{ text: 'Parabeln' }] }],
      },
    ],
    trainerTopics: [
      {
        id: 'tt-1',
        subjectId: 's-math',
        title: 'Eigenes Trainer-Thema',
        source: 'manual',
      },
    ],
    trainerAttempts: [
      {
        id: 'tr-1',
        subjectId: 's-math',
        topic: 'Terme und Gleichungen',
        prompt: 'Löse die Gleichung.',
        points: 10,
        earnedPoints: 3,
      },
      {
        id: 'tr-2',
        subjectId: 's-math',
        topic: 'Satz des Pythagoras',
        prompt: 'Berechne die Hypotenuse.',
        points: 10,
        earnedPoints: 9,
      },
    ],
    mockAttempts: [
      {
        id: 'mock-1',
        subjectId: 's-math',
        title: 'Probeklausur',
        tasks: [
          {
            id: 'T1',
            topic: 'Lineare Funktionen',
            prompt: 'Steigung ablesen',
            points: 10,
            earnedPoints: 2,
          },
        ],
      },
    ],
    gradeHistory: [
      {
        id: 'mock:grade-1',
        attemptId: 'grade-1',
        kind: 'mock',
        subjectId: 's-math',
        tasks: [
          {
            id: 'T1',
            topic: 'Wahrscheinlichkeit',
            earnedPoints: 4,
            totalPoints: 10,
            empty: false,
          },
        ],
      },
    ],
  });
  const state = { learning };
  const scores = planLib.topicWeaknessScores(state, 's-math');
  assert.equal(scores[planLib.planTopicKey('Terme und Gleichungen')].weak, true);
  assert.equal(scores[planLib.planTopicKey('Lineare Funktionen')].weak, true);
  assert.equal(scores[planLib.planTopicKey('Wahrscheinlichkeit')].weak, true);
  assert.equal(scores[planLib.planTopicKey('Satz des Pythagoras')].weak, false);

  const options = planLib.collectTopicOptions(state, 's-math');
  const names = options.map((option) => option.name);
  assert.ok(names.includes('Terme und Gleichungen'));
  assert.ok(names.includes('Lineare Gleichungssysteme'));
  assert.ok(names.includes('Quadratische Funktionen'));
  assert.ok(names.includes('Eigenes Trainer-Thema'));
  assert.ok(names.includes('Wahrscheinlichkeit'));
  // Only in-app sources: package, material, note, trainer or results.
  assert.equal(
    options.every((option) =>
      ['package', 'material', 'note', 'trainer', 'result', 'subject'].includes(option.source),
    ),
    true,
  );

  const ranked = planLib.rankTopicOptions(options);
  assert.equal(ranked[0].weak, true);
  assert.ok(ranked[0].percent <= 67);
  const proposal = planLib.proposeTopicSelection(options, 3);
  assert.equal(proposal.length, 3);
  assert.equal(proposal.every((option) => option.weak), true);
  assert.ok(proposal.some((option) => option.reason.includes('%')));
  assert.ok(proposal[0].percent <= proposal[1].percent);
});

test('Lernplan: Ausfalltag verschiebt den Rest, kein Doppeltag, Erledigtes bleibt', () => {
  const today = '2026-12-18';
  const examDate = '2026-12-29';
  const learning = makeLearning();
  const plan = {
    id: 'plan-skip',
    subjectId: 's-math',
    examDate,
    topics: ['Terme', 'Funktionen', 'Pythagoras', 'Statistik'],
    skipDates: [],
  };
  let result = planLib.rebuildStudyPlanData({ learning, tasks: [], plan, today });
  assert.equal(result.changed, true);
  assert.ok(result.plan.entries.length > 0);
  const todayTasks = result.tasks.filter((task) => task.dueDate === today);
  assert.ok(todayTasks.length >= 1);

  // Complete one unit on the skipped day. It stays done and is never planned again.
  const doneTask = todayTasks[0];
  const doneEntry = result.plan.entries.find((entry) => entry.id === doneTask.planEntryId);
  const completed = planLib.completeStudyPlanEntry({
    learning: result.learning,
    tasks: result.tasks,
    planId: result.plan.id,
    entryId: doneEntry.id,
    now: '2026-12-18T16:00:00.000Z',
  });
  assert.equal(completed.completed, true);
  result = { ...result, tasks: completed.tasks };

  // Skip the whole day: open tasks move after today, nothing is planned twice.
  const skipped = planLib.setStudyPlanSkipDate({
    state: { learning: result.learning, tasks: result.tasks },
    planId: result.plan.id,
    date: today,
    skip: true,
    today,
  });
  const skippedPlan = skipped.learning.plans.find((entry) => entry.id === result.plan.id);
  assert.equal(skippedPlan.skipDates.includes(today), true);
  const openPlanTasks = skipped.tasks.filter((task) => task.planId === result.plan.id && !task.done);
  assert.equal(openPlanTasks.length > 0, true);
  assert.equal(openPlanTasks.every((task) => task.dueDate > today), true);
  assert.equal(openPlanTasks.some((task) => task.id === doneTask.id), false);
  const keptDone = skipped.tasks.find((task) => task.id === doneTask.id);
  assert.equal(keptDone.done, true);
  assert.equal(skippedPlan.entries.some((entry) => entry.id === doneEntry.id), true);
  assert.equal(
    skippedPlan.entries.some((entry) => entry.date === today && entry.id === doneEntry.id),
    true,
  );
  assertNoDuplicateSlots({ entries: skippedPlan.entries, tasks: skipped.tasks });

  // The topic completed on the skipped day is not introduced a second time.
  const doneTopic = doneEntry.topic;
  if (doneEntry.kind === 'learn') {
    assert.equal(
      skippedPlan.entries.filter((entry) => entry.kind === 'learn' && entry.topic === doneTopic).length,
      1,
    );
  }

  // Skipping again changes nothing and repeating rebuild is idempotent.
  const skippedAgain = planLib.setStudyPlanSkipDate({
    state: skipped,
    planId: result.plan.id,
    date: today,
    skip: true,
    today,
  });
  assert.deepEqual(skippedAgain.learning.plans, skipped.learning.plans);
  const again = planLib.rebuildStudyPlanData({
    learning: skipped.learning,
    tasks: skipped.tasks,
    plan: skippedPlan,
    today,
  });
  assert.equal(again.changed, false);
  assert.deepEqual(again.learning.plans, skipped.learning.plans);
  assert.deepEqual(again.tasks, skipped.tasks);

  // A past day with open units is shifted forward instead of piling up overdue.
  const nextDay = '2026-12-19';
  const shifted = planLib.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: { ...plan, id: 'plan-shift', skipDates: [] },
    today: nextDay,
  });
  assert.equal(shifted.changed, true);
  assert.equal(
    shifted.plan.entries.every((entry) => entry.date >= nextDay && entry.date < examDate),
    true,
  );
  assertNoDuplicateSlots({ entries: shifted.plan.entries, tasks: shifted.tasks });
});

test('Lernplan: schwache Themen bekommen mehr Tage und werden automatisch neu geplant', () => {
  const today = '2026-12-22';
  const examDate = '2027-01-12';
  const topics = ['Terme und Gleichungen', 'Satz des Pythagoras'];
  const normal = planLib.buildStudyPlanEntries({
    planId: 'p-normal',
    subjectId: 's1',
    examDate,
    today,
    topics,
  });
  const weak = planLib.buildStudyPlanEntries({
    planId: 'p-weak',
    subjectId: 's1',
    examDate,
    today,
    topics,
    weakTopics: ['Terme und Gleichungen'],
  });
  const normalReviews = normal.entries.filter(
    (entry) => entry.kind === 'review' && entry.topic === 'Terme und Gleichungen',
  );
  const weakReviews = weak.entries.filter(
    (entry) => entry.kind === 'review' && entry.topic === 'Terme und Gleichungen',
  );
  assert.equal(normalReviews.length, 2);
  assert.equal(weakReviews.length, 3);
  assert.equal(weak.topics[0], 'Terme und Gleichungen');
  const normalDays = new Set(
    normal.entries.filter((entry) => entry.topic === 'Terme und Gleichungen').map((entry) => entry.date),
  );
  const weakDays = new Set(
    weak.entries.filter((entry) => entry.topic === 'Terme und Gleichungen').map((entry) => entry.date),
  );
  assert.ok(weakDays.size > normalDays.size, 'schwaches Thema bekommt mehr Tage');

  const learning = makeLearning();
  let built = planLib.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'p1',
      subjectId: 's-math',
      examDate,
      topics,
      skipDates: [],
    },
    today,
  });
  const initialReviews = built.plan.entries.filter(
    (entry) => entry.kind === 'review' && entry.topic === 'Terme und Gleichungen',
  ).length;
  assert.equal(initialReviews, 2);
  const firstTask = built.tasks.find((task) => !task.done);
  const done = planLib.completeStudyPlanEntry({
    learning: built.learning,
    tasks: built.tasks,
    planId: 'p1',
    entryId: firstTask.planEntryId,
    now: '2026-12-22T16:00:00.000Z',
  });
  built = { ...built, tasks: done.tasks };

  // A bad result arrives later (trainer attempt in the same subject/topic).
  const stateWithBadResult = {
    learning: learningLib.normalizeLearning({
      ...built.learning,
      trainerAttempts: [
        {
          id: 'tr-bad',
          subjectId: 's-math',
          topic: 'Terme und Gleichungen',
          prompt: 'Löse 2x + 4 = 10.',
          points: 10,
          earnedPoints: 2,
        },
      ],
    }),
    tasks: built.tasks,
  };
  const reconciled = planLib.reconcileStudyPlans(stateWithBadResult, today);
  assert.equal(reconciled.changed, true);
  const updatedPlan = reconciled.learning.plans.find((entry) => entry.id === 'p1');
  assert.equal(updatedPlan.topics[0], 'Terme und Gleichungen');
  assert.equal(
    updatedPlan.entries.filter(
      (entry) => entry.kind === 'review' && entry.topic === 'Terme und Gleichungen',
    ).length,
    3,
  );
  const preserved = reconciled.tasks.find((task) => task.id === firstTask.id);
  assert.equal(preserved.done, true);
  const weakDetails = planLib.weakTopicsForPlan(reconciled.learning, updatedPlan);
  assert.equal(weakDetails.some((item) => item.topic === 'Terme und Gleichungen' && item.weak), true);
  assert.match(weakDetails[0].reason, /20 %/);
  assertNoDuplicateSlots({ entries: updatedPlan.entries, tasks: reconciled.tasks });

  // Repeating the reconciliation does not change anything or duplicate units.
  const second = planLib.reconcileStudyPlans(reconciled, today);
  assert.equal(second.changed, false);
  assert.deepEqual(second.learning.plans, reconciled.learning.plans);
  assert.deepEqual(second.tasks, reconciled.tasks);
});

test('Lernplan: Ruhetag auch am Wochenende und Prüfung morgen', () => {
  // Exam on Monday -> Sunday is the rest day and is not used for new topics.
  const horizon = planLib.planHorizon({
    examDate: '2026-12-21',
    today: FRIDAY,
  });
  assert.equal(horizon.restDate, '2026-12-20');
  assert.deepEqual(horizon.learningDays, ['2026-12-18', '2026-12-19']);
  const built = planLib.buildStudyPlanEntries({
    planId: 'p-rest',
    examDate: '2026-12-21',
    today: FRIDAY,
    topics: ['A', 'B', 'C'],
  });
  const rest = built.entries.filter((entry) => entry.date === '2026-12-20');
  assert.ok(rest.length > 0);
  assert.equal(rest.some((entry) => entry.kind === 'learn'), false);
  assert.equal(built.entries.some((entry) => entry.date === '2026-12-21'), false);

  // Exam tomorrow: today is already the rest day, so no new topic is planned.
  const tomorrow = planLib.buildStudyPlanEntries({
    planId: 'p-tomorrow',
    examDate: '2026-12-23',
    today: '2026-12-22',
    topics: ['A', 'B'],
  });
  assert.equal(tomorrow.learningDays.length, 0);
  assert.equal(tomorrow.entries.some((entry) => entry.kind === 'learn'), false);
  assert.equal(tomorrow.entries.filter((entry) => entry.kind === 'final').length, 1);
  assert.equal(tomorrow.entries[0].date, '2026-12-22');
  assert.deepEqual(tomorrow.pauseDates, ['2026-12-22']);
  assert.deepEqual(tomorrow.unscheduled, ['A', 'B']);
  assert.match(
    planLib.studyPlanShortfallMessage(tomorrow),
    /kein Lerntag|Für 2 Themen/,
  );
});

test('Lernplan: Heute-Block zeigt höchstens 3 Aufgaben und hakt automatisch ab', () => {
  const today = '2026-12-19'; // Saturday with 3 slots
  const examDate = '2026-12-25';
  const mathTopics = ['Terme', 'Funktionen', 'Pythagoras', 'Statistik', 'Wahrscheinlichkeit', 'Prozent'];
  const deTopics = ['Erörtern', 'Grammatik', 'Gedichte', 'Drama', 'Rechtschreibung', 'Stil'];
  const learning = learningLib.normalizeLearning({
    subjects: [
      { id: 's-math', name: 'Mathematik' },
      { id: 's-de', name: 'Deutsch' },
    ],
  });
  let result = planLib.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'p-math',
      subjectId: 's-math',
      examDate,
      topics: mathTopics,
      skipDates: [],
    },
    today,
  });
  result = planLib.rebuildStudyPlanData({
    learning: {
      ...result.learning,
      plans: [
        ...result.learning.plans,
        {
          id: 'p-de',
          subjectId: 's-de',
          examDate,
          topics: deTopics,
          skipDates: [],
        },
      ],
    },
    tasks: result.tasks,
    plan: {
      id: 'p-de',
      subjectId: 's-de',
      examDate,
      topics: deTopics,
      skipDates: [],
    },
    today,
  });
  // Rebuild the second plan with a clean plan argument.
  const state = { learning: result.learning, tasks: result.tasks };
  const summary = planLib.todayStudyTasks(state, today);
  assert.ok(summary.tasks.length >= 1);
  assert.ok(summary.tasks.length <= 3);
  for (const task of summary.tasks) {
    assert.equal(task.date, today);
    assert.ok(task.subjectName.length > 0);
    assert.ok(task.minutes >= 10 && task.minutes <= 60);
    assert.equal(typeof task.done, 'boolean');
  }
  assert.ok(summary.allTasks.length >= summary.tasks.length);

  // Two subjects create 4 open units on Saturday. The block shows 3 open
  // units first, never says "all done" early, and reveals the 4th after one
  // unit is checked off.
  const totalOpen = summary.openCount;
  assert.equal(totalOpen, 4);
  assert.equal(summary.tasks.filter((task) => !task.done).length, 3);
  const seen = new Set();
  let runningTasks = result.tasks;
  for (let index = 0; index < totalOpen; index += 1) {
    const current = planLib.todayStudyTasks(
      { learning: result.learning, tasks: runningTasks },
      today,
    );
    assert.equal(current.openCount, totalOpen - index);
    assert.ok(current.tasks.length <= 3);
    const nextOpen = current.tasks.find((task) => !task.done);
    assert.ok(nextOpen, 'offene Aufgabe bleibt sichtbar');
    seen.add(nextOpen.entryId);
    const step = planLib.completeStudyPlanEntry({
      learning: result.learning,
      tasks: runningTasks,
      planId: nextOpen.planId,
      entryId: nextOpen.entryId,
      now: '2026-12-19T10:00:00.000Z',
    });
    assert.equal(step.completed, true);
    runningTasks = step.tasks;
  }
  assert.equal(seen.size, totalOpen);
  const afterAll = planLib.todayStudyTasks(
    { learning: result.learning, tasks: runningTasks },
    today,
  );
  assert.equal(afterAll.openCount, 0);

  // The exam result marks the final review unit automatically.
  const finalState = planLib.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'p-final',
      subjectId: 's-math',
      examDate: '2026-12-22',
      topics: ['Terme', 'Funktionen'],
      skipDates: [],
    },
    today: FRIDAY,
  });
  const finalTask = finalState.tasks.find((task) => task.planKind === 'final');
  assert.ok(finalTask);
  const examDone = planLib.completeStudyPlanTasksForExam({
    learning: finalState.learning,
    tasks: finalState.tasks,
    subjectId: 's-math',
    topics: [],
    dateKey: '2026-12-21',
    now: '2026-12-21T17:00:00.000Z',
  });
  assert.equal(examDone.completed, 1);
  assert.equal(examDone.tasks.find((task) => task.id === finalTask.id).done, true);

  // Giving the exam in the morning after the rest day still checks off the
  // final review from the day before (overdue plan unit).
  const lateExamDone = planLib.completeStudyPlanTasksForExam({
    learning: finalState.learning,
    tasks: finalState.tasks,
    subjectId: 's-math',
    topics: [],
    dateKey: '2026-12-22',
    now: '2026-12-22T08:00:00.000Z',
  });
  assert.equal(lateExamDone.completed, 1);
  assert.equal(lateExamDone.tasks.find((task) => task.id === finalTask.id).done, true);

  const topicDone = planLib.completeStudyPlanTasksForExam({
    learning: finalState.learning,
    tasks: finalState.tasks,
    subjectId: 's-math',
    topics: ['Terme'],
    dateKey: finalState.tasks.find((task) => task.planKind === 'learn').dueDate,
  });
  assert.equal(topicDone.completed >= 1, true);
});

test('Lernplan: Einrichtung speichert Plan und Aufgaben in der normalen Sicherung', () => {
  const today = FRIDAY;
  const state = {
    learning: makeLearning(),
    tasks: [],
  };
  const saved = planLib.saveStudyPlanDraft({
    state,
    draft: [
      {
        subjectId: 's-math',
        examDate: TUESDAY,
        topics: ['Terme und Gleichungen', 'Satz des Pythagoras'],
      },
    ],
    today,
    now: '2026-12-18T09:00:00.000Z',
  });
  assert.equal(saved.learning.plans.length, 1);
  const savedPlan = saved.learning.plans[0];
  assert.equal(savedPlan.subjectId, 's-math');
  assert.equal(savedPlan.examDate, TUESDAY);
  assert.equal(savedPlan.topics.length, 2);
  assert.ok(savedPlan.entries.length > 0);
  assert.ok(saved.tasks.some((task) => task.source === 'study-plan'));
  assert.ok(saved.tasks.every((task) => task.planId === savedPlan.id));

  // Editing keeps the plan id and updates dates and topics.
  const edited = planLib.saveStudyPlanDraft({
    state: saved,
    draft: [
      {
        subjectId: 's-math',
        examDate: '2027-01-12',
        topics: ['Satz des Pythagoras', 'Wahrscheinlichkeit'],
      },
    ],
    today,
    now: '2026-12-18T10:00:00.000Z',
  });
  assert.equal(edited.learning.plans.length, 1);
  assert.equal(edited.learning.plans[0].id, savedPlan.id);
  assert.equal(edited.learning.plans[0].examDate, '2027-01-12');
  assert.deepEqual(edited.learning.plans[0].topics.sort(), ['Satz des Pythagoras', 'Wahrscheinlichkeit'].sort());

  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const planLib = await import(${JSON.stringify(url('app/src/studyPlan.js'))});
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const sample = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const backup = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const learning = await import(${JSON.stringify(url('src/lib/learning.js'))});
    const raw = JSON.parse(JSON.stringify(sample.createEmptyState(new Date('2026-12-18T09:00:00.000Z'))));
    raw.meta.onboardingDone = true;
    raw.learning = learning.normalizeLearning({
      subjects: [{ id: 's-math', name: 'Mathematik' }],
    });
    const saved = planLib.saveStudyPlanDraft({
      state: { learning: raw.learning, tasks: [] },
      draft: [{ subjectId: 's-math', examDate: '2026-12-29', topics: ['Terme und Gleichungen'] }],
      today: '2026-12-18',
      now: '2026-12-18T09:00:00.000Z',
    });
    raw.learning = saved.learning;
    raw.tasks = saved.tasks;
    const data = new Map();
    const memory = {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    };
    memory.setItem('dayclear.store.v1', JSON.stringify(raw));
    const exported = backup.buildBackup({ storage: memory, now: new Date('2026-12-18T15:00:00.000Z') });
    const text = JSON.stringify(exported);
    const validated = backup.validateBackup(JSON.parse(text));
    console.log(JSON.stringify({
      hasPlanTopic: text.includes('Terme und Gleichungen'),
      hasPlanEntry: (validated.data.store.learning.plans?.[0]?.entries?.length || 0) > 0,
      planId: validated.data.store.learning.plans?.[0]?.id || '',
      hasTask: (validated.data.store.tasks || []).some((task) => task.source === 'study-plan' && task.planId),
      hasSteps: text.includes('"step"'),
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const data = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(data.hasPlanTopic, true, 'Themenstehen in der Sicherung');
  assert.equal(data.hasPlanEntry, true, 'Einteilung steht in der Sicherung');
  assert.equal(data.hasTask, true, 'Planaufgaben stehen in der Sicherung');
  assert.ok(data.planId.length > 0);
  assert.equal(data.hasSteps, true);
});

test('Lernplan: erledigte Einheit verschenkt keinen freien Platz', () => {
  const today = '2026-12-23'; // Wednesday
  const examDate = '2026-12-28'; // Monday, rest day Sunday
  const topics = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
  let built = planLib.rebuildStudyPlanData({
    learning: makeLearning(),
    tasks: [],
    plan: { id: 'p-fit', subjectId: 's-math', examDate, topics, skipDates: [] },
    today,
  });
  assert.equal(built.plan.topics.length, 9);
  assert.equal(built.plan.entries.filter((entry) => entry.kind === 'learn').length, 9);
  const firstTask = built.tasks.find((task) => task.dueDate === today);
  const done = planLib.completeStudyPlanEntry({
    learning: built.learning,
    tasks: built.tasks,
    planId: 'p-fit',
    entryId: firstTask.planEntryId,
    now: '2026-12-23T16:00:00.000Z',
  });
  built = { ...built, tasks: done.tasks };
  const rebuilt = planLib.rebuildStudyPlanData({
    learning: built.learning,
    tasks: built.tasks,
    plan: built.plan,
    today,
  });
  const learnTopics = new Set(
    rebuilt.plan.entries.filter((entry) => entry.kind === 'learn').map((entry) => entry.topic),
  );
  for (const topic of topics) assert.equal(learnTopics.has(topic), true, `Thema ${topic} bleibt geplant`);
  assert.equal(rebuilt.plan.entries.filter((entry) => entry.kind === 'learn').length, 9);
  assert.equal(
    rebuilt.tasks.find((task) => task.id === firstTask.id)?.done,
    true,
  );
  assertNoDuplicateSlots({ entries: rebuilt.plan.entries, tasks: rebuilt.tasks });
});

test('Lernplan: Bearbeiten entfernt erledigte Themen sauber', () => {
  const today = '2026-12-23';
  const examDate = '2026-12-28';
  const learning = makeLearning();
  let built = planLib.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'p-edit',
      subjectId: 's-math',
      examDate,
      topics: ['Lineare Funktionen', 'Satz des Pythagoras'],
      skipDates: [],
    },
    today,
  });
  const firstTask = built.tasks.find((task) => !task.done);
  const firstEntry = built.plan.entries.find((entry) => entry.id === firstTask.planEntryId);
  const done = planLib.completeStudyPlanEntry({
    learning: built.learning,
    tasks: built.tasks,
    planId: 'p-edit',
    entryId: firstEntry.id,
    now: '2026-12-23T16:00:00.000Z',
  });
  built = { ...built, tasks: done.tasks };

  // The user edits the plan and removes the completed topic.
  const remaining = ['Satz des Pythagoras'];
  const edited = planLib.rebuildStudyPlanData({
    learning: built.learning,
    tasks: built.tasks,
    plan: { ...built.plan, topics: remaining },
    today,
  });
  assert.deepEqual(edited.plan.topics, remaining);
  assert.equal(
    edited.plan.entries.some((entry) => entry.topic === firstEntry.topic),
    false,
  );
  assert.equal(
    edited.tasks.some((task) => task.planEntryId === firstEntry.id),
    false,
  );
  assert.equal(edited.tasks.some((task) => task.planId === 'p-edit' && task.topic === firstEntry.topic), false);
  assert.equal(
    edited.plan.entries.some((entry) => entry.kind === 'learn' && entry.topic === remaining[0]),
    true,
  );
  assertNoDuplicateSlots({ entries: edited.plan.entries, tasks: edited.tasks });
});

test('Lernplan: Oberfläche, Datenschutz, 3 Schritte und ruhige Sprache', () => {
  const view = source('app/src/StudyPlanView.jsx');
  const today = source('app/src/StudyPlanToday.jsx');
  const practice = source('app/src/StudyPlanPractice.jsx');
  const app = readAppSource();
  const settings =
    source('app/src/PublicSettingsView.jsx') + source('app/src/settings/LegalSection.jsx');
  const legal = source('app/public/rechtliches/datenschutz/index.html');
  const css = source('app/src/public.css');
  const logic = source('app/src/studyPlan.js');

  assert.match(view, /Fächer & Prüfungsdatum/);
  assert.match(view, /Themen/);
  assert.match(view, /Plan prüfen/);
  assert.match(view, /Einrichtung in 3 Schritten/);
  assert.match(view, /Plan speichern/);
  assert.match(view, /Plan ändern/);
  assert.match(view, /Ruhetag/);
  assert.match(view, /Wiederholung ohne neue Themen/);
  assert.match(view, /Wochenende/);
  assert.match(view, /schwache Themen\s+zuerst/);
  assert.match(view, /Heute ausfallen lassen/);
  assert.match(view, /studyPlanShortfallMessage/);
  assert.match(view, /proposeTopicSelection/);
  assert.match(view, /studyPlanReviewShortfallMessage/);
  assert.match(view, /Sicherungsdatei enthalten/);
  assert.match(view, /STUDY_PLAN_NO_TIMETABLE_NOTE/);
  assert.match(view, /STUDY_PLAN_TIMETABLE_NOTE/);
  assert.match(view, /data-plan-timetable-note/);
  assert.match(view, /data-plan-day-reason/);
  assert.match(view, /hasStudyTimetable/);

  assert.match(today, /Heute im Lernplan/);
  assert.match(today, /data-study-task/);
  assert.match(today, /Jetzt üben/);
  assert.match(today, /Prüfung starten/);
  assert.match(today, /Erledigt/);
  assert.match(today, /Heute ausfallen lassen/);
  assert.match(today, /summary.tasks.slice|todayStudyTasks/);
  assert.match(practice, /Runde abgeben und bewerten/);
  assert.match(practice, /practiceNextStep/);
  assert.match(practice, /cancelPracticeSession/);
  assert.match(practice, /data-study-practice/);

  const todayPage = source('app/src/TodayPage.jsx');
  assert.match(app, /<TodayPage/);
  assert.match(todayPage, /<WeekAhead/);
  assert.match(todayPage, /hideWeekAheadOverlaps/);
  assert.match(app, /<StudyPlanView/);
  assert.match(app, /<StudyPlanPractice/);
  assert.match(app, /reconcileStudyPlans/);
  assert.match(app, /completeStudyPlanEntry/);
  assert.match(app, /studyPlanOpen/);
  assert.match(app, /initialSubjectId=\{examInitialSubjectId\}/);
  assert.match(source('app/src/ExamMode.jsx'), /completeStudyPlanTasksForExam/);

  assert.match(settings, /Dein Lernplan mit Prüfungsdaten/);
  assert.match(settings, /Dein Lernplan\s*\(Prüfungsdaten/);
  assert.match(legal, /Für den Lernplan speichert Dayclear Prüfungsdaten/);
  assert.match(legal, /Diese Angaben sind in der Sicherungsdatei enthalten/);
  assert.doesNotMatch(legal, /—/);

  assert.match(css, /\.dc-study-today\s*\{/);
  assert.match(css, /\.dc-plan-steps\s*\{/);
  assert.match(css, /\.dc-plan-topic input/);
  assert.match(css, /\.dc-practice\s*\{/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /min-height:\s*44px/);

  // Calm copy: no pressure slogans or invented success promises in the new UI.
  for (const file of [view, today, practice, logic]) {
    assert.doesNotMatch(file, /Jetzt durchziehen|schaffst du|garantiert|100\s*%|Streak|Serie/);
  }
});

// ---------------------------------------------------------------------------
// Wochenplan nach dem echten Stundenplan
// ---------------------------------------------------------------------------

const PLAN_TODAY = '2026-12-23';
const PLAN_EXAM = '2026-12-30';

function timetableLearning(extra = {}) {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik' },
      { id: 's-de', name: 'Deutsch' },
    ],
    exams: [
      { id: 'e-math', title: 'Klausur Analysis', subjectId: 's-math', date: PLAN_EXAM, type: 'klassenarbeit' },
      { id: 'e-de', title: 'Prüfung Deutsch', subjectId: 's-de', date: PLAN_EXAM, type: 'muendlich' },
    ],
    trainerTopics: [],
    plans: [],
    ...extra,
  };
}

function timetableState(extra = {}) {
  return {
    learning: timetableLearning(),
    timetable: {
      thu: [{ id: 'l-math', subject: 'Mathematik', start: '08:00', end: '09:00' }],
      fri: [{ id: 'l-de', subject: 'Deutsch', start: '08:00', end: '09:00' }],
    },
    schoolLessons: [
      { id: 'wl-1', date: '2026-12-28', subject: 'Mathematik', start: '08:00', end: '09:00' },
      { id: 'wl-cancelled', date: '2026-12-29', subject: 'Mathematik', cancelled: true },
    ],
    tasks: [],
    ...extra,
  };
}

test('Lernplan nach Stundenplan: Schultag mit Fach, freie Tage schriftliche Fächer, kurze Gründe', () => {
  const state = timetableState();
  assert.equal(planLib.hasStudyTimetable(state), true);
  assert.equal(planLib.hasStudyTimetable({ learning: timetableLearning() }), false);

  const mathTopics = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const math = planLib.buildStudyPlanEntries({
    planId: 'p-math',
    subjectId: 's-math',
    examId: 'e-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: mathTopics,
    state,
  });
  assert.equal(math.timetableUsed, true);
  const learnByDate = new Map();
  for (const entry of math.entries) {
    if (entry.kind !== 'learn') continue;
    if (!learnByDate.has(entry.date)) learnByDate.set(entry.date, []);
    learnByDate.get(entry.date).push(entry.topic);
  }
  // Thursday (regular timetable) and Monday (WebUntis) have Mathematik in school.
  assert.ok(learnByDate.has('2026-12-24'), 'Mathematik am Donnerstag in der Schule braucht Themen.');
  assert.ok(learnByDate.has('2026-12-28'), 'WebUntis-Stunde am Montag braucht Themen.');
  // Friday has Deutsch, not Mathematik: no new Mathematik topics there.
  assert.equal(learnByDate.has('2026-12-25'), false);
  // Never on the exam day. A cancelled WebUntis lesson makes the day free
  // (rest day), so only review/final entries are allowed there.
  assert.equal(math.entries.some((entry) => entry.date === PLAN_EXAM), false);
  assert.equal(
    math.entries.filter((entry) => entry.date === '2026-12-29').every((entry) => entry.kind !== 'learn'),
    true,
  );

  const calendar = planLib.studyPlanCalendar(
    {
      subjectId: 's-math',
      examId: 'e-math',
      examDate: PLAN_EXAM,
      skipDates: [],
      pauseDates: math.pauseDates,
      entries: math.entries,
    },
    PLAN_TODAY,
    { state, subjectName: 'Mathematik' },
  );
  const reason = (date) => calendar.find((day) => day.date === date)?.reason || '';
  assert.equal(reason('2026-12-24'), 'Mathematik ist morgen in der Schule');
  assert.equal(reason('2026-12-28'), 'Mathematik ist am Montag in der Schule');
  assert.equal(reason('2026-12-26'), 'frei, deshalb schriftliches Fach');
  assert.equal(reason('2026-12-25'), 'Mathematik ist nicht in der Schule');
  assert.equal(reason('2026-12-29'), 'frei, deshalb schriftliches Fach');
  assert.equal(calendar.some((day) => day.date === PLAN_EXAM), false);

  // Free day comes before a school day without this subject for a written exam.
  const freeState = timetableState({
    timetable: { thu: [{ id: 'l-de', subject: 'Deutsch' }] },
    schoolLessons: [],
  });
  const writtenFree = planLib.buildStudyPlanEntries({
    planId: 'p-math-free',
    subjectId: 's-math',
    examId: 'e-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['Satz des Pythagoras', 'Terme'],
    state: freeState,
  });
  assert.deepEqual(
    [
      ...new Set(
        writtenFree.entries.filter((entry) => entry.kind === 'learn').map((entry) => entry.date),
      ),
    ],
    ['2026-12-23'],
  );
  const freeCalendar = planLib.studyPlanCalendar(
    {
      subjectId: 's-math',
      examId: 'e-math',
      examDate: PLAN_EXAM,
      skipDates: [],
      pauseDates: writtenFree.pauseDates,
      entries: writtenFree.entries,
    },
    PLAN_TODAY,
    { state: freeState, subjectName: 'Mathematik' },
  );
  assert.equal(
    freeCalendar.find((day) => day.date === '2026-12-23').reason,
    'frei, deshalb schriftliches Fach',
  );

  // Oral exam subject: goes to the school day with the subject, not the free day.
  const oral = planLib.buildStudyPlanEntries({
    planId: 'p-de',
    subjectId: 's-de',
    examId: 'e-de',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['Gedichtanalyse', 'Sprachbilder'],
    state: freeState,
  });
  assert.deepEqual(
    [
      ...new Set(
        oral.entries.filter((entry) => entry.kind === 'learn').map((entry) => entry.date),
      ),
    ],
    ['2026-12-24'],
  );
  const oralCalendar = planLib.studyPlanCalendar(
    {
      subjectId: 's-de',
      examId: 'e-de',
      examDate: PLAN_EXAM,
      skipDates: [],
      pauseDates: oral.pauseDates,
      entries: oral.entries,
    },
    PLAN_TODAY,
    { state: freeState, subjectName: 'Deutsch' },
  );
  assert.equal(
    oralCalendar.find((day) => day.date === '2026-12-24').reason,
    'Deutsch ist morgen in der Schule',
  );
  assert.equal(
    oralCalendar.find((day) => day.date === '2026-12-23').reason,
    'frei, deshalb mündliches Fach',
  );
});

test('Lernplan nach Stundenplan: nie am Prüfungstag dieses Fachs, ohne Stundenplan wie bisher', () => {
  const state = timetableState({
    learning: timetableLearning({
      exams: [
        { id: 'e-math', title: 'Klausur Analysis', subjectId: 's-math', date: PLAN_EXAM, type: 'klassenarbeit' },
        { id: 'e-math-2', title: 'Test Wahrscheinlichkeit', subjectId: 's-math', date: '2026-12-26', type: 'test' },
      ],
    }),
  });
  const built = planLib.buildStudyPlanEntries({
    planId: 'p-ban',
    subjectId: 's-math',
    examId: 'e-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['A', 'B', 'C', 'D', 'E', 'F'],
    state,
  });
  assert.equal(built.entries.some((entry) => entry.date === '2026-12-26'), false);
  assert.equal(built.entries.some((entry) => entry.date === PLAN_EXAM), false);
  assert.equal(built.entries.some((entry) => entry.topic === 'F'), true);
  assert.equal(planLib.isWrittenExamType('klassenarbeit'), true);
  assert.equal(planLib.isWrittenExamType('test'), true);
  assert.equal(planLib.isWrittenExamType('mündlich'), false);
  assert.equal(planLib.isWrittenExamType('Präsentation'), false);

  // Without a timetable everything stays as before and the app says so.
  const without = planLib.buildStudyPlanEntries({
    planId: 'p-plain',
    subjectId: 's-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['A', 'B', 'C'],
    state: { learning: timetableLearning() },
  });
  const baseline = planLib.buildStudyPlanEntries({
    planId: 'p-plain',
    subjectId: 's-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['A', 'B', 'C'],
  });
  assert.equal(without.timetableUsed, false);
  assert.deepEqual(without.entries, baseline.entries);
  assert.equal(
    planLib.STUDY_PLAN_NO_TIMETABLE_NOTE,
    'Kein Stundenplan vorhanden, deshalb rechnet der Plan ohne Stundenplan.',
  );
  const plainCalendar = planLib.studyPlanCalendar(
    {
      subjectId: 's-math',
      examDate: PLAN_EXAM,
      skipDates: [],
      pauseDates: baseline.pauseDates,
      entries: baseline.entries,
    },
    PLAN_TODAY,
    { state: { learning: timetableLearning() }, subjectName: 'Mathematik' },
  );
  assert.equal(plainCalendar.every((day) => day.reason === ''), true);
});

test('Lernplan nach Stundenplan: Foto-Wochen sind eine gültige Stundenplan-Quelle, wenn nichts anderes da ist', () => {
  const state = {
    learning: timetableLearning(),
    timetable: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    schoolLessons: [],
    timetableWeeks: [
      { id: 'tw-1', week: 'A', day: 'thu', subject: 'Mathematik', start: '08:00', end: '09:00' },
      { id: 'tw-2', week: 'B', day: 'fri', subject: 'Deutsch', start: '08:00', end: '09:00' },
    ],
    tasks: [],
  };
  assert.equal(planLib.hasStudyTimetable(state), true);
  const built = planLib.buildStudyPlanEntries({
    planId: 'p-photo',
    subjectId: 's-math',
    examId: 'e-math',
    examDate: PLAN_EXAM,
    today: PLAN_TODAY,
    topics: ['Satz des Pythagoras', 'Terme'],
    state,
  });
  assert.equal(built.timetableUsed, true);
  assert.deepEqual(
    [...new Set(built.entries.filter((entry) => entry.kind === 'learn').map((entry) => entry.date))],
    ['2026-12-24'],
  );
  const calendar = planLib.studyPlanCalendar(
    {
      subjectId: 's-math',
      examId: 'e-math',
      examDate: PLAN_EXAM,
      skipDates: [],
      pauseDates: built.pauseDates,
      entries: built.entries,
    },
    PLAN_TODAY,
    { state, subjectName: 'Mathematik' },
  );
  assert.equal(
    calendar.find((day) => day.date === '2026-12-24').reason,
    'Mathematik ist morgen in der Schule',
  );

  // With regular or WebUntis timetable data the plan keeps using that source.
  assert.equal(planLib.hasStudyTimetable(timetableState()), true);
});
