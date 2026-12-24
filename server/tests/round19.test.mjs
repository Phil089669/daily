import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const simulation = await import('../../app/src/examSimulation.js');
const grades = await import('../../src/lib/grades.js');
const { normalizeLearning } = await import('../../src/lib/learning.js');
const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');

const T0 = Date.UTC(2026, 11, 24, 9, 0, 0);
const NOW = '2026-12-24T09:00:00.000Z';

const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

function makeLearning() {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik' },
      { id: 's-phys', name: 'Physik' },
      { id: 's-empty', name: 'Leerfach' },
    ],
    library: [
      {
        id: 'lib-quiz-math',
        kind: 'quiz',
        title: 'Quiz Mathematik',
        subjectId: 's-math',
        questions: [
          {
            id: 'q1',
            type: 'open',
            topic: 'Ableitungsregeln',
            prompt: 'Quizfrage, die nicht aus dem Trainer kommt?',
            answer: 'Quizantwort',
            points: 9,
          },
        ],
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'lib-mock-math',
        kind: 'mock',
        origin: 'trainer',
        title: 'Abschlussprüfung Mathematik',
        subjectId: 's-math',
        subjectName: 'Mathematik',
        topic: '',
        createdAt: '2026-12-24T08:00:00.000Z',
        updatedAt: '2026-12-24T08:00:00.000Z',
        tasks: [
          {
            id: 'T1',
            topic: 'Ableitungsregeln',
            prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
            answer: "f'(x) = n · x^(n−1)",
            explanation: 'Potenzregel',
            points: 6,
          },
          {
            id: 'T2',
            topic: 'Kettenregel',
            prompt: 'Wie lautet die Kettenregel?',
            answer: "f'(g(x)) · g'(x)",
            explanation: '',
            points: 5,
          },
          {
            id: 'T3',
            topic: 'Nullstellen',
            prompt: 'Was ist eine Nullstelle?',
            answer: 'Ein x-Wert, bei dem der Funktionswert null ist.',
            explanation: '',
            points: 4,
          },
        ],
      },
      {
        id: 'lib-probeklausur-math',
        kind: 'mock',
        origin: 'ai',
        title: 'Probeklausur Mathematik',
        subjectId: 's-math',
        subjectName: 'Mathematik',
        topic: 'Ableitungsregeln',
        createdAt: '2026-12-24T12:30:00.000Z',
        updatedAt: '2026-12-24T12:30:00.000Z',
        tasks: [
          {
            id: 'Q1',
            topic: 'Ableitungsregeln',
            prompt: 'Frage aus gespeicherter Probeklausur, nicht aus dem Trainer?',
            answer: 'Probeklausurantwort',
            points: 11,
          },
        ],
      },
      {
        id: 'lib-mock-phys',
        kind: 'mock',
        origin: 'trainer',
        title: 'Abschlussprüfung Physik',
        subjectId: 's-phys',
        subjectName: 'Physik',
        topic: '',
        createdAt: NOW,
        updatedAt: NOW,
        tasks: [
          {
            id: 'P1',
            topic: 'Felder',
            prompt: 'Was ist die elektrische Feldstärke?',
            answer: 'Kraft pro Ladung.',
            explanation: '',
            points: 7,
          },
        ],
      },
    ],
    trainerAttempts: [
      {
        id: 'tr-1',
        subjectId: 's-math',
        topic: 'Ableitungsregeln',
        prompt: 'Was gibt die Ableitung an der Stelle x an?',
        answer: 'Die Steigung der Tangente an dieser Stelle.',
        explanation: '',
        points: 3,
        completedAt: '2026-12-24T09:00:00.000Z',
      },
      {
        id: 'tr-2',
        subjectId: 's-math',
        topic: 'Extremstellen',
        prompt: 'Was gilt an einer Extremstelle?',
        answer: 'Die erste Ableitung ist null.',
        explanation: '',
        points: 5,
        completedAt: '2026-12-24T10:00:00.000Z',
      },
      {
        id: 'tr-3',
        subjectId: 's-math',
        topic: 'Ableitungsregeln',
        prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
        answer: 'Doppelte Aufgabe mit anderer Antwort',
        explanation: '',
        points: 9,
        completedAt: '2026-12-24T11:00:00.000Z',
      },
    ],
    mockAttempts: [
      {
        id: 'mock-1',
        subjectId: 's-math',
        tasks: [
          {
            id: 'M1',
            topic: 'Ableitungsregeln',
            prompt: 'Frage aus der Probeprüfung, nicht aus dem Trainer?',
            answer: 'Probeprüfungsantwort',
            points: 8,
          },
        ],
      },
    ],
    gradeHistory: [],
  };
}

function openTask(id, topic, prompt, answer, points) {
  return { id, type: 'open', topic, prompt, answer, points };
}

function mcTask(id, topic, prompt, options, correctIndex, points) {
  return {
    id,
    type: 'mc',
    topic,
    prompt,
    options,
    correctIndex,
    answer: options[correctIndex],
    points,
  };
}

test('Runde 19: Aufgabenpool kommt nur aus vorhandenen Prüfungstrainer-Aufgaben des Fachs und behält die Punkte', () => {
  const pool = simulation.buildSimulationPool(makeLearning(), 's-math');
  assert.equal(pool.subject.name, 'Mathematik');
  const prompts = pool.tasks.map((task) => task.prompt);
  assert.equal(prompts.includes('Quizfrage, die nicht aus dem Trainer kommt?'), false);
  assert.equal(prompts.includes('Frage aus der Probeprüfung, nicht aus dem Trainer?'), false);
  assert.equal(prompts.includes('Frage aus gespeicherter Probeklausur, nicht aus dem Trainer?'), false);
  assert.equal(prompts.length, 5, 'Doppelte Trainer-Aufgabe wird nur einmal gezählt');
  assert.deepEqual(
    pool.tasks.map((task) => task.points),
    [6, 5, 4, 5, 3],
    'Punkte pro Aufgabe bleiben wie im Prüfungstrainer gespeichert',
  );
  assert.equal(pool.totalPoints, 23);
  assert.deepEqual(
    pool.topics.map((topic) => [topic.title, topic.taskCount, topic.totalPoints]),
    [
      ['Ableitungsregeln', 2, 9],
      ['Extremstellen', 1, 5],
      ['Kettenregel', 1, 5],
      ['Nullstellen', 1, 4],
    ],
  );
  assert.equal(
    pool.tasks.every((task) => task.origin === 'stored' && task.source === 'trainer'),
    true,
  );
  assert.equal(simulation.buildSimulationPool(makeLearning(), 's-empty').tasks.length, 0);
  assert.equal(simulation.buildSimulationPool(makeLearning(), 'fehlt').subject, null);

  const exactLearning = makeLearning();
  exactLearning.library.push({
    id: 'lib-mock-points',
    kind: 'mock',
    origin: 'trainer',
    title: 'Abschlussprüfung Physik Zusatz',
    subjectId: 's-phys',
    subjectName: 'Physik',
    topic: '',
    createdAt: '2026-12-24T12:00:00.000Z',
    updatedAt: '2026-12-24T12:00:00.000Z',
    tasks: [
      { id: 'X1', topic: 'Felder', prompt: 'Aufgabe mit 25 Punkten?', answer: 'Ladung', points: 25 },
      { id: 'X2', topic: 'Felder', prompt: 'Aufgabe mit 20,5 Punkten?', answer: 'Feld', points: 20.5 },
      { id: 'X3', topic: 'Felder', prompt: 'Aufgabe mit 0 Punkten?', answer: 'Null', points: 0 },
      { id: 'X4', topic: 'Felder', prompt: 'Aufgabe ohne Punkte?', answer: 'Leer' },
    ],
  });
  const exactPool = simulation.buildSimulationPool(exactLearning, 's-phys');
  assert.equal(exactPool.tasks.some((task) => task.prompt === 'Aufgabe mit 0 Punkten?'), false);
  assert.equal(exactPool.tasks.some((task) => task.prompt === 'Aufgabe ohne Punkte?'), false);
  assert.deepEqual(
    exactPool.tasks.map((task) => [task.prompt, task.points]),
    [
      ['Aufgabe mit 25 Punkten?', 25],
      ['Aufgabe mit 20,5 Punkten?', 20.5],
      ['Was ist die elektrische Feldstärke?', 7],
    ],
    'Gespeicherte Punkte bleiben unverändert; ungültige Aufgaben werden übersprungen statt mit erfundenen Punkten ergänzt',
  );
  assert.equal(exactPool.totalPoints, 52.5);
  assert.equal(simulation.isTrainerLibraryArtifact({ kind: 'mock', origin: 'trainer' }), true);
  assert.equal(
    simulation.isTrainerLibraryArtifact({ kind: 'mock', origin: 'mock-exam', title: 'Abschlussprüfung Mathematik' }),
    false,
    'Ausdrücklich als Probeklausur markierte Artefakte bleiben außen vor',
  );
});

test('Runde 19: Setup validiert Fach, Thema, Anzahl oder erreichbare Punkte und Zeit bis 180 Minuten', () => {
  const learning = makeLearning();
  const byCount = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    topic: 'all',
    mode: 'count',
    taskCount: 2,
    durationMinutes: 45,
  });
  assert.equal(byCount.ok, true);
  assert.equal(byCount.tasks.length, 2);
  assert.equal(byCount.durationMinutes, 45);
  assert.equal(
    byCount.totalPoints,
    byCount.tasks.reduce((sum, task) => sum + task.points, 0),
    'Summe entspricht den Punkten der gewählten Aufgaben',
  );
  assert.deepEqual(
    simulation.simulationPointOptions(simulation.buildSimulationPool(learning, 's-math').tasks),
    [
      { points: 6, taskCount: 1 },
      { points: 11, taskCount: 2 },
      { points: 15, taskCount: 3 },
      { points: 20, taskCount: 4 },
      { points: 23, taskCount: 5 },
    ],
  );

  const byPoints = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    topic: 'all',
    mode: 'points',
    targetPoints: 15,
    durationMinutes: 180,
  });
  assert.equal(byPoints.ok, true);
  assert.equal(byPoints.durationMinutes, 180);
  assert.equal(byPoints.tasks.length, 3);
  assert.equal(byPoints.totalPoints, 15);
  assert.equal(
    byPoints.tasks.every((task) => [6, 5, 4].includes(task.points)),
    true,
  );

  const invalidPoints = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    mode: 'points',
    targetPoints: 12,
    durationMinutes: 45,
  });
  assert.equal(invalidPoints.ok, false);
  assert.match(invalidPoints.error, /erreichbaren Punktewert/);

  const oneTopic = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    topic: 'Kettenregel',
    mode: 'count',
    taskCount: 1,
    durationMinutes: 20,
  });
  assert.equal(oneTopic.ok, true);
  assert.equal(oneTopic.tasks.length, 1);
  assert.equal(oneTopic.tasks[0].topic, 'Kettenregel');
  assert.equal(oneTopic.topicTitle, 'Kettenregel');

  const tooMany = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    topic: 'Kettenregel',
    mode: 'count',
    taskCount: 2,
    durationMinutes: 20,
  });
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.error, /zwischen 1 und 1 Aufgaben/);

  const tooLong = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    mode: 'count',
    taskCount: 1,
    durationMinutes: 181,
  });
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /zwischen 1 und 180 Minuten/);
  const tooShort = simulation.validateSimulationSetup({
    learning,
    subjectId: 's-math',
    mode: 'count',
    taskCount: 1,
    durationMinutes: 0,
  });
  assert.equal(tooShort.ok, false);
  assert.equal(simulation.normalizeSimulationDuration(180), 180);
  assert.equal(simulation.normalizeSimulationDuration(181), null);

  const withoutSubject = simulation.validateSimulationSetup({ learning, subjectId: '' });
  assert.equal(withoutSubject.ok, false);
  assert.match(withoutSubject.error, /wähle ein Fach/);

  const withoutTasks = simulation.validateSimulationSetup({ learning, subjectId: 's-empty' });
  assert.equal(withoutTasks.ok, false);
  assert.match(withoutTasks.error, /noch keine Aufgaben im Prüfungstrainer/);
});

test('Runde 19: Notenschlüssel ist offen und jede Prozentgrenze ergibt die richtige Note', () => {
  assert.deepEqual(
    grades.GRADE_SCALE.map((entry) => [entry.minPercent, entry.grade, entry.label]),
    [
      [92, 1, 'sehr gut'],
      [81, 2, 'gut'],
      [67, 3, 'befriedigend'],
      [50, 4, 'ausreichend'],
      [30, 5, 'mangelhaft'],
      [0, 6, 'ungenügend'],
    ],
  );
  const cases = [
    [100, 1],
    [92, 1],
    [91, 2],
    [81, 2],
    [80, 3],
    [67, 3],
    [66, 4],
    [50, 4],
    [49, 5],
    [30, 5],
    [29, 6],
    [0, 6],
  ];
  for (const [percent, expected] of cases) {
    assert.equal(grades.gradeForPercent(percent).grade, expected, `${percent} % muss Note ${expected} sein`);
  }
});

test('Runde 19: Punkte und Note der Simulation werden aus den Aufgabenantworten berechnet', () => {
  const tasks = [
    mcTask('M1', 'Ableitungsregeln', '2 + 2?', ['3', '4'], 1, 1),
    mcTask('M2', 'Kettenregel', 'Äußere mal innere Ableitung?', ['Ja', 'Nein'], 0, 1),
    mcTask('M3', 'Nullstellen', 'f(x) = 0 setzen?', ['Nein', 'Ja'], 1, 1),
  ];
  const base = simulation.createSimulationSession({
    subject: { id: 's-math', name: 'Mathematik' },
    subjectName: 'Mathematik',
    tasks,
    durationMinutes: 30,
    startedAtMs: T0,
  });
  assert.equal(base.totalPoints, 3);

  let twoRight = base;
  twoRight = simulation.setSimulationAnswer(twoRight, base.tasks[0].id, '1');
  twoRight = simulation.setSimulationAnswer(twoRight, base.tasks[1].id, '0');
  twoRight = simulation.setSimulationAnswer(twoRight, base.tasks[2].id, '0');
  const partial = simulation.gradeSimulationSession(twoRight, {
    nowMs: T0 + 30_000,
    completedAt: '2026-12-24T09:00:30.000Z',
  });
  assert.equal(partial.earnedPoints, 2);
  assert.equal(partial.totalPoints, 3);
  assert.equal(partial.percent, 67);
  assert.equal(partial.grade, 3);
  assert.equal(partial.gradeLabel, 'befriedigend');
  assert.equal(partial.title, 'Prüfungssimulation: Mathematik');
  assert.equal(partial.tasks.length, 3);

  let allRight = base;
  allRight = simulation.setSimulationAnswer(allRight, base.tasks[0].id, '1');
  allRight = simulation.setSimulationAnswer(allRight, base.tasks[1].id, '0');
  allRight = simulation.setSimulationAnswer(allRight, base.tasks[2].id, '1');
  const full = simulation.gradeSimulationSession(allRight, { nowMs: T0 + 60_000 });
  assert.equal(full.earnedPoints, 3);
  assert.equal(full.percent, 100);
  assert.equal(full.grade, 1);

  let allWrong = base;
  allWrong = simulation.setSimulationAnswer(allWrong, base.tasks[0].id, '0');
  allWrong = simulation.setSimulationAnswer(allWrong, base.tasks[1].id, '1');
  allWrong = simulation.setSimulationAnswer(allWrong, base.tasks[2].id, '0');
  const failed = simulation.gradeSimulationSession(allWrong, { nowMs: T0 + 60_000 });
  assert.equal(failed.earnedPoints, 0);
  assert.equal(failed.percent, 0);
  assert.equal(failed.grade, 6, 'Beantwortet, aber 0 Punkte ergibt Note 6');

  const blank = simulation.gradeSimulationSession(base, { nowMs: T0 + 60_000 });
  assert.equal(blank.earnedPoints, 0);
  assert.equal(blank.percent, 0);
  assert.equal(blank.grade, null, 'Ohne Antwort keine erfundene Note');
  assert.equal(blank.tasks.every((task) => task.empty === true), true);

  const openBase = simulation.createSimulationSession({
    subject: { id: 's-math', name: 'Mathematik' },
    subjectName: 'Mathematik',
    tasks: [
      openTask(
        'O1',
        'Ableitungsregeln',
        'Wie lautet die Potenzregel?',
        "f'(x) = n · x^(n−1)",
        6,
      ),
    ],
    durationMinutes: 20,
    startedAtMs: T0,
  });
  const correctOpen = simulation.gradeSimulationSession(
    simulation.setSimulationAnswer(openBase, openBase.tasks[0].id, "f'(x) = n · x^(n−1)"),
    { nowMs: T0 + 20_000 },
  );
  assert.equal(correctOpen.earnedPoints, 6);
  assert.equal(correctOpen.percent, 100);
  assert.equal(correctOpen.grade, 1);
  const wrongOpen = simulation.gradeSimulationSession(
    simulation.setSimulationAnswer(openBase, openBase.tasks[0].id, 'Weiß ich nicht.'),
    { nowMs: T0 + 20_000 },
  );
  assert.equal(wrongOpen.earnedPoints, 0);
  assert.equal(wrongOpen.grade, 6);
});

test('Runde 19: Themenauswertung trennt, was saß, von den schwächsten Themen', () => {
  const tasks = [
    { id: 'A1', topic: 'Ableitungsregeln', points: 6, earnedPoints: 6 },
    { id: 'A2', topic: 'Ableitungsregeln', points: 4, earnedPoints: 4 },
    { id: 'A3', topic: 'Kettenregel', points: 5, earnedPoints: 2 },
    { id: 'A4', topic: 'Nullstellen', points: 4, earnedPoints: 0 },
  ];
  const results = simulation.buildSimulationTopicResults(tasks);
  assert.deepEqual(
    results.map((entry) => [entry.title, entry.percent, entry.strong]),
    [
      ['Nullstellen', 0, false],
      ['Kettenregel', 40, false],
      ['Ableitungsregeln', 100, true],
    ],
  );
  const summary = simulation.simulationResultSummary({
    percent: 60,
    grade: 4,
    earnedPoints: 12,
    totalPoints: 19,
    tasks,
  });
  assert.equal(summary.strongTopics.length, 1);
  assert.equal(summary.strongTopics[0].title, 'Ableitungsregeln');
  assert.equal(summary.weakTopics[0].title, 'Nullstellen', 'Schwächstes Thema steht vorn');
  assert.equal(summary.gradeLabel, 'ausreichend');
  assert.equal(summary.percent, 60);
});

test('Runde 19: Zeitablauf liefert klare Warnungen und gibt bei 0 automatisch ab', () => {
  const session = simulation.createSimulationSession({
    subject: { id: 's-math', name: 'Mathematik' },
    subjectName: 'Mathematik',
    tasks: [
      openTask('O1', 'Ableitungsregeln', 'Frage eins?', 'Antwort eins', 5),
      openTask('O2', 'Kettenregel', 'Frage zwei?', 'Antwort zwei', 5),
    ],
    durationMinutes: 10,
    startedAtMs: T0,
  });
  assert.equal(session.endAtMs, T0 + 10 * 60 * 1000);

  const start = simulation.simulationClock(session, T0);
  assert.equal(start.remainingSeconds, 600);
  assert.equal(start.usedSeconds, 0);
  assert.equal(start.level, 'none');
  assert.equal(start.tone, 'normal');
  assert.equal(start.warningText, '');
  assert.equal(start.expired, false);
  assert.equal(simulation.shouldAutoSubmitSimulation(session, T0 + 599_000), false);

  const justOverFive = simulation.simulationClock(session, T0 + 299_000);
  assert.equal(justOverFive.remainingSeconds, 301);
  assert.equal(justOverFive.level, 'none');

  const fiveMinutes = simulation.simulationClock(session, T0 + 300_000);
  assert.equal(fiveMinutes.remainingSeconds, 300);
  assert.equal(fiveMinutes.level, '5min');
  assert.equal(fiveMinutes.tone, 'yellow');
  assert.match(fiveMinutes.warningText, /5 Minuten/);
  assert.equal(fiveMinutes.expired, false);

  const sixtyOne = simulation.simulationClock(session, T0 + 539_000);
  assert.equal(sixtyOne.remainingSeconds, 61);
  assert.equal(sixtyOne.level, '5min');

  const oneMinute = simulation.simulationClock(session, T0 + 540_000);
  assert.equal(oneMinute.remainingSeconds, 60);
  assert.equal(oneMinute.level, '1min');
  assert.equal(oneMinute.tone, 'red');
  assert.match(oneMinute.warningText, /1 Minute/);
  assert.equal(oneMinute.expired, false);

  const over = simulation.simulationClock(session, T0 + 600_000);
  assert.equal(over.remainingSeconds, 0);
  assert.equal(over.level, 'over');
  assert.equal(over.tone, 'over');
  assert.equal(over.expired, true);
  assert.match(over.warningText, /Zeit abgelaufen/);
  assert.equal(simulation.shouldAutoSubmitSimulation(session, T0 + 600_000), true);
  assert.equal(simulation.shouldAutoSubmitSimulation({ ...session, phase: 'result' }, T0 + 600_000), false);

  const timed = simulation.gradeSimulationSession(session, {
    nowMs: T0 + 650_000,
    completedAt: '2026-12-24T09:10:50.000Z',
    submittedBecause: 'time',
  });
  assert.equal(timed.submittedBecause, 'time');
  assert.equal(timed.timeUsedSeconds, 600, 'Die Uhrzeit wird auf die Dauer begrenzt');
  assert.equal(timed.grade, null);
});

test('Runde 19: Zwischenstand mit Antworten, Aufgabenwechsel und Zeit pro Aufgabe überlebt das Neuladen', () => {
  const tasks = [
    openTask('O1', 'Ableitungsregeln', 'Frage eins?', 'Steigung der Tangente', 6),
    openTask('O2', 'Kettenregel', 'Frage zwei?', 'Äußere mal innere Ableitung', 4),
  ];
  const started = simulation.createSimulationSession({
    subject: { id: 's-math', name: 'Mathematik' },
    subjectName: 'Mathematik',
    topic: 'all',
    topicTitle: 'Alle Themen',
    tasks,
    durationMinutes: 15,
    startedAtMs: T0,
  });
  let running = simulation.setSimulationAnswer(
    started,
    started.tasks[0].id,
    'Steigung der Tangente\r\n  Zweite Zeile ',
  );
  assert.equal(
    running.answers[started.tasks[0].id],
    'Steigung der Tangente\n  Zweite Zeile ',
    'Leerzeichen und Zeilenumbrüche bleiben beim Tippen erhalten',
  );
  running = simulation.switchSimulationTask(running, 1, T0 + 65_000);
  running = simulation.setSimulationAnswer(running, started.tasks[1].id, 'Äußere mal innere Ableitung');
  assert.equal(running.timeByTask[started.tasks[0].id], 65);
  assert.equal(running.currentIndex, 1);

  const storage = memory();
  assert.equal(simulation.saveActiveSimulation(running, storage), true);
  const loaded = simulation.loadActiveSimulation(storage, T0 + 125_000);
  assert.ok(loaded);
  assert.equal(loaded.id, started.id);
  assert.equal(loaded.subjectName, 'Mathematik');
  assert.equal(loaded.durationMinutes, 15);
  assert.equal(loaded.endAtMs, started.endAtMs);
  assert.equal(loaded.currentIndex, 1);
  assert.equal(loaded.taskCount, undefined);
  assert.equal(loaded.tasks.length, 2);
  assert.equal(loaded.tasks[0].points, 6);
  assert.equal(loaded.tasks[1].points, 4);
  assert.equal(
    loaded.answers[started.tasks[0].id],
    'Steigung der Tangente\n  Zweite Zeile ',
    'Leerzeichen und Zeilenumbrüche überleben das Neuladen',
  );
  assert.equal(loaded.answers[started.tasks[1].id], 'Äußere mal innere Ableitung');
  assert.equal(loaded.timeByTask[started.tasks[0].id], 65);
  assert.equal(
    loaded.activeSinceMs,
    T0 + 125_000,
    'Zeit zwischen Speichern und Neuladen wird keiner Aufgabe gutgeschrieben',
  );
  assert.equal(simulation.simulationAnswerCount(loaded), 2);

  const resumed = simulation.switchSimulationTask(loaded, 0, T0 + 185_000);
  assert.equal(
    resumed.timeByTask[started.tasks[1].id],
    60,
    'Nur die aktive Zeit nach dem Wiederherstellen zählt',
  );
  const graded = simulation.gradeSimulationSession(resumed, {
    nowMs: T0 + 185_000,
    completedAt: '2026-12-24T09:03:05.000Z',
  });
  assert.equal(graded.tasks[0].timeSeconds, 65);
  assert.equal(graded.tasks[1].timeSeconds, 60);
  assert.equal(graded.timeUsedSeconds, 185);
  assert.equal(graded.tasks[0].earnedPoints, 6);
  assert.equal(graded.tasks[1].earnedPoints, 4);
  assert.equal(graded.percent, 100);
  assert.equal(graded.grade, 1);

  assert.equal(simulation.clearActiveSimulation(storage), true);
  assert.equal(simulation.loadActiveSimulation(storage), null);
  assert.equal(simulation.saveActiveSimulation({ ...running, phase: 'result' }, storage), false);

  const broken = memory({ [simulation.SIMULATION_ACTIVE_KEY]: '{kaputt' });
  assert.equal(simulation.loadActiveSimulation(broken), null);
  const empty = memory({
    [simulation.SIMULATION_ACTIVE_KEY]: JSON.stringify({ phase: 'running', id: 'x', tasks: [] }),
  });
  assert.equal(simulation.loadActiveSimulation(empty), null);
  const partiallyInvalid = memory({
    [simulation.SIMULATION_ACTIVE_KEY]: JSON.stringify({
      ...running,
      currentIndex: 99,
      answers: { [started.tasks[0].id]: 42 },
    }),
  });
  const normalized = simulation.loadActiveSimulation(partiallyInvalid);
  assert.equal(normalized.currentIndex, 1, 'Index wird sicher begrenzt');
  assert.equal(normalized.answers[started.tasks[0].id] ?? '', '', 'Ungültige Antwort wird verworfen');

  const pendingStorage = memory();
  assert.equal(
    simulation.savePendingSimulation({ attempt: graded, submittedBecause: 'time' }, pendingStorage),
    true,
  );
  const pending = simulation.loadPendingSimulation(pendingStorage);
  assert.equal(pending.attempt.id, graded.id);
  assert.equal(pending.submittedBecause, 'time');
  assert.equal(pending.attempt.tasks.length, 2);
  assert.equal(simulation.clearPendingSimulation(pendingStorage), true);
  assert.equal(simulation.loadPendingSimulation(pendingStorage), null);
  assert.equal(simulation.savePendingSimulation({ attempt: null }, pendingStorage), false);
});

test('Runde 19: Ergebnis landet erst nach Bestätigung in der Notenübersicht (Notenverlauf)', () => {
  const tasks = [
    mcTask('M1', 'Ableitungsregeln', '2 + 2?', ['3', '4'], 1, 2),
    mcTask('M2', 'Kettenregel', 'Kettenregel nötig?', ['Nein', 'Ja'], 1, 3),
    mcTask('M3', 'Nullstellen', 'f(x) = 0 setzen?', ['Ja', 'Nein'], 0, 5),
  ];
  const session = simulation.createSimulationSession({
    subject: { id: 's-math', name: 'Mathematik' },
    subjectName: 'Mathematik',
    tasks,
    durationMinutes: 45,
    startedAtMs: T0,
  });
  let answered = session;
  for (const task of session.tasks) {
    answered = simulation.setSimulationAnswer(answered, task.id, String(task.correctIndex));
  }
  const attempt = simulation.gradeSimulationSession(answered, {
    nowMs: T0 + 90_000,
    completedAt: '2026-12-24T09:01:30.000Z',
  });
  assert.equal(attempt.earnedPoints, 10);
  assert.equal(attempt.totalPoints, 10);
  assert.equal(attempt.percent, 100);
  assert.equal(attempt.grade, 1);

  const learning = normalizeLearning(makeLearning());
  assert.equal(simulation.simulationResultSaved(learning, attempt.id), false);
  assert.equal((learning.gradeHistory || []).length, 0);

  const saved = simulation.applySimulationAttempt(learning, attempt);
  assert.equal(simulation.simulationResultSaved(saved, attempt.id), true);
  assert.equal(
    saved.mockAttempts.length,
    learning.mockAttempts.length,
    'Kein zusätzlicher Probeprüfungs-Versuch',
  );
  assert.equal(saved.gradeHistory.length, 1);
  const entry = saved.gradeHistory[0];
  assert.equal(entry.kind, 'mock');
  assert.equal(entry.attemptId, attempt.id);
  assert.equal(entry.title, 'Prüfungssimulation: Mathematik');
  assert.equal(entry.totalPoints, 10);
  assert.equal(entry.earnedPoints, 10);
  assert.equal(entry.percent, 100);
  assert.equal(entry.grade, 1);
  assert.equal(entry.tasks.length, 3);
  assert.equal(entry.tasks[0].earnedPoints, 2);
  assert.equal(entry.tasks[2].earnedPoints, 5);

  const again = simulation.applySimulationAttempt(saved, attempt);
  assert.equal(again.gradeHistory.length, 1, 'Doppelte Bestätigung erzeugt keinen zweiten Eintrag');
  assert.equal(simulation.applySimulationAttempt(saved, { tasks: [] }).gradeHistory.length, 1);
});

test('Runde 19: UI und CSS verankern Vollbild, Timer-Warnung, Rückfrage, Barrierefreiheit und mobile Nutzung', () => {
  const view = read('app/src/FinalExamView.jsx');
  assert.match(view, /import ExamSimulation from '\.\/ExamSimulation\.jsx';/);
  assert.equal(
    (view.match(/<ExamSimulation/g) || []).length,
    2,
    'Die Simulation steht in beiden Zweigen der Abschlussprüfung (mit und ohne Prüfungsdatum)',
  );

  const component = read('app/src/ExamSimulation.jsx');
  for (const snippet of [
    'aria-modal="true"',
    'role="timer"',
    'role="alert"',
    'role="progressbar"',
    'data-exam-sim-grade-table',
    'GRADE_SCALE.map',
    'data-exam-sim-leave-confirm',
    'data-exam-sim-save-confirm',
    'data-exam-sim-task-time',
    'data-exam-sim-learn',
    'data-exam-sim-warning-banner',
    'applySimulationAttempt',
    'onPracticeTopic',
  ]) {
    assert.ok(component.includes(snippet), `ExamSimulation.jsx enthält ${snippet}`);
  }
  for (const snippet of ['ref={startRef}', 'ref={answerRef}', 'ref={savedRef}', 'cancelLeaveConfirm', 'cancelSubmitConfirm']) {
    assert.ok(component.includes(snippet), `ExamSimulation.jsx setzt Fokus zurück (${snippet})`);
  }
  assert.equal(
    (component.match(/applySimulationAttempt\(/g) || []).length,
    1,
    'Der Notenverlauf wird nur an der einen bestätigten Stelle geschrieben',
  );
  assert.equal(
    (component.match(/localStorage/g) || []).length,
    0,
    'Der Speicher läuft über die testbaren Helfer in examSimulation.js',
  );

  const css = read('app/src/css/examSimulation.css');
  for (const snippet of [
    '.dc-examsim-overlay',
    'position: fixed',
    'z-index: 3000',
    ':focus-visible',
    '@media (max-width: 760px)',
    '@media (max-width: 420px)',
    'prefers-reduced-motion',
  ]) {
    assert.ok(css.includes(snippet), `examSimulation.css enthält ${snippet}`);
  }
  const moduleSource = read('app/src/examSimulation.js');
  assert.ok(moduleSource.includes('SIMULATION_MAX_DURATION = 180'));
  assert.ok(moduleSource.includes('SIMULATION_NO_TASKS_MESSAGE'));
  assert.ok(moduleSource.includes('demoIsolatedKey('));
  assert.ok(read('server/tests/round19.test.mjs').includes('Zwischenstand'));
  const trainerPatch = PUBLIC_VIEW_PATCHES.find((entry) => entry.file.endsWith('LearnTrainer.jsx'));
  const patchedTrainer = trainerPatch.patch(read('src/components/learn/LearnTrainer.jsx'));
  assert.ok(
    patchedTrainer.includes("origin: 'trainer',"),
    'Der öffentliche Prüfungstrainer markiert seine gespeicherten Aufgaben als Trainer-Artefakt',
  );
  const mockExamPatch = PUBLIC_VIEW_PATCHES.find((entry) => entry.file.endsWith('LearnMockExam.jsx'));
  const patchedMockExam = mockExamPatch.patch(read('src/components/learn/LearnMockExam.jsx'));
  assert.ok(patchedMockExam.includes("origin: 'mock-exam',"));
});
