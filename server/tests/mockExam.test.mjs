import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const probe = await import(url('app/src/mockExam.js'));
const topicWeek = await import(url('app/src/topicWeek.js'));
const library = await import(url('src/lib/library.js'));

const NOW = '2026-12-23T10:00:00.000Z';
const T0 = Date.UTC(2026, 11, 23, 9, 0, 0);

function topic(id, subjectId, title, status = 'unsure') {
  return {
    id,
    subjectId,
    title,
    source: 'manual',
    status,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeLearning() {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik', color: 'blue' },
      { id: 's-en', name: 'Englisch', color: 'violet' },
    ],
    trainerTopics: [
      topic('t-pyth', 's-math', 'Satz des Pythagoras', 'unsure'),
      topic('t-lin', 's-math', 'Lineare Funktionen', 'safe'),
      topic('t-quad', 's-math', 'Quadratische Funktionen', 'cannot'),
      topic('t-safe', 's-math', 'Terme vereinfachen', 'safe'),
      topic('t-strong', 's-math', 'Bruchrechnung', 'unsure'),
      topic('t-de', 's-en', 'Gedichtanalyse', 'unsure'),
    ],
    library: [
      {
        id: 'lib-quiz-math',
        kind: 'quiz',
        title: 'Quiz Mathematik',
        subjectId: 's-math',
        createdAt: NOW,
        updatedAt: NOW,
        questions: [
          {
            id: 'q1',
            type: 'mc',
            topic: 'Satz des Pythagoras',
            prompt: 'Welche Gleichung gilt im rechtwinkligen Dreieck?',
            options: ['a + b = c', 'a² + b² = c²', 'a · b = c'],
            correctIndex: 1,
            answer: 'a² + b² = c²',
            explanation: 'Satz des Pythagoras.',
            points: 1,
          },
          {
            id: 'q2',
            type: 'mc',
            topic: 'Lineare Funktionen',
            prompt: 'Was ist die Steigung von y = 3x + 2?',
            options: ['2', '3', '5'],
            correctIndex: 1,
            answer: '3',
            points: 1,
          },
          {
            id: 'q3',
            type: 'mc',
            topic: 'Zellteilung',
            prompt: 'Gehört nicht zu den gewählten Themen.',
            options: ['Mitose', 'Photosynthese'],
            correctIndex: 0,
            answer: 'Mitose',
            points: 1,
          },
        ],
      },
    ],
    missedQuestions: [
      {
        id: 'miss-1',
        subjectId: 's-math',
        type: 'mc',
        topic: 'Quadratische Funktionen',
        prompt: 'Wie viele Nullstellen kann eine quadratische Funktion höchstens haben?',
        options: ['eine', 'zwei', 'drei'],
        correctIndex: 1,
        answer: 'zwei',
        explanation: 'Eine Parabel schneidet die x-Achse höchstens zweimal.',
      },
    ],
    trainerAttempts: [
      {
        id: 'tr-1',
        runId: 'run-1',
        subjectId: 's-math',
        topic: 'Quadratische Funktionen',
        title: 'Quadratische Funktionen',
        prompt: 'Bestimme die Nullstellen von x² - 4 = 0.',
        points: 4,
        answer: 'x = 2 und x = -2, denn x² = 4.',
        explanation: 'x² = 4, also x = 2 oder x = -2.',
        earnedPoints: 0,
        createdAt: NOW,
        completedAt: NOW,
      },
    ],
  };
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test('Probeprüfung: schwache Themen vorausgewählt, Dauer standard 45 und änderbar', () => {
  const learning = makeLearning();
  const topics = probe.buildMockExamTopics(learning, 's-math');
  assert.equal(topics.length, 5);
  assert.deepEqual(
    topics.map((entry) => [entry.title, entry.status]),
    [
      ['Satz des Pythagoras', 'unsure'],
      ['Lineare Funktionen', 'safe'],
      ['Quadratische Funktionen', 'cannot'],
      ['Terme vereinfachen', 'safe'],
      ['Bruchrechnung', 'unsure'],
    ],
  );
  assert.deepEqual(probe.preselectMockTopics(topics), ['t-pyth', 't-quad', 't-strong']);

  const allSafe = probe.buildMockExamTopics(
    { ...learning, trainerTopics: [topic('t1', 's-math', 'Ableitung', 'safe')] },
    's-math',
  );
  assert.deepEqual(probe.preselectMockTopics(allSafe), ['t1']);

  assert.equal(probe.MOCK_EXAM_DEFAULT_DURATION, 45);
  assert.equal(probe.normalizeMockExamDuration(45), 45);
  assert.equal(probe.normalizeMockExamDuration('30'), 30);
  assert.equal(probe.normalizeMockExamDuration(4), null);
  assert.equal(probe.normalizeMockExamDuration(9), null);
  assert.equal(probe.normalizeMockExamDuration(10), 10);
  assert.equal(probe.normalizeMockExamDuration(181), null);
  assert.equal(probe.normalizeMockExamDuration(''), null);
  assert.equal(
    probe.validateMockExamSetup({ subjectId: 's-math', topics, selectedTopicIds: ['t-pyth'] }).ok,
    true,
  );
  assert.equal(
    probe.validateMockExamSetup({ subjectId: 's-math', topics, selectedTopicIds: ['t-pyth'], durationMinutes: 10 }).durationMinutes,
    10,
  );
  assert.match(
    probe.validateMockExamSetup({ subjectId: 's-math', topics, selectedTopicIds: [] }).error,
    /mindestens ein Thema/,
  );
  assert.match(
    probe.validateMockExamSetup({ subjectId: '', topics, selectedTopicIds: ['t-pyth'] }).error,
    /Fach/,
  );
});

test('Probeprüfung: Fragen nur aus vorhandenen Quiz- und Trainer-Inhalten der gewählten Themen', () => {
  const learning = makeLearning();
  const topics = probe.buildMockExamTopics(learning, 's-math');
  const selected = topics.filter((entry) => ['t-pyth', 't-quad'].includes(entry.id));
  const built = probe.buildLocalMockQuestions(learning, 's-math', selected);
  assert.ok(built.questions.length >= 3, 'erwartet Fragen aus Quiz und Trainer');
  assert.equal(
    built.questions.every((question) => ['Satz des Pythagoras', 'Quadratische Funktionen'].includes(question.topic)),
    true,
  );
  assert.equal(built.questions.some((question) => question.topic === 'Lineare Funktionen'), false);
  assert.equal(built.questions.some((question) => question.topic === 'Zellteilung'), false);
  assert.equal(built.questions.some((question) => question.type === 'mc' && question.source === 'quiz'), true);
  assert.equal(built.questions.some((question) => question.type === 'open' && question.source === 'trainer'), true);
  const pyth = built.questions.find((question) => question.topic === 'Satz des Pythagoras');
  assert.equal(pyth.correctIndex, 1);
  assert.equal(pyth.points, 1);
  assert.deepEqual(built.missingTopics, []);

  const withMissing = probe.buildLocalMockQuestions(learning, 's-math', [
    ...selected,
    { id: 't-empty', title: 'Stochastik', status: 'unsure' },
  ]);
  assert.deepEqual(withMissing.missingTopics.map((entry) => entry.title), ['Stochastik']);

  // AI result takes the same normalisation: open trainer tasks stay open and
  // are only kept for the selected topics.
  const ai = probe.questionsFromAiResult(
    'trainer',
    {
      tasks: [
        { topic: 'Satz des Pythagoras', prompt: 'Berechne c.', answer: 'c = 5', explanation: '3-4-5' },
        { topic: 'Lineare Funktionen', prompt: 'Steigung?', answer: '3' },
      ],
    },
    selected,
  );
  assert.equal(ai.questions.length, 1);
  assert.equal(ai.questions[0].type, 'open');
  assert.equal(ai.questions[0].topic, 'Satz des Pythagoras');
  assert.equal(ai.questions[0].answer, 'c = 5');
});

test('Probeprüfung: Restzeit, Warnungen bei 5 und 1 Minute, Abgeben bei Ablauf', () => {
  const learning = makeLearning();
  const selected = probe.buildMockExamTopics(learning, 's-math').filter((entry) => entry.id === 't-pyth');
  const { questions } = probe.buildLocalMockQuestions(learning, 's-math', selected);
  const session = probe.createMockSession({
    subject: { id: 's-math', name: 'Mathematik' },
    topics: selected,
    questions,
    durationMinutes: 45,
    startedAtMs: T0,
    createdAt: NOW,
  });
  assert.equal(session.phase, 'running');
  assert.equal(probe.mockRemainingSeconds(session.endAtMs, T0), 45 * 60);
  assert.equal(probe.mockRemainingSeconds(session.endAtMs, T0 + 60 * 1000), 44 * 60);
  assert.equal(probe.mockWarningLevel(301), 'none');
  assert.equal(probe.mockWarningLevel(300), '5min');
  assert.equal(probe.mockWarningText(300), 'Noch 5 Minuten.');
  assert.equal(probe.mockWarningLevel(61), '5min');
  assert.equal(probe.mockWarningLevel(60), '1min');
  assert.equal(probe.mockWarningText(60), 'Noch 1 Minute.');
  assert.equal(probe.mockWarningLevel(0), 'over');
  assert.match(probe.mockWarningText(0), /Zeit abgelaufen/);
  assert.equal(probe.shouldAutoSubmitMock(session, T0 + 45 * 60 * 1000 - 1), false);
  assert.equal(probe.shouldAutoSubmitMock(session, T0 + 45 * 60 * 1000), true);
  assert.equal(probe.shouldAutoSubmitMock(session, T0 + 46 * 60 * 1000), true);
  assert.equal(probe.mockUsedSeconds(session, T0 + 46 * 60 * 1000), 45 * 60);
});

test('Probeprüfung: Antworten bleiben beim Wechsel erhalten und überstehen Neuladen', () => {
  const learning = makeLearning();
  const selected = probe.buildMockExamTopics(learning, 's-math').filter((entry) => entry.id === 't-pyth' || entry.id === 't-quad');
  const { questions } = probe.buildLocalMockQuestions(learning, 's-math', selected);
  let session = probe.createMockSession({
    subject: { id: 's-math', name: 'Mathematik' },
    topics: selected,
    questions,
    durationMinutes: 45,
    startedAtMs: T0,
  });
  const first = session.tasks.find((task) => task.type === 'mc');
  const second = session.tasks.find((task) => task.type === 'open');
  assert.ok(first && second, 'erwartet eine MC- und eine offene Aufgabe');
  const firstIndex = session.tasks.indexOf(first);
  const secondIndex = session.tasks.indexOf(second);
  session = probe.setMockAnswer(session, first.id, '1');
  session = probe.setMockCurrentIndex(session, secondIndex);
  assert.equal(session.currentIndex, secondIndex);
  session = probe.setMockAnswer(session, second.id, 'x = 2 und x = -2');
  session = probe.setMockCurrentIndex(session, firstIndex);
  session = probe.setMockCurrentIndex(session, 1000);
  assert.equal(session.currentIndex, session.tasks.length - 1);
  session = probe.setMockCurrentIndex(session, firstIndex);
  assert.equal(session.answers[first.id], '1');
  assert.equal(session.answers[second.id], 'x = 2 und x = -2');
  assert.equal(probe.mockAnswerCount(session), 2);

  const storage = memoryStorage();
  assert.equal(probe.saveActiveMockSession(session, storage), true);
  const loaded = probe.loadActiveMockSession(storage);
  assert.equal(loaded.id, session.id);
  assert.equal(loaded.answers[first.id], '1');
  assert.equal(loaded.answers[second.id], 'x = 2 und x = -2');
  assert.equal(loaded.currentIndex, firstIndex);
  assert.equal(loaded.tasks.length, session.tasks.length);
  assert.equal(probe.shouldAutoSubmitMock(loaded, T0 + 45 * 60 * 1000), true);
  assert.equal(probe.clearActiveMockSession(storage), true);
  assert.equal(probe.loadActiveMockSession(storage), null);
});

test('Probeprüfung: lokale Bewertung, Hinweise je falscher Antwort und Speichern im Notenverlauf', () => {
  const learning = makeLearning();
  const selected = probe.buildMockExamTopics(learning, 's-math').filter((entry) => entry.id === 't-pyth' || entry.id === 't-quad');
  const { questions } = probe.buildLocalMockQuestions(learning, 's-math', selected);
  let session = probe.createMockSession({
    subject: { id: 's-math', name: 'Mathematik' },
    topics: selected,
    questions,
    durationMinutes: 45,
    startedAtMs: T0,
    createdAt: NOW,
  });
  for (const task of session.tasks) {
    if (task.type === 'mc') {
      const wrong = task.correctIndex === 0 ? 1 : 0;
      session = probe.setMockAnswer(session, task.id, task.topic === 'Satz des Pythagoras' ? String(wrong) : String(task.correctIndex));
    } else if (task.prompt.includes('Nullstellen')) {
      session = probe.setMockAnswer(session, task.id, 'x = 2');
    } else {
      session = probe.setMockAnswer(session, task.id, '');
    }
  }
  const openEmpty = session.tasks.find((task) => task.type === 'open' && !String(session.answers[task.id] || '').trim());
  if (openEmpty) {
    session = probe.setMockAnswer(session, openEmpty.id, '');
  }
  const attempt = probe.gradeMockSessionLocally(session, {
    nowMs: T0 + 45 * 60 * 1000 + 3000,
    completedAt: '2026-12-23T10:00:00.000Z',
    submittedBecause: 'time',
  });
  assert.equal(attempt.submittedBecause, 'time');
  assert.equal(attempt.timeUsedSeconds, 45 * 60);
  assert.equal(attempt.title, 'Probeprüfung: Mathematik');
  assert.equal(attempt.durationMinutes, 45);
  const wrongMc = attempt.tasks.find((task) => task.type === 'mc' && task.topic === 'Satz des Pythagoras');
  assert.equal(wrongMc.earnedPoints, 0);
  assert.match(probe.missingHintForTask(wrongMc), /Richtig ist/);
  const open = attempt.tasks.find((task) => task.type === 'open' && task.prompt.includes('Nullstellen'));
  assert.ok(open.earnedPoints > 0 && open.earnedPoints < open.points, 'Teilpunkte erwartet');
  assert.ok(probe.missingHintForTask(open).length > 0, 'Hinweis auf Fehlendes erwartet');
  const empty = attempt.tasks.find((task) => task.empty === true);
  if (empty) assert.match(probe.missingHintForTask(empty), /nicht bearbeitet/);

  const next = library.applyMockAttempt(learning, attempt, { kind: 'mock' });
  assert.ok(next.mockAttempts.some((entry) => entry.id === attempt.id));
  assert.ok(Array.isArray(next.gradeHistory));
  const historyEntry = next.gradeHistory.find((entry) => entry.attemptId === attempt.id);
  assert.ok(historyEntry, 'Eintrag im Notenverlauf fehlt');
  assert.equal(historyEntry.kind, 'mock');
  assert.equal(historyEntry.title, 'Probeprüfung: Mathematik');
  assert.equal(historyEntry.totalPoints, attempt.totalPoints);
  assert.equal(historyEntry.earnedPoints, attempt.earnedPoints);
});

test('Probeprüfung: Teil 2 Vorschlag schwächer, Abwählen, kein Überschreiben', () => {
  const learning = makeLearning();
  const selected = probe.buildMockExamTopics(learning, 's-math');
  const attempt = {
    subjectName: 'Mathematik',
    tasks: [
      { id: 'Q1', topic: 'Satz des Pythagoras', topicId: 't-pyth', type: 'mc', prompt: 'P1', answer: 'b', points: 1, earnedPoints: 0, userAnswer: 'a', empty: false },
      { id: 'Q2', topic: 'Quadratische Funktionen', topicId: 't-quad', type: 'open', prompt: 'P2', answer: 'x', points: 4, earnedPoints: 0, userAnswer: 'y', empty: false },
      { id: 'Q3', topic: 'Terme vereinfachen', topicId: 't-safe', type: 'open', prompt: 'P3', answer: 'x', points: 4, earnedPoints: 1, userAnswer: 'y', empty: false },
      { id: 'Q4', topic: 'Bruchrechnung', topicId: 't-strong', type: 'open', prompt: 'P4', answer: 'x', points: 4, earnedPoints: 4, userAnswer: 'x', empty: false },
    ],
  };
  const results = probe.buildMockTopicResults(attempt, selected);
  const byTitle = Object.fromEntries(results.map((entry) => [entry.title, entry]));
  assert.equal(byTitle['Satz des Pythagoras'].strong, false);
  assert.equal(byTitle['Satz des Pythagoras'].suggestedStatus, 'cannot');
  assert.equal(byTitle['Terme vereinfachen'].suggestedStatus, 'cannot');
  assert.equal(byTitle['Bruchrechnung'].strong, true);
  assert.equal(byTitle['Bruchrechnung'].suggestedStatus, null);

  const items = probe.buildMockExamTopicProposal(learning, 's-math', results);
  assert.deepEqual(items.map((item) => item.id).sort(), ['t-pyth', 't-safe']);
  assert.equal(items.every((item) => item.checked), true);
  assert.equal(items.find((item) => item.id === 't-pyth').nextStatus, 'cannot');
  assert.equal(items.find((item) => item.id === 't-safe').nextStatus, 'cannot');
  // Already weaker topic is not proposed again; strong result never upgrades.
  assert.equal(items.some((item) => item.id === 't-quad'), false);
  assert.equal(items.some((item) => item.id === 't-strong'), false);

  const unchecked = probe.toggleMockTopicProposal(items, 't-safe');
  assert.equal(unchecked.find((item) => item.id === 't-safe').checked, false);
  const applied = probe.applyMockTopicProposal(learning, unchecked);
  const statusOf = (result, id) => result.learning.trainerTopics.find((entry) => entry.id === id).status;
  assert.equal(statusOf(applied, 't-pyth'), 'cannot');
  assert.equal(statusOf(applied, 't-safe'), 'safe');
  assert.equal(statusOf(applied, 't-quad'), 'cannot');
  assert.equal(statusOf(applied, 't-strong'), 'unsure');
  assert.deepEqual(applied.changed.map((entry) => entry.id), ['t-pyth']);

  // At confirmation time, never overwrite with an equal or stronger status.
  const recheckLearning = {
    ...learning,
    trainerTopics: learning.trainerTopics.map((entry) =>
      entry.id === 't-pyth' ? { ...entry, status: 'cannot' } : entry,
    ),
  };
  const recheck = probe.applyMockTopicProposal(recheckLearning, unchecked);
  assert.equal(recheck.changed.length, 0);
  assert.equal(recheck.skipped, 1);
  assert.equal(statusOf(recheck, 't-pyth'), 'cannot');

  const upgrade = probe.applyMockTopicProposal(
    { ...learning, trainerTopics: [topic('t-up', 's-math', 'Ableitung', 'unsure')] },
    [{ id: 't-up', title: 'Ableitung', nextStatus: 'safe', checked: true }],
  );
  assert.equal(upgrade.changed.length, 0);
  assert.equal(upgrade.skipped, 1);
  assert.equal(statusOf(upgrade, 't-up'), 'unsure');
});

test('Probeprüfung: KI-Ergebnis ohne Hinweis bekommt einen kurzen Fehlt-Hinweis', () => {
  const task = {
    id: 'Q1',
    type: 'open',
    topic: 'Satz des Pythagoras',
    prompt: 'Berechne c.',
    points: 4,
    answer: 'c = 5',
    userAnswer: 'c = 4',
  };
  const result = probe.taskResultFromAiGrade(task, 'c = 4', {
    earnedPoints: 2,
    feedback: 'Teilweise richtig.',
    missing: '',
    improvements: [],
  });
  assert.equal(result.earnedPoints, 2);
  assert.ok(probe.missingHintForTask(result).length > 0);
});

test('Probeprüfung: lokale Bewertung prüft Zahlen als ganze Wörter und kurze Antworten exakt', () => {
  const numeric = {
    id: 'Q1',
    type: 'open',
    topic: 'Quadratische Funktionen',
    prompt: 'Löse x² = 4.',
    points: 4,
    answer: 'x = 2',
  };
  const wrong12 = probe.gradeOpenAnswerLocally(numeric, 'x = 12');
  assert.ok(wrong12.earnedPoints < 4, '12 darf nicht als 2 gelten');
  assert.match(probe.missingHintForTask(wrong12), /2/);
  const wrong20 = probe.gradeOpenAnswerLocally(numeric, 'x = 20');
  assert.equal(wrong20.earnedPoints, 0);
  const right = probe.gradeOpenAnswerLocally(numeric, 'x = 2');
  assert.equal(right.earnedPoints, 4);

  const shortModel = { ...numeric, prompt: 'Ist das Dreieck rechtwinklig?', answer: 'Ja' };
  const yes = probe.gradeOpenAnswerLocally(shortModel, 'Ja');
  assert.equal(yes.earnedPoints, 4, 'kurze richtige Antwort Ja muss zählen');
  assert.equal(yes.empty, false);
  const no = probe.gradeOpenAnswerLocally(shortModel, 'Nein');
  assert.equal(no.earnedPoints, 0, 'Nein darf nicht als Ja gelten');
  assert.ok(probe.missingHintForTask(no).length > 0);

  const singleModel = { ...numeric, answer: 'x' };
  assert.equal(probe.gradeOpenAnswerLocally(singleModel, 'x').earnedPoints, 4);
  assert.equal(probe.gradeOpenAnswerLocally(singleModel, 'y').earnedPoints, 0);
});

test('Probeprüfung: KI-Fragen decken alle gewählten Themen ab, notfalls mit vorhandenen Fragen', () => {
  const selected = [
    { id: 't-pyth', title: 'Satz des Pythagoras', status: 'unsure' },
    { id: 't-quad', title: 'Quadratische Funktionen', status: 'cannot' },
  ];
  const primary = [
    { type: 'open', topic: 'Satz des Pythagoras', prompt: 'KI 1', answer: 'c = 5', points: 4 },
    { type: 'open', topic: 'Satz des Pythagoras', prompt: 'KI 2', answer: 'a² + b² = c²', points: 4 },
  ];
  const fallback = [
    { type: 'mc', topic: 'Quadratische Funktionen', prompt: 'Vorhanden 1', options: ['eine', 'zwei'], correctIndex: 1, answer: 'zwei', points: 1 },
  ];
  const merged = probe.mergeMockQuestions(primary, fallback, selected);
  assert.equal(merged.questions.length, 3);
  assert.deepEqual(
    merged.questions.map((question) => question.topic),
    ['Satz des Pythagoras', 'Quadratische Funktionen', 'Satz des Pythagoras'],
  );
  assert.deepEqual(merged.questions.map((question) => question.id), ['Q1', 'Q2', 'Q3']);
  assert.deepEqual(merged.missingTopics, []);

  const stillMissing = probe.mergeMockQuestions(primary, [], selected);
  assert.deepEqual(stillMissing.missingTopics.map((topic) => topic.title), ['Quadratische Funktionen']);
  assert.equal(stillMissing.questions.length, 2);
});

test('Probeprüfung: offener Vorschlag übersteht Tab-Wechsel und Neuladen', () => {
  const storage = memoryStorage();
  const pending = {
    result: { title: 'Probeprüfung: Mathematik', tasks: [{ id: 'Q1', prompt: 'Frage', answer: 'x = 2' }] },
    proposal: [{ id: 't-pyth', title: 'Satz des Pythagoras', currentStatus: 'unsure', nextStatus: 'cannot', checked: true }],
    sourceNote: 'Fragen kommen aus vorhandenen Inhalten.',
  };
  assert.equal(probe.savePendingMockProposal(pending, storage), true);
  const loaded = probe.loadPendingMockProposal(storage);
  assert.equal(loaded.result.title, 'Probeprüfung: Mathematik');
  assert.equal(loaded.proposal[0].id, 't-pyth');
  assert.equal(loaded.sourceNote, 'Fragen kommen aus vorhandenen Inhalten.');
  assert.equal(probe.clearPendingMockProposal(storage), true);
  assert.equal(probe.loadPendingMockProposal(storage), null);
  assert.equal(probe.savePendingMockProposal({ result: pending.result, proposal: [] }, storage), false);
});

test('Wochenplan: ehrlicher Fortschritt in einem Satz mit Zahl', () => {
  const learning = makeLearning();
  const plan = topicWeek.buildTopicWeekPlan(learning, 's-math', '2026-12-23');
  assert.ok(plan.progress);
  assert.equal(plan.progress.total, 5);
  assert.equal(plan.progress.done, 2);
  assert.equal(plan.progress.text, 'Diese Woche sind 2 von 5 geplanten Themen geschafft.');
  const none = topicWeek.buildTopicWeekPlan(
    { ...learning, trainerTopics: [topic('t1', 's-math', 'Ableitung', 'unsure')] },
    's-math',
    '2026-12-23',
  );
  assert.equal(none.progress.done, 0);
  assert.match(none.progress.text, /0 von 1 geplanten Themen/);
  const empty = topicWeek.buildTopicWeekPlan({ subjects: [] }, 's-math', '2026-12-23');
  assert.equal(empty.progress.total, 0);
  assert.match(empty.progress.text, /keine Themen/);
});
