import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const {
  PROGRESS_FAST_PCT,
  PROGRESS_MIN_ATTEMPTS,
  PROGRESS_SITZT_PCT,
  PROGRESS_TOO_LITTLE,
  PROGRESS_TREND_LABELS,
  buildProgressReport,
  progressReviewLabel,
} = await import('../../app/src/fortschritt.js');
const { MODULE_CATALOG } = await import('../../app/src/modules.js');
const { gradeExerciseRound } = await import('../../app/src/uebungen.js');
const { updateTrainerReviews } = await import('../../src/lib/trainer.js');

const TODAY = '2026-12-25'; // Freitag; Woche Montag 21.12. bis Sonntag 27.12.2026

function record({
  id,
  runId = id,
  subjectId = 'bank-mathematik',
  subjectName = '',
  title = 'Übungsbestand Mathematik',
  topic = 'Ableitungen',
  prompt,
  earnedPoints = 1,
  points = 1,
  completedAt = '2026-12-21T10:00:00.000Z',
  durationMinutes = 5,
  timeUsedSeconds = 0,
  empty = false,
} = {}) {
  return {
    id,
    runId,
    subjectId,
    subjectName,
    title,
    topic,
    prompt: prompt || `Aufgabe ${id}`,
    points,
    earnedPoints,
    completedAt,
    durationMinutes,
    timeUsedSeconds,
    empty,
  };
}

function baseLearning(extra = {}) {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik', color: 'blue', icon: 'calculator' },
      { id: 's-de', name: 'Deutsch', color: 'amber', icon: 'book' },
      { id: 's-eng', name: 'Englisch', color: 'teal', icon: 'languages' },
    ],
    trainerAttempts: [],
    trainerReviews: [],
    trainerTopics: [],
    gradeHistory: [],
    mockAttempts: [],
    ...extra,
  };
}

test('Runde 35: Übungsbestand, Prüfungssimulation und Lernplan zählen im eigenen Fach, jede Aufgabe nur einmal', () => {
  const learning = baseLearning({
    trainerAttempts: [
      record({
        id: 'bank-1',
        runId: 'bank-run-mathematik',
        prompt: 'Ableitung von x²?',
        earnedPoints: 1,
        completedAt: '2026-12-21T10:00:00.000Z',
      }),
      // Dieselbe Aufgabe kam über einen zweiten Weg noch einmal an: gleiche id.
      record({
        id: 'bank-1',
        runId: 'plan-run-mathematik',
        prompt: 'Ableitung von x²?',
        earnedPoints: 0,
        completedAt: '2026-12-24T10:00:00.000Z',
      }),
      // Dieselbe Aufgabe noch einmal im selben Lauf, mit anderer id und Zeit.
      record({
        id: 'bank-1-again',
        runId: 'bank-run-mathematik',
        prompt: 'Ableitung von x²?',
        earnedPoints: 0,
        completedAt: '2026-12-21T11:00:00.000Z',
      }),
      record({
        id: 'sim-1',
        runId: 'exam-run-mathematik',
        title: 'Prüfungssimulation Mathematik · Klasse 10 · 45 Min.',
        prompt: 'Ableitung von x³?',
        earnedPoints: 0,
        completedAt: '2026-12-22T10:00:00.000Z',
        durationMinutes: 45,
      }),
      // Gleiche Aufgabe zur gleichen Zeit über einen anderen Weg gespeichert.
      record({
        id: 'sim-1-copy',
        runId: 'plan-copy-mathematik',
        prompt: 'Ableitung von x³?',
        earnedPoints: 0,
        completedAt: '2026-12-22T10:00:00.000Z',
      }),
      record({
        id: 'plan-1',
        runId: 'plan-run2-mathematik',
        prompt: 'Ableitung von 4x?',
        earnedPoints: 1,
        completedAt: '2026-12-23T10:00:00.000Z',
      }),
      // Leere Aufgaben sind keine Versuche.
      record({
        id: 'empty-1',
        prompt: 'Nicht beantwortet',
        earnedPoints: 0,
        empty: true,
        completedAt: '2026-12-23T11:00:00.000Z',
      }),
      // Zweites eigenes Fach: Englisch kommt aus dem Übungsbestand.
      record({
        id: 'eng-1',
        runId: 'bank-run-englisch',
        subjectId: 'bank-englisch',
        title: 'Übungsbestand Englisch',
        topic: 'Tenses',
        prompt: 'Present perfect?',
        earnedPoints: 1,
        completedAt: '2026-12-23T12:00:00.000Z',
      }),
    ],
    trainerReviews: [
      {
        subjectId: 'bank-mathematik',
        topic: 'Ableitungen',
        nextDueDate: '2026-12-26',
        updatedAt: '2026-12-23T10:00:00.000Z',
      },
    ],
  });
  const report = buildProgressReport({ learning, today: TODAY });
  const math = report.subjects.find((subject) => subject.id === 's-math');
  assert.ok(math, 'Mathematik ist ein eigenes Fach.');
  assert.equal(math.attempts, 3, 'Genau drei echte Aufgaben, keine Doppelzählung.');
  assert.equal(math.correct, 2);
  assert.equal(math.correctPct, 67);
  assert.equal(math.tooLittle, false);
  assert.deepEqual([...math.sources].sort(), ['bank', 'plan', 'simulation']);
  assert.ok(math.sourceLabels.includes('Übungsbestand'));
  assert.ok(math.sourceLabels.includes('Prüfungssimulation'));
  assert.ok(math.sourceLabels.includes('Lernplan'));

  const topic = math.topics.find((entry) => entry.title === 'Ableitungen');
  assert.ok(topic);
  assert.equal(topic.attempts, 3);
  assert.equal(topic.correct, 2);
  assert.equal(topic.correctPct, 67);
  assert.equal(topic.trendLabel, 'schlechter');
  assert.equal(topic.readinessLabel, 'fast');
  assert.match(topic.reviewLabel, /Morgen fällig/);
  assert.equal(topic.review.dueDate, '2026-12-26');

  const english = report.subjects.find((subject) => subject.id === 's-eng');
  assert.equal(english.attempts, 1);
  assert.equal(english.topics[0].title, 'Tenses');
  assert.equal(english.tooLittle, true);

  const german = report.subjects.find((subject) => subject.id === 's-de');
  assert.equal(german.attempts, 0);
  assert.equal(german.correctPct, null);
  assert.equal(german.tooLittle, true);
  assert.equal(german.topics.length, 0);

  assert.equal(report.unmapped.length, 0);
  assert.equal(report.totals.attempts, 4);
  assert.equal(report.totals.correct, 3);
});

test('Runde 35: Fachnamen und Kürzel werden zugeordnet, fremde Fächer bleiben ehrlich ohne Fach', () => {
  const learning = {
    subjects: [
      { id: 'own-1', name: 'Mathe' },
      { id: 'own-2', name: 'Physik' },
    ],
    trainerAttempts: [
      record({
        id: 'm1',
        runId: 'bank-1-mathematik',
        prompt: 'Satz des Pythagoras',
        topic: 'Geometrie',
        earnedPoints: 1,
      }),
      record({
        id: 'd1',
        runId: 'plan-1-deutsch',
        subjectId: 'bank-deutsch',
        title: 'Übungsbestand Deutsch',
        prompt: 'Getrennt oder zusammen?',
        topic: 'Rechtschreibung',
        earnedPoints: 1,
      }),
      // Eigenes Fach direkt über seine id (z. B. Prüfungstrainer oder Simulation).
      record({
        id: 'p1',
        runId: 'run-physik',
        subjectId: 'own-2',
        title: 'Prüfungssimulation Physik',
        prompt: 'Elektrisches Feld?',
        topic: 'Elektrizitätslehre',
        earnedPoints: 1,
      }),
    ],
  };
  const report = buildProgressReport({ learning, today: TODAY });
  const math = report.subjects.find((subject) => subject.id === 'own-1');
  assert.equal(math.attempts, 1, '„Mathe“ nimmt die Mathematik-Aufgaben an.');
  assert.equal(math.topics[0].title, 'Geometrie');

  const physics = report.subjects.find((subject) => subject.id === 'own-2');
  assert.equal(physics.attempts, 1, 'Direkte Fach-id zählt im eigenen Fach.');
  assert.equal(physics.topics[0].title, 'Elektrizitätslehre');

  assert.equal(report.unmapped.length, 1, 'Deutsch hat noch kein eigenes Fach.');
  const german = report.unmapped[0];
  assert.equal(german.name, 'Deutsch');
  assert.equal(german.attempts, 1);
  assert.match(german.hint, /Fach „Deutsch“/);
  assert.equal(report.totals.attempts, 3, 'Auch Ergebnisse ohne eigenes Fach gehen nicht verloren.');
});

test('Runde 35: Simulation aus dem Notenverlauf zählt nicht zusätzlich als rohe Simulation', () => {
  const attempt = {
    id: 'sim-own-1',
    subjectId: 'own-1',
    title: 'Prüfungssimulation Physik',
    subjectName: 'Physik',
    durationMinutes: 45,
    completedAt: '2026-12-22T12:00:00.000Z',
    tasks: [
      { id: 'T1', topic: 'Mechanik', prompt: 'Was ist Trägheit?', points: 5, earnedPoints: 5, empty: false },
      { id: 'T2', topic: 'Mechanik', prompt: 'Was ist Arbeit?', points: 5, earnedPoints: 3, empty: false },
    ],
  };
  const historyEntry = {
    id: 'mock:sim-own-1',
    attemptId: 'sim-own-1',
    kind: 'mock',
    title: 'Prüfungssimulation Physik',
    subjectId: 'own-1',
    completedAt: '2026-12-22T12:00:00.000Z',
    tasks: [
      { id: 'T1', topic: 'Mechanik', prompt: 'Was ist Trägheit?', totalPoints: 5, earnedPoints: 5 },
      { id: 'T2', topic: 'Mechanik', prompt: 'Was ist Arbeit?', totalPoints: 5, earnedPoints: 3 },
    ],
  };
  const learning = {
    subjects: [{ id: 'own-1', name: 'Physik' }],
    trainerAttempts: [],
    mockAttempts: [attempt],
    gradeHistory: [historyEntry],
  };
  const report = buildProgressReport({ learning, today: TODAY });
  const physics = report.subjects[0];
  assert.equal(physics.attempts, 2, 'Notenverlauf und rohe Simulation ergeben zusammen zwei Aufgaben.');
  assert.equal(physics.topics[0].attempts, 2);
  assert.equal(physics.minutes, 45, 'Die Dauer einer Simulation zählt einmal, nicht pro Aufgabe.');
  assert.equal(physics.correct, 1);
  assert.ok(physics.topics[0].tooLittle);
});

test('Runde 35: Wochenwerte und kleiner Verlauf über die letzten Wochen', () => {
  const learning = baseLearning({
    trainerAttempts: [
      // Aktuelle Woche: zwei Aufgaben in einer Runde = 5 Minuten, nicht 10.
      record({
        id: 'w-mon-1',
        runId: 'bank-w1-mathematik',
        prompt: 'Montag 1',
        earnedPoints: 1,
        completedAt: '2026-12-21T09:00:00.000Z',
        durationMinutes: 5,
      }),
      record({
        id: 'w-mon-2',
        runId: 'bank-w1-mathematik',
        prompt: 'Montag 2',
        earnedPoints: 1,
        completedAt: '2026-12-21T09:04:00.000Z',
        durationMinutes: 5,
      }),
      record({
        id: 'w-tue-sim',
        runId: 'exam-w2-mathematik',
        title: 'Prüfungssimulation Mathematik · Klasse 10 · 45 Min.',
        prompt: 'Dienstag Simulation',
        earnedPoints: 0,
        completedAt: '2026-12-22T10:00:00.000Z',
        durationMinutes: 45,
      }),
      record({
        id: 'w-wed-plan',
        runId: 'plan-w3-mathematik',
        prompt: 'Mittwoch Plan',
        earnedPoints: 1,
        completedAt: '2026-12-23T10:00:00.000Z',
        durationMinutes: 5,
      }),
      // Sonntag gehört noch zur aktuellen Woche.
      record({
        id: 'w-sun',
        runId: 'bank-w4-mathematik',
        prompt: 'Sonntag',
        earnedPoints: 0,
        completedAt: '2026-12-27T18:00:00.000Z',
        durationMinutes: 5,
      }),
      // Vorwoche: gemessene Zeit schlägt die gespeicherte Dauer.
      record({
        id: 'w-prev',
        runId: 'plan-prev-mathematik',
        prompt: 'Vorwoche',
        earnedPoints: 1,
        completedAt: '2026-12-18T10:00:00.000Z',
        durationMinutes: 5,
        timeUsedSeconds: 720,
      }),
      // Montag der Vorwoche gehört zur Vorwoche, nicht mehr zur aktuellen.
      record({
        id: 'w-prev-mon',
        runId: 'plan-prev2-mathematik',
        prompt: 'Vorwoche Montag',
        earnedPoints: 1,
        completedAt: '2026-12-14T10:00:00.000Z',
        durationMinutes: 5,
      }),
      // Sehr alte Aufgabe: zählt im Fach, aber nicht im 6-Wochen-Verlauf.
      record({
        id: 'w-old',
        runId: 'bank-old-mathematik',
        prompt: 'Alt',
        earnedPoints: 1,
        completedAt: '2026-10-01T10:00:00.000Z',
        durationMinutes: 5,
      }),
    ],
  });
  const report = buildProgressReport({ learning, today: TODAY });
  assert.equal(report.weeks.length, 6);
  assert.equal(report.weeks[0].key, '2026-11-16');
  assert.equal(report.weeks[5].key, '2026-12-21');
  assert.equal(report.weeks[5].isCurrent, true);
  assert.equal(report.weeks[5].label, 'Diese Woche');
  assert.equal(report.week.tasks, 5, 'Fünf beantwortete Aufgaben diese Woche.');
  assert.equal(report.week.correct, 3);
  assert.equal(report.week.minutes, 60, '5 + 45 + 5 + 5 Minuten, die Runde zählt einmal.');
  assert.equal(report.week.hasData, true);
  assert.equal(report.week.barWidth, 100);

  assert.equal(report.weeks[4].key, '2026-12-14');
  assert.equal(report.weeks[4].tasks, 2);
  assert.equal(report.weeks[4].correct, 2);
  assert.equal(report.weeks[4].minutes, 17, '12 gemessene Minuten + 5 gespeicherte Minuten.');
  assert.equal(report.weeks[4].barWidth, 40);
  for (const emptyWeek of report.weeks.slice(0, 4)) {
    assert.equal(emptyWeek.tasks, 0);
    assert.equal(emptyWeek.correct, 0);
    assert.equal(emptyWeek.minutes, 0);
    assert.equal(emptyWeek.hasData, false);
    assert.equal(emptyWeek.barWidth, 0);
  }
  const math = report.subjects.find((subject) => subject.id === 's-math');
  assert.equal(math.attempts, 8, 'Alle Aufgaben im Fach, auch die alte.');
});

test('Runde 35: Trend ist besser, gleich, schlechter – und ohne genug Daten noch kein Trend', () => {
  const make = (topic, earned, startDay = 10) =>
    earned.map((value, index) =>
      record({
        id: `${topic}-${index}`,
        runId: `bank-${topic}-${index}-mathematik`,
        topic,
        prompt: `${topic} Aufgabe ${index + 1}`,
        earnedPoints: value,
        completedAt: `2026-12-${String(startDay + index).padStart(2, '0')}T10:00:00.000Z`,
      }),
    );
  const learning = baseLearning({
    trainerAttempts: [
      ...make('Besser', [0, 0, 1, 1]),
      ...make('Schlechter', [1, 1, 0, 0]),
      ...make('Gleich', [1, 0, 1, 0]),
      ...make('Wenig', [1, 1]),
    ],
  });
  const report = buildProgressReport({ learning, today: TODAY });
  const math = report.subjects.find((subject) => subject.id === 's-math');
  const byTitle = Object.fromEntries(math.topics.map((topic) => [topic.title, topic]));

  assert.equal(byTitle.Besser.correctPct, 50);
  assert.equal(byTitle.Besser.trend, 'besser');
  assert.equal(byTitle.Besser.trendLabel, 'besser');
  assert.equal(byTitle.Besser.trendDetail, 'Zuletzt 2 von 2 richtig, davor 0 von 2');

  assert.equal(byTitle.Schlechter.correctPct, 50);
  assert.equal(byTitle.Schlechter.trend, 'schlechter');
  assert.equal(byTitle.Schlechter.trendLabel, 'schlechter');
  assert.equal(byTitle.Schlechter.trendDetail, 'Zuletzt 0 von 2 richtig, davor 2 von 2');

  assert.equal(byTitle.Gleich.trend, 'gleich');
  assert.equal(byTitle.Gleich.trendLabel, 'gleich');
  assert.equal(byTitle.Gleich.trendDetail, 'Zuletzt 1 von 2 richtig, davor 1 von 2');

  assert.equal(byTitle.Wenig.attempts, 2);
  assert.equal(byTitle.Wenig.correctPct, null);
  assert.equal(byTitle.Wenig.trend, 'none');
  assert.equal(byTitle.Wenig.trendLabel, 'noch kein Trend');
  assert.equal(byTitle.Wenig.trendDetail, '');
  assert.equal(byTitle.Wenig.readinessLabel, PROGRESS_TOO_LITTLE);
  assert.deepEqual(PROGRESS_TREND_LABELS, {
    besser: 'besser',
    gleich: 'gleich',
    schlechter: 'schlechter',
    none: 'noch kein Trend',
  });
});

test('Runde 35: Zu wenig Versuche stehen als Lücke da – keine Prozentzahl, kein erfundener Trend', () => {
  const learning = baseLearning({
    trainerAttempts: [
      record({ id: 'few-1', runId: 'bank-f1-mathematik', topic: 'Wenig', prompt: 'A', earnedPoints: 1 }),
      record({ id: 'few-2', runId: 'bank-f2-mathematik', topic: 'Wenig', prompt: 'B', earnedPoints: 0 }),
    ],
    trainerReviews: [
      { subjectId: 'bank-mathematik', topic: 'Wenig', nextDueDate: '2026-12-22', updatedAt: '2026-12-21T10:00:00.000Z' },
    ],
  });
  const report = buildProgressReport({ learning, today: TODAY });
  assert.equal(PROGRESS_MIN_ATTEMPTS, 3);
  const math = report.subjects.find((subject) => subject.id === 's-math');
  assert.equal(math.attempts, 2);
  assert.equal(math.tooLittle, true);
  assert.equal(math.correctPct, null, 'Das Fach zeigt keine Prozentzahl.');
  const topic = math.topics[0];
  assert.equal(topic.attempts, 2, 'Die echten Versuche werden trotzdem genannt.');
  assert.equal(topic.correct, 1);
  assert.equal(topic.correctPct, null);
  assert.equal(topic.barWidth, 0);
  assert.equal(topic.tooLittle, true);
  assert.equal(topic.trend, 'none');
  assert.equal(topic.trendLabel, 'noch kein Trend');
  assert.equal(topic.readiness, 'too_little');
  assert.equal(topic.readinessLabel, 'noch zu wenige Aufgaben für eine Aussage');
  assert.equal(topic.reviewLabel, 'Seit 3 Tagen fällig (22. Dez.)', 'Die echte Wiederholung bleibt sichtbar.');
  assert.equal(topic.sourceLabels.length, 1);
  assert.match(topic.sourceLabels[0], /Übungsbestand/);
  // Auch bei 0 Versuchen gibt es keinen Trend und keine Prozentzahl.
  const german = report.subjects.find((subject) => subject.id === 's-de');
  assert.equal(german.correctPct, null);
  assert.equal(german.tooLittle, true);
  assert.equal(report.totals.hasData, true);
});

test('Runde 35: Prüfungsreife in Worten sitzt, fast, noch üben – ohne Prozentzahl als Sicherheit', () => {
  const makeTopic = (topic, correctCount, totalCount) =>
    Array.from({ length: totalCount }, (_, index) =>
      record({
        id: `${topic}-${index}`,
        runId: `bank-${topic}-${index}-mathematik`,
        topic,
        prompt: `${topic} ${index}`,
        earnedPoints: index < correctCount ? 1 : 0,
        completedAt: `2026-12-${String(10 + index).padStart(2, '0')}T10:00:00.000Z`,
      }),
    );
  const learning = baseLearning({
    trainerAttempts: [
      ...makeTopic('Sitzt', 3, 3),
      ...makeTopic('Fast', 2, 3),
      ...makeTopic('Ueben', 1, 3),
      ...makeTopic('Grenze80', 4, 5),
      ...makeTopic('Grenze60', 3, 5),
      ...makeTopic('Unter60', 2, 5),
      // 119 von 200 = 59,5 %: angezeigt 60 %, aber die Prüfungsreife urteilt
      // auf der ungerundeten Quote und bleibt bei „noch üben“.
      ...makeTopic('Knapp', 119, 200),
    ],
  });
  const report = buildProgressReport({ learning, today: TODAY });
  const math = report.subjects.find((subject) => subject.id === 's-math');
  const byTitle = Object.fromEntries(math.topics.map((topic) => [topic.title, topic]));
  assert.equal(PROGRESS_SITZT_PCT, 80);
  assert.equal(PROGRESS_FAST_PCT, 60);
  assert.equal(byTitle.Sitzt.correctPct, 100);
  assert.equal(byTitle.Sitzt.readiness, 'sitzt');
  assert.equal(byTitle.Sitzt.readinessLabel, 'sitzt');
  assert.equal(byTitle.Fast.correctPct, 67);
  assert.equal(byTitle.Fast.readiness, 'fast');
  assert.equal(byTitle.Fast.readinessLabel, 'fast');
  assert.equal(byTitle.Ueben.correctPct, 33);
  assert.equal(byTitle.Ueben.readiness, 'noch_ueben');
  assert.equal(byTitle.Ueben.readinessLabel, 'noch üben');
  assert.equal(byTitle.Grenze80.correctPct, 80);
  assert.equal(byTitle.Grenze80.readinessLabel, 'sitzt');
  assert.equal(byTitle.Grenze60.correctPct, 60);
  assert.equal(byTitle.Grenze60.readinessLabel, 'fast');
  assert.equal(byTitle.Unter60.correctPct, 40);
  assert.equal(byTitle.Unter60.readinessLabel, 'noch üben');
  assert.equal(byTitle.Knapp.attempts, 200);
  assert.equal(byTitle.Knapp.correctPct, 60);
  assert.equal(byTitle.Knapp.readiness, 'noch_ueben');
  assert.equal(byTitle.Knapp.readinessLabel, 'noch üben');
  for (const topic of math.topics) {
    assert.equal(topic.readinessLabel.includes('%'), false, 'Die Prüfungsreife ist ein Wort, keine Prozentzahl.');
    assert.equal('readinessPct' in topic, false);
  }
});

test('Runde 35: Wiederholungstermin klar in Worten und Datum', () => {
  assert.equal(progressReviewLabel(null, TODAY).label, 'Noch keine Wiederholung geplant');
  assert.equal(progressReviewLabel({}, TODAY).label, 'Termin offen');
  assert.equal(
    progressReviewLabel({ nextDueDate: TODAY }, TODAY).label,
    'Heute fällig (25. Dez.)',
  );
  assert.equal(
    progressReviewLabel({ nextDueDate: '2026-12-26' }, TODAY).label,
    'Morgen fällig (26. Dez.)',
  );
  assert.equal(
    progressReviewLabel({ nextDueDate: '2026-12-28' }, TODAY).label,
    'In 3 Tagen fällig (28. Dez.)',
  );
  assert.equal(
    progressReviewLabel({ nextDueDate: '2026-12-23' }, TODAY).label,
    'Seit 2 Tagen fällig (23. Dez.)',
  );
  assert.equal(progressReviewLabel({ nextDueDate: '2026-12-23' }, TODAY).status, 'overdue');
});

test('Runde 35: Echte gemischte Übungsrunde zählt Minuten einmal und ordnet jedes Fach richtig zu', () => {
  const items = [
    { id: 'mix-m1', frage: 'Ableitung von x²?', antworten: ['2x', 'x²'], richtig: 0, thema: 'Ableitungen', fachKey: 'mathematik', klasse: 10, schwierigkeit: 'leicht' },
    { id: 'mix-m2', frage: 'Ableitung von 3x?', antworten: ['3', '3x²'], richtig: 0, thema: 'Ableitungen', fachKey: 'mathematik', klasse: 10, schwierigkeit: 'leicht' },
    { id: 'mix-d1', frage: 'Getrennt oder zusammen?', antworten: ['zusammen', 'getrennt'], richtig: 1, thema: 'Rechtschreibung', fachKey: 'deutsch', klasse: 10, schwierigkeit: 'leicht' },
    { id: 'mix-e1', frage: 'Present perfect?', antworten: ['have gone', 'went'], richtig: 0, thema: 'Tenses', fachKey: 'englisch', klasse: 10, schwierigkeit: 'leicht' },
  ];
  const outcome = gradeExerciseRound({
    items,
    answers: { 'mix-m1': 0, 'mix-m2': 1, 'mix-d1': 1, 'mix-e1': 0 },
    runId: 'bank-r35-mix-abc',
    now: '2026-12-23T10:00:00.000Z',
    today: '2026-12-23',
  });
  assert.equal(outcome.records.length, 4);
  assert.deepEqual(
    outcome.records.map((record) => record.runId).sort(),
    ['bank-r35-mix-abc-deutsch', 'bank-r35-mix-abc-englisch', 'bank-r35-mix-abc-mathematik', 'bank-r35-mix-abc-mathematik'],
    'Der echte Erzeuger speichert eine gemischte Runde als Läufe je Fach.',
  );
  const scheduledReviews = updateTrainerReviews([], outcome.reviewEntries, {
    today: outcome.dayKey,
    at: outcome.completedAt,
  });
  assert.ok(scheduledReviews.length >= 2);
  assert.ok(scheduledReviews.every((review) => review.nextDueDate === '2026-12-24'));
  const report = buildProgressReport({
    learning: baseLearning({ trainerAttempts: outcome.records, trainerReviews: scheduledReviews }),
    today: TODAY,
  });
  assert.equal(report.week.tasks, 4, 'Vier Aufgaben, auch wenn sie in drei Läufen liegen.');
  assert.equal(report.week.correct, 3);
  assert.equal(report.week.minutes, 5, 'Eine gemischte Runde dauert 5 Minuten, nicht 5 pro Fach.');
  assert.equal(report.totals.minutes, 5, 'Auch die Gesamtminuten zählen die Runde einmal.');
  const math = report.subjects.find((subject) => subject.id === 's-math');
  const german = report.subjects.find((subject) => subject.id === 's-de');
  const english = report.subjects.find((subject) => subject.id === 's-eng');
  assert.equal(math.attempts, 2);
  assert.equal(math.topics[0].title, 'Ableitungen');
  assert.equal(german.attempts, 1);
  assert.equal(german.topics[0].title, 'Rechtschreibung');
  assert.equal(english.attempts, 1);
  assert.equal(english.topics[0].title, 'Tenses');
  assert.equal(report.unmapped.length, 0);
  const ownerMinutes = math.minutes + german.minutes + english.minutes;
  assert.equal(ownerMinutes, 5, 'Die Fachminuten sind Anteile derselben 5 Minuten.');
  assert.ok(math.minutes >= 1 && german.minutes >= 1 && english.minutes >= 1, `${math.minutes}/${german.minutes}/${english.minutes}`);
  const mathTopic = math.topics[0];
  assert.equal(mathTopic.reviewLabel, 'Seit 1 Tag fällig (24. Dez.)', 'Die Wiederholung aus der echten Runde wird zugeordnet.');
  assert.match(german.topics[0].reviewLabel, /Seit 1 Tag fällig \(24\. Dez\.\)/);
  assert.ok(german.topics[0].sourceLabels.includes('Übungsbestand'));
});

test('Runde 35: Fortschritt bleibt im bestehenden Weg, ohne neuen Reiter, mit Textwerten und ehrlicher Optik', async () => {
  const view = read('src/components/learn/LearnProgress.jsx');
  assert.ok(view.includes('data-fortschritt'));
  assert.ok(view.includes('data-fortschritt-week'));
  assert.ok(view.includes('data-fortschritt-weeks'));
  assert.ok(view.includes('data-fortschritt-subject'));
  assert.ok(view.includes('Prüfungsreife:'));
  assert.ok(view.includes('Nächste Wiederholung'));
  assert.ok(view.includes('Trend'));
  assert.ok(view.includes('PROGRESS_TOO_LITTLE'));
  assert.ok(view.includes('dc-w-'));
  assert.equal(view.includes('style={{'), false, 'Keine Inline-Styles (CSP).');
  assert.equal(view.includes('<canvas'), false, 'Schlichte HTML-Diagramme statt Canvas.');
  assert.equal(view.includes('<svg'), false, 'Schlichte HTML-Diagramme statt SVG.');
  assert.ok(view.includes('aria-hidden="true"'), 'Diagrammbalken sind für Screenreader ausgeblendet; die Werte stehen als Text da.');

  const constants = read('app/src/fortschritt.js');
  for (const marker of [
    "sitzt: 'sitzt'",
    "fast: 'fast'",
    "noch_ueben: 'noch üben'",
    "noch zu wenige Aufgaben für eine Aussage",
    "besser: 'besser'",
    "gleich: 'gleich'",
    "schlechter: 'schlechter'",
    "none: 'noch kein Trend'",
  ]) {
    assert.ok(constants.includes(marker), `fortschritt.js enthält ${marker}`);
  }
  assert.ok(constants.includes('normalizeGradeHistory'));
  assert.ok(constants.includes('trainerAttempts'));

  const learnView = read('src/views/LearnView.jsx');
  assert.ok(learnView.includes("{ id: 'progress', label: 'Fortschritt'"), 'Der bestehende Fortschritt-Reiter bleibt.');
  assert.ok(learnView.includes("primary: ['trainer', 'mock', 'plan', 'methods', 'progress']"));
  assert.equal(
    MODULE_CATALOG.some((entry) => /fortschritt/i.test(`${entry.id} ${entry.label}`)),
    false,
    'Kein neuer Reiter in der Hauptnavigation.',
  );
  const modulesSource = read('app/src/modules.js');
  assert.equal(modulesSource.includes("id: 'fortschritt'"), false);

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnProgress.jsx');
  assert.ok(entry, 'Der öffentliche Patch-Ziel-Eintrag bleibt bestehen.');
  const patched = entry.patch(read(entry.file));
  assert.equal(entry.applied(patched), true, 'Der Fortschritt-Patch greift auf der neuen Ansicht.');
  assert.ok(patched.includes('Prozentwerte sind gerundet.'), 'Rundung bleibt benannt.');
  assert.ok(patched.includes('noch zu wenige Aufgaben für eine Aussage'));

  const css = read('app/src/public.css');
  assert.ok(css.includes('.dc-fortschritt-ready'));
  assert.ok(css.includes(".dc-fortschritt-ready.is-sitzt"));
  assert.ok(css.includes(".dc-fortschritt-ready.is-noch_ueben"));
  assert.ok(css.includes('@media print'));
  assert.ok(css.includes('.dc-fortschritt-week'));
  assert.ok(css.includes('overflow-wrap: anywhere'));
  assert.equal(css.includes('.dc-fortschritt { width: 320px'), false);
});
