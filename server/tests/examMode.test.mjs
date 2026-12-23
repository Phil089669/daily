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
const exam = await import(url('app/src/examMode.js'));
const learningLib = await import(url('src/lib/learning.js'));

const T0 = Date.UTC(2026, 11, 22, 10, 0, 0);
const NOW = Date.UTC(2026, 11, 22, 10, 30, 0);

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    dump: () => Object.fromEntries(data.entries()),
  };
}

function makeDraft() {
  return exam.createExamDraft({
    result: {
      title: 'Prüfung: Mathematik',
      tasks: [
        {
          topic: 'Terme',
          prompt: 'GEHEIM_AUFGABE_TERME: Löse 2x + 4 = 10.',
          points: 10,
          answer: 'GEHEIM_LOESUNG_TERME: x = 3.',
          explanation: 'Beide Seiten minus 4, dann durch 2.',
        },
        {
          topic: 'Pythagoras',
          prompt: 'GEHEIM_AUFGABE_PYTH: Berechne die Hypotenuse.',
          points: 5,
          answer: 'GEHEIM_LOESUNG_PYTH: c = 5.',
          explanation: 'a² + b² = c².',
        },
      ],
    },
    subject: { id: 's-math', name: 'Mathematik' },
    input: {
      topic: 'Material 1',
      sourceLabel: 'Material 1',
      sources: [{ id: 'mat-1', title: 'Material 1', kind: 'material', text: 'GEHEIM_QUELLE_TEXT' }],
    },
    durationMinutes: 45,
    createdAt: '2026-12-22T09:55:00.000Z',
  });
}

function makeRunning(overrides = {}) {
  const draft = makeDraft();
  return {
    ...draft,
    phase: 'running',
    startedAtMs: T0,
    endAtMs: T0 + 45 * 60 * 1000,
    answers: {
      T1: 'GEHEIM_ANTWORT_TERME: x = 3',
      T2: '',
    },
    flags: { T2: true },
    currentIndex: 1,
    reserved: { month: '2026-12', kind: 'exam-grade' },
    ...overrides,
  };
}

function gradeResults(earnedFirst) {
  return [
    {
      id: 'T1',
      earnedPoints: earnedFirst,
      points: earnedFirst,
      feedback: 'Der Ansatz stimmt.',
      missing: 'Der letzte Schritt fehlt.',
      repeat: 'Terme umformen',
      criteria: [{ criterion: 'Inhalt', maxPoints: 10, earnedPoints: earnedFirst }],
      grade: earnedFirst >= 9.2 ? 1 : earnedFirst >= 8.1 ? 2 : earnedFirst >= 6.7 ? 3 : earnedFirst >= 5 ? 4 : 5,
      percent: earnedFirst * 10,
      verdict: 'Grundzüge richtig.',
      reason: 'Aus dem Erwartungshorizont ergeben sich die Punkte.',
      strengths: ['Ansatz'],
      improvements: ['Letzten Schritt begründen'],
      example: '2x = 6, also x = 3.',
      empty: false,
    },
  ];
}

test('Prüfungsmodus: Uhr, Warnfarben, Dauer und Sicherheitsfrage', () => {
  assert.equal(exam.formatExamClock(0), '00:00');
  assert.equal(exam.formatExamClock(59), '00:59');
  assert.equal(exam.formatExamClock(600), '10:00');
  assert.equal(exam.formatExamClock(3600), '1:00:00');
  assert.equal(exam.formatExamClock(8100), '2:15:00');

  assert.equal(exam.examTimerTone(601), 'normal');
  assert.equal(exam.examTimerTone(600), 'yellow');
  assert.equal(exam.examTimerTone(301), 'yellow');
  assert.equal(exam.examTimerTone(300), 'red');
  assert.equal(exam.examTimerTone(1), 'red');
  assert.equal(exam.examTimerTone(0), 'over');

  assert.deepEqual([...exam.EXAM_DURATIONS], [45, 90, 135]);
  assert.equal(exam.EXAM_DEFAULT_DURATION, 45);
  assert.equal(exam.normalizeExamDuration(45), 45);
  assert.equal(exam.normalizeExamDuration(135), 135);
  assert.equal(exam.normalizeExamDuration('75'), 75);
  assert.equal(exam.normalizeExamDuration(74.6), 75);
  assert.equal(exam.normalizeExamDuration(9), null);
  assert.equal(exam.normalizeExamDuration(10), 10);
  assert.equal(exam.normalizeExamDuration(4), null);
  assert.equal(exam.normalizeExamDuration(301), null);
  assert.equal(exam.normalizeExamDuration('viel'), null);

  assert.equal(exam.examConfirmText(2), 'Noch 2 Fragen offen. Trotzdem abgeben?');
  assert.equal(exam.examConfirmText(1), 'Noch 1 Frage offen. Trotzdem abgeben?');
  assert.equal(exam.examUnansweredCount(makeRunning()), 1);
  assert.equal(exam.examUnansweredCount(makeRunning({ answers: {} })), 2);
  assert.equal(exam.examAnswerCount(makeRunning()), 1);
});

test('Prüfungsmodus: Themenpaket oder Material als Grundlage', () => {
  const pkg = {
    id: 'mathematik',
    subject: 'Mathematik',
    topics: [
      { id: 'terme', title: 'Terme und Gleichungen', description: 'Klammern auflösen und Gleichungen umformen.' },
      { id: 'pythagoras', title: 'Satz des Pythagoras', description: 'a² + b² = c² anwenden.' },
    ],
  };
  const fromPackage = exam.buildExamGenerationInput({
    subject: { id: 's-math', name: 'Mathematik' },
    sourceType: 'package',
    pkg,
  });
  assert.equal(fromPackage.error, undefined);
  assert.equal(fromPackage.topic, 'Themenpaket Mathematik');
  assert.match(fromPackage.sources[0].text, /Terme und Gleichungen/);
  assert.match(fromPackage.sources[0].text, /Satz des Pythagoras/);
  assert.equal(fromPackage.sourceLabel, 'Themenpaket Mathematik');

  const fromMaterial = exam.buildExamGenerationInput({
    subject: { id: 's-math', name: 'Mathematik' },
    sourceType: 'material',
    material: { id: 'mat-1', title: 'Arbeitsblatt 3', text: 'Eine Gleichung ...' },
  });
  assert.equal(fromMaterial.error, undefined);
  assert.equal(fromMaterial.topic, 'Arbeitsblatt 3');
  assert.equal(fromMaterial.sources[0].kind, 'material');

  assert.match(
    exam.buildExamGenerationInput({ subject: { id: 's-math', name: 'Mathematik' }, sourceType: 'material' }).error,
    /Material/,
  );
  assert.match(
    exam.buildExamGenerationInput({ subject: { id: 's-math', name: 'Mathematik' }, sourceType: 'package', pkg: null }).error,
    /Themenpaket/,
  );
  assert.match(
    exam.buildExamGenerationInput({
      subject: { id: 's-math', name: 'Mathematik' },
      sourceType: 'material',
      material: { id: 'mat-1', title: 'Zu lang', text: 'x'.repeat(36001) },
    }).error,
    /zu lang/,
  );
});

test('Prüfungsmodus: Neuladen zeigt die richtige Restzeit und alle Antworten', () => {
  const storage = memoryStorage();
  const running = makeRunning();
  assert.equal(exam.saveActiveExam(running, storage), true);
  const loaded = exam.loadActiveExam(storage);
  assert.ok(loaded);
  assert.equal(loaded.phase, 'running');
  assert.equal(loaded.id, running.id);
  assert.equal(loaded.endAtMs, T0 + 45 * 60 * 1000);
  assert.equal(loaded.answers.T1, 'GEHEIM_ANTWORT_TERME: x = 3');
  assert.equal(loaded.flags.T2, true);
  assert.equal(loaded.currentIndex, 1);
  assert.equal(loaded.reserved.month, '2026-12');
  assert.equal(loaded.tasks[0].prompt, 'GEHEIM_AUFGABE_TERME: Löse 2x + 4 = 10.');

  // 10 minutes after start the remaining time is still 35 minutes, also after reload.
  const tenMinutesLater = T0 + 10 * 60 * 1000;
  assert.equal(exam.examRemainingSeconds(loaded.endAtMs, tenMinutesLater), 35 * 60);
  // The clock keeps running while the page was closed for 20 minutes.
  const reopened = T0 + 20 * 60 * 1000;
  assert.equal(exam.examRemainingSeconds(loaded.endAtMs, reopened), 25 * 60);
  assert.equal(exam.examUsedSeconds(loaded, reopened), 20 * 60);

  const preview = { ...makeDraft() };
  exam.saveActiveExam(preview, storage);
  const loadedPreview = exam.loadActiveExam(storage);
  assert.equal(loadedPreview.phase, 'preview');
  assert.equal(loadedPreview.startedAtMs, null);

  assert.equal(exam.clearActiveExam(storage), true);
  assert.equal(exam.loadActiveExam(storage), null);
  storage.setItem(exam.EXAM_ACTIVE_KEY, '{kaputt');
  assert.equal(exam.loadActiveExam(storage), null);
});

test('Prüfungsmodus: Zeit abgelaufen, Abbruch und leere Abgabe', () => {
  const running = makeRunning();
  assert.equal(exam.examRemainingSeconds(running.endAtMs, running.endAtMs), 0);
  assert.equal(exam.examRemainingSeconds(running.endAtMs, running.endAtMs + 5000), 0);
  assert.equal(exam.examTimerTone(exam.examRemainingSeconds(running.endAtMs, running.endAtMs)), 'over');
  assert.equal(exam.examUsedSeconds(running, running.endAtMs + 60 * 60 * 1000), 45 * 60);

  const emptyEvaluated = exam.evaluateEmptyExam(makeRunning({ answers: {} }));
  assert.equal(emptyEvaluated.length, 2);
  for (const task of emptyEvaluated) {
    assert.equal(task.empty, true);
    assert.equal(task.earnedPoints, 0);
    assert.equal(task.grade, null);
    assert.match(task.verdict, /Keine Antwort/);
    assert.match(task.reason, /keine Note/);
  }
  const emptyResult = exam.buildExamResult({
    active: makeRunning({ answers: {} }),
    tasks: emptyEvaluated,
    completedAt: '2026-12-22T10:45:00.000Z',
    nowMs: running.endAtMs,
    submittedBecause: 'time',
  });
  assert.equal(emptyResult.submittedBecause, 'time');
  assert.equal(emptyResult.timeUsedSeconds, 45 * 60);
  assert.equal(emptyResult.earnedPoints, 0);
  const emptySummary = exam.summarizeExam(emptyResult);
  assert.equal(emptySummary.grade, null);
  assert.equal(emptySummary.empty, true);
  assert.match(emptySummary.verdict, /Keine Antwort abgegeben/);

  // Abort is a real cancel: storage is cleared and the reserved grading action is released in the UI.
  const storage = memoryStorage();
  exam.saveActiveExam(running, storage);
  exam.clearActiveExam(storage);
  assert.equal(exam.loadActiveExam(storage), null);

  const ui = source('app/src/ExamMode.jsx');
  assert.match(ui, /Zeit abgelaufen/);
  assert.match(ui, /submitExam\(active, 'time'\)/);
  assert.match(ui, /Prüfung abbrechen\?/);
  assert.match(ui, /onReleaseAiAction\(reserved\)/);
  assert.match(ui, /Prüfung wird abgebrochen/);
});

test('Prüfungsmodus: Benotung je Aufgabe, Hinweise und keine erfundene Note', () => {
  const running = makeRunning();
  const evaluated = exam.buildExamTaskResults(running, gradeResults(8));
  assert.equal(evaluated.length, 2);
  assert.equal(evaluated[0].userAnswer, 'GEHEIM_ANTWORT_TERME: x = 3');
  assert.equal(evaluated[0].earnedPoints, 8);
  assert.equal(evaluated[0].grade, 3);
  assert.equal(evaluated[0].feedback, 'Der Ansatz stimmt.');
  assert.equal(evaluated[0].missing, 'Der letzte Schritt fehlt.');
  assert.equal(evaluated[0].repeat, 'Terme umformen');
  assert.ok(evaluated[0].reason);
  assert.equal(evaluated[1].empty, true);
  assert.equal(evaluated[1].earnedPoints, 0);
  assert.equal(evaluated[1].grade, null);
  assert.equal(evaluated[1].percent, 0);

  const result = exam.buildExamResult({
    active: running,
    tasks: evaluated,
    completedAt: '2026-12-22T10:30:00.000Z',
    nowMs: NOW,
    submittedBecause: 'manual',
  });
  assert.equal(result.totalPoints, 15);
  assert.equal(result.earnedPoints, 8);
  assert.equal(result.durationMinutes, 45);
  assert.equal(result.timeUsedSeconds, 30 * 60);
  const summary = exam.summarizeExam(result);
  assert.equal(summary.percent, 53);
  assert.equal(summary.grade, 4);
  assert.match(summary.verdict, /8 von 15 Punkten/);

  // If the AI returns no grade for an answered task, no points and no grade are invented.
  const fallback = exam.buildExamTaskResults(running, []);
  assert.equal(fallback[0].empty, false);
  assert.equal(fallback[0].earnedPoints, 0);
  assert.equal(fallback[0].grade, null);
  assert.equal(fallback[0].percent, null);
  assert.match(fallback[0].feedback, /Keine Bewertung erhalten/);
  assert.equal(fallback[0].verdict, 'Keine Bewertung erhalten.');
  assert.match(fallback[0].reason, /keine Punkte und keine Note erfunden/);
  assert.deepEqual(fallback[0].criteria, []);
  assert.deepEqual(fallback[0].improvements, []);
  assert.equal(fallback[0].example, '');
  assert.equal(fallback[1].empty, true);
  assert.equal(fallback[1].grade, null);
});

test('Prüfungsmodus: Vergleich zur letzten Prüfung im selben Fach', () => {
  const running = makeRunning();
  const firstTasks = exam.buildExamTaskResults(running, gradeResults(8));
  const first = exam.buildExamResult({
    active: running,
    tasks: firstTasks,
    completedAt: '2026-12-20T10:30:00.000Z',
    nowMs: NOW,
  });
  const secondTasks = exam.buildExamTaskResults(makeRunning({ id: 'exam-2' }), gradeResults(9.5));
  const second = exam.buildExamResult({
    active: makeRunning({ id: 'exam-2' }),
    tasks: secondTasks,
    completedAt: '2026-12-22T10:30:00.000Z',
    nowMs: NOW,
  });
  const thirdTasks = exam.buildExamTaskResults(makeRunning({ id: 'exam-3' }), gradeResults(5));
  const third = exam.buildExamResult({
    active: makeRunning({ id: 'exam-3' }),
    tasks: thirdTasks,
    completedAt: '2026-12-23T10:30:00.000Z',
    nowMs: NOW,
  });

  const firstCompact = exam.buildCompactExamAttempt(first);
  const languageAttempts = learningLib.normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }, { id: 's-de', name: 'Deutsch' }],
    mockAttempts: [
      exam.buildCompactExamAttempt(second),
      firstCompact,
    ],
  });
  const storedAttempts = exam.examSummaries(languageAttempts);
  assert.equal(storedAttempts.length, 2);
  const previousForSecond = exam.findPreviousExamAttempt(storedAttempts, second);
  assert.equal(previousForSecond.id, first.id);
  // An older exam never compares itself against a later exam.
  assert.equal(exam.findPreviousExamAttempt(storedAttempts, first), null);

  const better = exam.compareExamAttempts(second, previousForSecond);
  assert.equal(better.direction, 'better');
  assert.equal(better.word, 'besser');
  assert.ok(better.deltaPercent > 0);
  assert.match(better.text, /Besser als die letzte Prüfung/);
  assert.match(better.text, /\+\d+ Prozentpunkte/);

  const same = exam.compareExamAttempts(first, firstCompact);
  assert.equal(same.direction, 'same');
  assert.equal(same.word, 'gleich');
  assert.match(same.text, /Gleich wie die letzte Prüfung/);
  assert.match(same.text, /0 Prozentpunkte/);

  const worse = exam.compareExamAttempts(third, previousForSecond);
  assert.equal(worse.direction, 'worse');
  assert.equal(worse.word, 'schlechter');
  assert.match(worse.text, /Schlechter als die letzte Prüfung/);
  assert.match(worse.text, /-\d+ Prozentpunkte/);

  // Another subject never counts as "last exam in the same subject".
  const otherSubject = learningLib.normalizeLearning({
    subjects: [{ id: 's-de', name: 'Deutsch' }],
    mockAttempts: [
      {
        ...firstCompact,
        id: 'exam-de',
        subjectId: 's-de',
        title: 'Prüfung: Deutsch',
      },
    ],
  });
  assert.equal(
    exam.findPreviousExamAttempt(exam.examSummaries(otherSubject), second),
    null,
  );
  assert.equal(exam.compareExamAttempts(second, null), null);
});

test('Prüfungsmodus: Kontingent wird vor dem Start geprüft und reserviert', () => {
  const full = { remaining: 3, resetLabel: '01.01.2027' };
  const one = { remaining: 1, resetLabel: '01.01.2027' };
  const none = { remaining: 0, resetLabel: '01.01.2027' };

  const setupOk = exam.examQuotaCheck(full);
  assert.equal(setupOk.ok, true);
  assert.equal(setupOk.needed, 2);

  const setupShort = exam.examQuotaCheck(one);
  assert.equal(setupShort.ok, false);
  assert.equal(setupShort.missing, 1);
  const setupMessage = exam.examQuotaMessage(setupShort);
  assert.match(setupMessage, /2 Aktionen/);
  assert.match(setupMessage, /übrig sind 1/);
  assert.match(setupMessage, /01\.01\.2027/);

  const startOk = exam.examQuotaCheck(one, { reserveGrading: true });
  assert.equal(startOk.ok, true);
  assert.equal(startOk.needed, 1);

  const startShort = exam.examQuotaCheck(none, { reserveGrading: true });
  assert.equal(startShort.ok, false);
  const startMessage = exam.examQuotaMessage(startShort, { phase: 'start' });
  assert.match(startMessage, /für den Start der Prüfung/);
  assert.match(startMessage, /1 Aktion/);
  assert.match(startMessage, /übrig sind 0/);

  const ui = source('app/src/ExamMode.jsx');
  assert.match(ui, /examQuotaCheck\(quota\)/);
  assert.match(ui, /examQuotaCheck\(quota, \{ reserveGrading: true \}\)/);
  assert.match(ui, /onReserveAiAction\('exam-grade'\)/);
  assert.match(ui, /disabled=\{!canGenerate\}/);
  assert.match(ui, /disabled=\{Boolean\(busy\) \|\| !startCheck\.ok\}/);

  const app = readAppSource();
  assert.match(app, /const reserveAiAction = async/);
  assert.match(app, /const releaseAiAction = async/);
  assert.match(app, /queue\.reserve\(kind, new Date\(\)\)/);
  assert.match(app, /queue\.release\(reserved, new Date\(\)\)/);
  assert.match(app, /onReserveAiAction=\{reserveAiAction\}/);
  assert.match(app, /onReleaseAiAction=\{releaseAiAction\}/);
});

test('Prüfungsmodus: Datenschutz – Sicherung hat Ergebnisse, keine Prüfungsinhalte', () => {
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const exam = await import(${JSON.stringify(url('app/src/examMode.js'))});
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const sample = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const backup = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const learningLib = await import(${JSON.stringify(url('src/lib/learning.js'))});
    const T0 = ${T0};
    const draft = exam.createExamDraft({
      result: {
        title: 'Prüfung: Mathematik',
        tasks: [
          { topic: 'Terme', prompt: 'GEHEIM_AUFGABE_TERME', points: 10, answer: 'GEHEIM_LOESUNG_TERME' },
          { topic: 'Pythagoras', prompt: 'GEHEIM_AUFGABE_PYTH', points: 5, answer: 'GEHEIM_LOESUNG_PYTH' },
        ],
      },
      subject: { id: 's-math', name: 'Mathematik' },
      input: { topic: 'Material 1', sourceLabel: 'Material 1', sources: [{ id: 'm1', title: 'Material 1', kind: 'material', text: 'GEHEIM_QUELLE' }] },
      durationMinutes: 45,
      createdAt: '2026-12-22T09:55:00.000Z',
    });
    const running = {
      ...draft,
      phase: 'running',
      startedAtMs: T0,
      endAtMs: T0 + 45 * 60000,
      answers: { T1: 'GEHEIM_ANTWORT_TERME', T2: '' },
      reserved: { month: '2026-12', kind: 'exam-grade' },
    };
    const evaluated = exam.buildExamTaskResults(running, [{
      id: 'T1', earnedPoints: 8, points: 8, feedback: 'Gut', missing: 'Fehlt', repeat: 'Terme',
      criteria: [{ criterion: 'Inhalt', maxPoints: 10, earnedPoints: 8, expectation: 'GEHEIM_ERWARTUNG', note: 'GEHEIM_NOTIZ' }],
      grade: 3, percent: 80, verdict: 'Ok', reason: 'Begruendung', strengths: ['S'], improvements: ['GEHEIM_VERBESSERUNG'],
      example: 'GEHEIM_LOESUNG_BEISPIEL', empty: false,
    }]);
    const result = exam.buildExamResult({ active: running, tasks: evaluated, completedAt: '2026-12-22T10:30:00.000Z', nowMs: T0 + 120000 });
    const compact = exam.buildCompactExamAttempt(result);
    const learning = learningLib.normalizeLearning({
      subjects: [{ id: 's-math', name: 'Mathematik' }],
      mockAttempts: [compact],
    });
    const raw = JSON.parse(JSON.stringify(sample.createEmptyState(new Date('2026-12-22T09:00:00.000Z'))));
    raw.meta.onboardingDone = true;
    raw.learning = learning;
    const data = new Map();
    const memory = {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    };
    memory.setItem('dayclear.store.v1', JSON.stringify(raw));
    const activeJson = JSON.stringify(running);
    memory.setItem('dayclear.exam.active.v2', activeJson);
    memory.setItem('dayclear.exam.details.v2', JSON.stringify({ [result.id]: result }));
    const exported = backup.buildBackup({ storage: memory, now: new Date('2026-12-22T15:00:00.000Z') });
    const text = JSON.stringify(exported);
    const validated = backup.validateBackup(JSON.parse(text));
    const attempt = validated.data.store.learning.mockAttempts[0] || null;
    console.log(JSON.stringify({
      hasPrompt: text.includes('GEHEIM_AUFGABE'),
      hasSolution: text.includes('GEHEIM_LOESUNG'),
      hasAnswer: text.includes('GEHEIM_ANTWORT'),
      hasSource: text.includes('GEHEIM_QUELLE'),
      hasExample: text.includes('GEHEIM_LOESUNG_BEISPIEL'),
      hasExpectation: text.includes('GEHEIM_ERWARTUNG'),
      hasCriterionNote: text.includes('GEHEIM_NOTIZ'),
      hasImprovement: text.includes('GEHEIM_VERBESSERUNG'),
      hasActiveAnswers: text.includes('GEHEIM_ANTWORT_TERME'),
      hasActiveKey: data.has('dayclear.exam.active.v2'),
      hasDetailsKey: data.has('dayclear.exam.details.v2'),
      activeStillThere: memory.getItem('dayclear.exam.active.v2') === activeJson,
      attemptCount: validated.data.store.learning.mockAttempts.length,
      libraryId: attempt?.libraryId,
      title: attempt?.title,
      totalPoints: attempt?.totalPoints,
      earnedPoints: attempt?.earnedPoints,
      durationMinutes: attempt?.durationMinutes,
      timeUsedSeconds: attempt?.timeUsedSeconds,
      completedAt: attempt?.completedAt,
      topic: attempt?.tasks?.[0]?.topic,
      taskGrade: attempt?.tasks?.[0]?.grade,
      taskPoints: attempt?.tasks?.[0]?.earnedPoints,
      taskHint: attempt?.tasks?.[0]?.reason || attempt?.tasks?.[0]?.improvements?.[0] || '',
      emptyTaskGrade: attempt?.tasks?.[1]?.grade,
      emptyTask: attempt?.tasks?.[1]?.empty,
      summaryGrade: exam.summarizeExam(attempt)?.grade,
      summaryPercent: exam.summarizeExam(attempt)?.percent,
      textHasResultPoints: text.includes('\\"earnedPoints\\":8') && text.includes('\\"durationMinutes\\":45'),
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const data = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(data.hasPrompt, false, 'keine Aufgabenstellung in der Sicherung');
  assert.equal(data.hasSolution, false, 'keine Musterlösung in der Sicherung');
  assert.equal(data.hasAnswer, false, 'keine Antwort in der Sicherung');
  assert.equal(data.hasSource, false, 'keine Quelle in der Sicherung');
  assert.equal(data.hasExample, false, 'kein Lösungsbeispiel in der Sicherung');
  assert.equal(data.hasExpectation, false, 'keine Erwartung aus dem Erwartungshorizont in der Sicherung');
  assert.equal(data.hasCriterionNote, false, 'keine Kriteriennotiz in der Sicherung');
  assert.equal(data.hasImprovement, false, 'keine lösungshaltigen Verbesserungen in der Sicherung');
  assert.equal(data.hasActiveAnswers, false, 'keine laufenden Antworten in der Sicherung');
  assert.equal(data.hasActiveKey, true);
  assert.equal(data.hasDetailsKey, true);
  assert.equal(data.activeStillThere, true, 'Sicherung fasst den laufenden Prüfungsstand nicht an');
  assert.equal(data.attemptCount, 1);
  assert.equal(data.libraryId, 'exam-mode-v1');
  assert.equal(data.title, 'Prüfung: Mathematik');
  assert.equal(data.totalPoints, 15);
  assert.equal(data.earnedPoints, 8);
  assert.equal(data.durationMinutes, 45);
  assert.equal(data.timeUsedSeconds, 120);
  assert.equal(data.completedAt, '2026-12-22T10:30:00.000Z');
  assert.equal(data.topic, 'Terme');
  assert.equal(data.taskGrade, 3);
  assert.equal(data.taskPoints, 8);
  assert.ok(data.taskHint.length > 0);
  assert.equal(data.emptyTaskGrade, null);
  assert.equal(data.emptyTask, true);
  assert.equal(data.summaryGrade, 4);
  assert.equal(data.summaryPercent, 53);
  assert.equal(data.textHasResultPoints, true, 'Ergebnis bleibt in der Sicherung');
});

test('Prüfungsmodus: Oberfläche, Datenschutz-Hinweis und Einstieg im Lernbereich', () => {
  const ui = source('app/src/ExamMode.jsx');
  const entry = source('app/src/ExamModeEntry.jsx');
  const app = readAppSource();
  const settings =
    source('app/src/PublicSettingsView.jsx') + source('app/src/settings/LegalSection.jsx');
  const legal = source('app/public/rechtliches/datenschutz/index.html');
  const css = source('app/src/public.css');

  assert.match(entry, /Prüfung schreiben/);
  assert.match(entry, /Prüfung fortsetzen/);
  assert.match(entry, /dc-exam-entry/);
  assert.doesNotMatch(app, /<ExamModeEntry/);
  assert.match(app, /const openExamMode = \(\) => \{/);
  assert.match(app, /onOpenExam=\{openExamMode\}/);
  assert.match(source('app/publicViewPatch.js'), /data-open-exam/);
  assert.match(app, /const ExamMode = lazy/);
  assert.match(app, /examOpen \? \(/);

  assert.match(ui, /Prüfung schreiben/);
  assert.match(ui, /Aufgaben erstellen \(1 Aktion\)/);
  assert.match(ui, /Kosten: \{EXAM_ACTION_COST\} Aktionen insgesamt/);
  assert.match(ui, /Was in der Prüfung vorkommt|Das kommt/);
  assert.match(ui, /Keine Lösungshinweise, keine Rückmeldung/);
  assert.match(ui, /data-exam-timer/);
  assert.match(ui, /data-exam-timer-tone=\{timerTone\}/);
  assert.match(ui, /data-exam-mark/);
  assert.match(ui, /data-exam-prev/);
  assert.match(ui, /data-exam-next/);
  assert.match(ui, /data-exam-answer/);
  assert.match(ui, /examConfirmText\(unanswered\)/);
  assert.match(ui, /GradeRing/);
  assert.match(ui, /Vergleich zur letzten Prüfung/);
  assert.match(ui, /Wiederholungspaket/);
  assert.match(ui, /data-exam-repeat/);
  assert.match(ui, /data-exam-quota-remaining/);
  assert.match(ui, /kostenlos|kostet nichts extra/);
  assert.match(ui, /localStorage|saveActiveExam|loadActiveExam/);

  assert.match(settings, /Prüfungsinhalte aus dem Prüfungsmodus/);
  assert.match(settings, /Sicherungsdatei; darin stehen nur die Ergebnisse/);
  assert.match(settings, /in der Sicherung stehen nur die Ergebnisse/);
  assert.match(legal, /Prüfungsinhalte aus dem Prüfungsmodus/);
  assert.match(legal, /darin stehen nur die Ergebnisse/);
  assert.doesNotMatch(legal, /—/);

  assert.match(css, /\.dc-exam-entry\s*\{/);
  assert.match(css, /\.dc-exam-timer\.is-yellow\s*\{/);
  assert.match(css, /\.dc-exam-timer\.is-red/);
  assert.match(css, /\.dc-exam-qnav__btn\s*\{[\s\S]*?min-height:\s*44px/);
  assert.match(css, /@media \(max-width: 760px\)/);
});
