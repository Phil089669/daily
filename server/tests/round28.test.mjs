import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const TODAY = '2027-01-04'; // Montag

function stateWith({ exams = [], subjects = null, topics = [], events = [], materials = [] } = {}) {
  const baseSubjects = subjects || [
    { id: 's-a', name: 'Prüfungsfach Alpha' },
    { id: 's-b', name: 'Prüfungsfach Beta' },
  ];
  const trainerTopics = topics.map(([subjectId, title, status = 'unsure'], index) => ({
    id: `tt-${index}`,
    subjectId,
    title,
    status,
    source: 'trainer',
  }));
  return {
    events,
    learning: {
      subjects: baseSubjects,
      exams,
      trainerTopics,
      materials,
      notes: [],
      cards: [],
      library: [],
      trainerAttempts: [],
      mockAttempts: [],
      plans: [],
      gradeHistory: [],
    },
  };
}

function exam(id, subjectId, date, title = 'Klausur') {
  return { id, title, subjectId, date, type: 'klassenarbeit' };
}

function wrongAttempt(id, subjectId, subjectName, completedAt, prompt, topic = 'Ableitungen') {
  return {
    id,
    subjectId,
    subjectName,
    completedAt,
    tasks: [
      {
        prompt,
        topic,
        points: 4,
        earnedPoints: 0,
        userAnswer: 'falsch',
        type: 'open',
      },
    ],
  };
}

test('Runde 28: Lernweg rückwärts, eine Einheit am Tag, Pausen, Wiederholungstag, Wochenende und Ferien', async () => {
  const { buildExamLearningPaths, holidayDatesFromState } = await import('../../app/src/examLearningPath.js');
  const alphaTopics = Array.from({ length: 16 }, (_, index) => `A${index + 1}`).map((title, index) => [
    's-a',
    title,
    index < 2 ? 'cannot' : 'unsure',
  ]);
  const betaTopics = ['B1', 'B2', 'B3'].map((title) => ['s-b', title, 'unsure']);
  const state = stateWith({
    exams: [exam('e-a', 's-a', '2027-01-18', 'Klausur Alpha'), exam('e-b', 's-b', '2027-01-21', 'Klausur Beta')],
    topics: [...alphaTopics, ...betaTopics],
    events: [
      { id: 'hol-1', title: 'Winterferien', date: '2027-01-11', endDate: '2027-01-12', start: '00:00', end: '', allDay: true },
      { id: 'normal', title: 'Zahnarzt', date: '2027-01-05', start: '09:00', end: '10:00' },
    ],
  });
  const result = buildExamLearningPaths(state, { today: TODAY });
  assert.equal(result.hasUpcoming, true);
  assert.equal(result.paths.length, 2);
  assert.deepEqual(holidayDatesFromState(state), ['2027-01-11', '2027-01-12']);

  const alpha = result.paths.find((entry) => entry.examId === 'e-a');
  const beta = result.paths.find((entry) => entry.examId === 'e-b');
  assert.ok(alpha && beta);

  // Rückwärts: der letzte Tag vor der Klausur ist immer der Wiederholungstag.
  const alphaLast = alpha.entries[alpha.entries.length - 1];
  assert.equal(alphaLast.date, '2027-01-17');
  assert.equal(alphaLast.kind, 'final');
  assert.equal(alphaLast.title, 'Wiederholungstag: Prüfungsfach Alpha');
  assert.match(alphaLast.topic, /Alle Themen mischen/);
  const betaLast = beta.entries[beta.entries.length - 1];
  assert.equal(betaLast.date, '2027-01-20');
  assert.equal(betaLast.kind, 'final');

  // Kein Eintrag am Klausurtag selbst, nichts in der Vergangenheit.
  for (const entry of [...alpha.entries, ...beta.entries]) {
    assert.ok(entry.date >= TODAY);
    assert.ok(entry.date < entry.examDate, 'Lerneinheit liegt vor der Klausur');
  }

  // Maximal eine Einheit pro Tag über alle Klausuren hinweg (geteilte Einträge zählen einmal).
  const uniqueEntries = new Map();
  for (const entry of [...alpha.entries, ...beta.entries]) uniqueEntries.set(entry.id, entry);
  const perDate = new Map();
  for (const entry of uniqueEntries.values()) {
    perDate.set(entry.date, (perDate.get(entry.date) || 0) + 1);
  }
  for (const [date, count] of perDate.entries()) {
    assert.ok(count <= 1, `${date} hat ${count} Einheiten`);
  }
  // Kein Fach doppelt am selben Tag.
  for (const date of perDate.keys()) {
    const subjectsAtDate = [...uniqueEntries.values()]
      .filter((entry) => entry.date === date)
      .flatMap((entry) => entry.subjectName.split(' + '));
    assert.equal(new Set(subjectsAtDate).size, subjectsAtDate.length, `Fach doppelt am ${date}`);
  }

  // Pausen sind eingeplant und sichtbar (mindestens ein Sonntag und ein Tagesrhythmus).
  assert.ok(alpha.days.some((row) => row.pause), 'Alpha braucht Pausentage');
  assert.ok(alpha.days.some((row) => row.weekend), 'Wochenende ist markiert');
  assert.ok(alpha.days.some((row) => row.ferien), 'Ferien sind markiert');
  assert.ok(alpha.days.some((row) => row.date === '2027-01-11' && row.ferien), 'Ferientag erkannt');
  assert.equal(alpha.days.some((row) => row.pause && row.reviewDay), false, 'Wiederholungstag ist keine Pause');

  // Wochenende 25 Min, Ferien 20 Min, Werktag 30 Min, Wiederholungstag 30 Min.
  const weekendEntry = alpha.entries.find((entry) => entry.dayType === 'weekend' && entry.kind !== 'final');
  const ferienEntry = [...alpha.entries, ...beta.entries].find((entry) => entry.dayType === 'ferien');
  const weekdayEntry = alpha.entries.find((entry) => entry.dayType === 'weekday' && entry.kind === 'learn');
  assert.equal(weekendEntry.minutes, 25);
  assert.equal(ferienEntry.minutes, 20);
  assert.equal(weekdayEntry.minutes, 30);
  assert.equal(alphaLast.minutes, 30);

  // Schwache Themen stehen zuerst nah an der Klausur, Ferien-Tage sind sanfter.
  const alphaLearn = alpha.entries.filter((entry) => entry.kind === 'learn' || entry.kind === 'review');
  assert.ok(alphaLearn.some((entry) => entry.weak));
  assert.ok(alphaLearn.length >= 5);

  // Ehrlicher Umgang mit zu vielen Themen: nicht alle passen, Rest wird genannt.
  assert.ok(alpha.unscheduledTopics.length > 0, 'Zu viele Themen werden ehrlich als offen genannt');
  assert.ok(alpha.topicCount > alpha.units - 1);
  assert.equal(result.todayFocus.buttonLabel, 'Jetzt üben');
  assert.equal(result.mistakes.open, 0);
});

test('Runde 28: Fehlerheft wiederholt nach 1, 3, 7 und 14 Tagen, sicher Sitzen kommt seltener', async () => {
  const book = await import('../../app/src/mistakeBook.js');
  assert.deepEqual(book.MISTAKE_REVIEW_INTERVALS, [1, 3, 7, 14]);

  let current = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    wrongAttempt('r1', 's-a', 'Prüfungsfach Alpha', '2027-01-03T10:00:00.000Z', 'Aufgabe 1'),
  );
  let entry = current.entries[0];
  assert.equal(entry.reviewStage, 0);
  assert.equal(entry.intervalDays, 1);
  assert.equal(entry.nextReviewOn, '2027-01-04', 'Falsche Aufgabe kommt nach 1 Tag wieder');
  assert.equal(entry.settled, false);
  assert.equal(book.isMistakeDue(entry, '2027-01-03'), false);
  assert.equal(book.isMistakeDue(entry, '2027-01-04'), true);
  assert.equal(book.buildDueMistakeQueue(current.entries, { today: '2027-01-04' }).length, 1);
  // Die Tagesrunde hält den Abstand ein: am falschen Tag ist die Aufgabe nicht dran.
  assert.equal(book.buildTodayRound(current.entries, { today: '2027-01-03' }).length, 0, 'Nicht fällige Aufgabe nicht in der Tagesrunde');
  assert.equal(book.buildTodayRound(current.entries, { today: '2027-01-04' }).length, 1, 'Fällige Aufgabe kommt in die Tagesrunde');
  // Ehrlicher Blick: nur beantwortete falsche Aufgaben landen im Fehlerheft.
  assert.equal(
    book.countWrongAttemptTasks([
      { prompt: 'A', points: 4, earnedPoints: 0, userAnswer: 'falsch' },
      { prompt: 'B', points: 4, earnedPoints: 0, userAnswer: '' },
      { prompt: 'C', points: 4, earnedPoints: 4, userAnswer: 'richtig' },
    ]),
    1,
    'Leere und richtige Aufgaben werden nicht als Fehlerheft-Eintrag gezählt',
  );

  // Richtig am 04.01. → nächster Abstand 3 Tage.
  current = book.applyMistakePracticeResult(current, entry.id, true, { at: '2027-01-04T10:00:00.000Z' });
  entry = current.entries[0];
  assert.equal(entry.reviewStage, 1);
  assert.equal(entry.intervalDays, 3);
  assert.equal(entry.nextReviewOn, '2027-01-07');
  assert.equal(entry.correctStreak, 1);
  assert.equal(entry.settled, false);
  assert.equal(book.isMistakeDue(entry, '2027-01-06'), false);
  assert.equal(book.isMistakeDue(entry, '2027-01-07'), true);

  // Richtig am 07.01. → 7 Tage; zweimal in Folge heißt gesessen, bleibt aber als Auffrischung geplant.
  current = book.applyMistakePracticeResult(current, entry.id, true, { at: '2027-01-07T10:00:00.000Z' });
  entry = current.entries[0];
  assert.equal(entry.reviewStage, 2);
  assert.equal(entry.intervalDays, 7);
  assert.equal(entry.nextReviewOn, '2027-01-14');
  assert.equal(entry.correctStreak, 2);
  assert.equal(entry.settled, true);
  assert.equal(book.buildTodayRound(current.entries, { today: '2027-01-07' }).length, 0, 'Gesessen nicht mehr in der offenen Runde');
  const refresh = book.buildTodayRound(current.entries, { today: '2027-01-14' });
  assert.equal(refresh.length, 1, 'Auffrischung kommt nach 7 Tagen wieder');
  assert.equal(refresh[0].id, entry.id);
  assert.match(book.mistakeReviewLabel(entry, '2027-01-14'), /Auffrischung fällig/);

  // Richtig am 14.01. → 14 Tage.
  current = book.applyMistakePracticeResult(current, entry.id, true, { at: '2027-01-14T10:00:00.000Z' });
  entry = current.entries[0];
  assert.equal(entry.reviewStage, 3);
  assert.equal(entry.intervalDays, 14);
  assert.equal(entry.nextReviewOn, '2027-01-28');
  assert.equal(entry.reviewMastered, false);
  assert.equal(book.buildTodayRound(current.entries, { today: '2027-01-27' }).length, 0);

  // Richtig am 28.01. → sicher gesessen, keine Pflicht-Wiederholung mehr.
  current = book.applyMistakePracticeResult(current, entry.id, true, { at: '2027-01-28T10:00:00.000Z' });
  entry = current.entries[0];
  assert.equal(entry.reviewStage, 4);
  assert.equal(entry.reviewMastered, true);
  assert.equal(entry.nextReviewOn, '');
  assert.equal(book.isMistakeDue(entry, '2027-03-01'), false);
  assert.equal(book.buildTodayRound(current.entries, { today: '2027-03-01' }).length, 0);
  assert.match(book.mistakeReviewLabel(entry, '2027-03-01'), /Sitzt sicher/);

  // Erneut falsch: zurück auf Abstand 1 Tag, offen.
  current = book.recordTrainerAttempt(
    current,
    wrongAttempt('r2', 's-a', 'Prüfungsfach Alpha', '2027-02-01T10:00:00.000Z', 'Aufgabe 1'),
  );
  entry = current.entries[0];
  assert.equal(entry.reviewStage, 0);
  assert.equal(entry.intervalDays, 1);
  assert.equal(entry.nextReviewOn, '2027-02-02');
  assert.equal(entry.settled, false);
  assert.equal(entry.reviewMastered, false);

  // Ehrliche Statistik: offen, gesessen, heute fällig, nächste Wiederholung.
  const stats = book.mistakeScheduleStats(current.entries, '2027-02-02');
  assert.equal(stats.total, 1);
  assert.equal(stats.open, 1);
  assert.equal(stats.settled, 0);
  assert.equal(stats.dueToday, 1);
  assert.equal(stats.dueOpen, 1);

  // Ohne Einträge klare Nullwerte.
  assert.deepEqual(book.mistakeScheduleStats([], '2027-02-02'), {
    total: 0,
    open: 0,
    settled: 0,
    mastered: 0,
    dueToday: 0,
    dueOpen: 0,
    dueRefresh: 0,
    nextReviewOn: '',
  });
});

test('Runde 28: Wiederholungen kommen erst nach dem ersten Lernen, Tagesfokus ist heute eine Lerneinheit', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const state = stateWith({
    exams: [exam('e-a', 's-a', '2027-01-18', 'Klausur Alpha')],
    topics: [
      ['s-a', 'Ableitungen', 'cannot'],
      ['s-a', 'Integralrechnung', 'unsure'],
      ['s-a', 'Vektoren', 'unsure'],
      ['s-a', 'Stochastik', 'unsure'],
    ],
  });
  const result = buildExamLearningPaths(state, { today: TODAY });
  const path = result.paths[0];
  const topicEntries = path.entries
    .filter((entry) => entry.kind === 'learn' || entry.kind === 'review')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.ok(topicEntries.some((entry) => entry.kind === 'review'), 'Es gibt Wiederholungen');
  const lastLearn = topicEntries.map((entry) => entry.kind).lastIndexOf('learn');
  const firstReview = topicEntries.findIndex((entry) => entry.kind === 'review');
  assert.ok(lastLearn < firstReview, 'Erst alle Themen lernen, danach wiederholen');
  assert.equal(topicEntries[0].kind, 'learn', 'Der erste Tag lernt ein Thema, statt es zu wiederholen');
  assert.ok(topicEntries.filter((entry) => entry.kind === 'review').every((entry) => entry.step >= 1), 'Wiederholungsstufe steigt chronologisch');
  assert.equal(result.todayFocus.entryKind, 'learn', 'Heute steht eine neue Einheit an, keine Wiederholung');
  assert.doesNotMatch(result.todayFocus.detail, /Wiederholung/);
});

test('Runde 28: Grenzfall Klausur morgen – nur der Wiederholungstag heute', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const state = stateWith({
    exams: [exam('e-morgen', 's-a', '2027-01-05', 'Klausur Alpha')],
    topics: [['s-a', 'A1'], ['s-a', 'A2'], ['s-a', 'A3']],
  });
  const result = buildExamLearningPaths(state, { today: TODAY });
  assert.equal(result.hasUpcoming, true);
  const path = result.paths[0];
  assert.equal(path.daysLeft, 1);
  assert.equal(path.entries.length, 1);
  assert.equal(path.entries[0].date, TODAY);
  assert.equal(path.entries[0].kind, 'final');
  assert.equal(path.entries[0].title, 'Wiederholungstag: Prüfungsfach Alpha');
  assert.equal(path.entries.some((entry) => entry.kind === 'learn'), false, 'Kein neues Thema mehr');
  assert.equal(result.todayFocus.kind, 'exam');
  assert.equal(result.todayFocus.buttonLabel, 'Jetzt üben');
  assert.match(result.todayFocus.title, /Wiederholungstag/);
  assert.equal(result.todayFocus.minutes, 30);
  assert.ok(path.note === '');
});

test('Runde 28: Grenzfall Klausur vorbei und keine Klausur – klare nächste Schritte statt leerer Seite', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const book = await import('../../app/src/mistakeBook.js');

  const past = buildExamLearningPaths(
    stateWith({ exams: [exam('e-past', 's-a', '2027-01-03', 'Klausur vorbei')] }),
    { today: TODAY },
  );
  assert.equal(past.hasUpcoming, false);
  assert.equal(past.pastExamCount, 1);
  assert.equal(past.paths.length, 0);
  assert.equal(past.todayFocus.kind, 'setup');
  assert.equal(past.todayFocus.buttonLabel, 'Klausur anlegen');
  assert.match(past.todayFocus.title, /Keine kommende Klausur/);
  assert.match(past.todayFocus.detail, /Vergangenheit/);
  assert.match(past.todayFocus.note, /Fehlerheft ist leer/);

  const none = buildExamLearningPaths(stateWith({ exams: [] }), { today: TODAY });
  assert.equal(none.hasUpcoming, false);
  assert.equal(none.pastExamCount, 0);
  assert.equal(none.todayFocus.kind, 'setup');
  assert.match(none.todayFocus.title, /Noch keine Klausur/);
  assert.match(none.todayFocus.detail, /Datum und Fach/);
  assert.match(none.todayFocus.note, /Falsche Antworten aus Trainer und Simulation/);

  // Mit offenem Fehlerheft und ohne Klausur: genau eine fällige Sache + klarer Klausur-Hinweis.
  let current = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    wrongAttempt('r1', 's-a', 'Prüfungsfach Alpha', '2027-01-03T10:00:00.000Z', 'Aufgabe 1', 'Ableitungen'),
  );
  const noExamWithMistake = buildExamLearningPaths(stateWith({ exams: [] }), {
    today: TODAY,
    mistakeBook: current,
  });
  assert.equal(noExamWithMistake.todayFocus.kind, 'mistake');
  assert.equal(noExamWithMistake.todayFocus.buttonLabel, 'Jetzt üben');
  assert.match(noExamWithMistake.todayFocus.title, /Fehlerheft: Ableitungen/);
  assert.match(noExamWithMistake.todayFocus.note, /Klausur/);
  assert.equal(noExamWithMistake.todayFocus.dueCount, 1);
  assert.equal(noExamWithMistake.mistakes.open, 1);
});

test('Runde 28: Grenzfall zwei Klausuren am selben Tag – gemeinsamer Wiederholungstag, kein Fach doppelt, eine Einheit pro Tag', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const state = stateWith({
    exams: [
      exam('e-a', 's-a', '2027-01-12', 'Klausur Alpha'),
      exam('e-b', 's-b', '2027-01-12', 'Klausur Beta'),
    ],
    topics: [
      ['s-a', 'A1'],
      ['s-a', 'A2'],
      ['s-a', 'A3'],
      ['s-b', 'B1'],
      ['s-b', 'B2'],
      ['s-b', 'B3'],
    ],
  });
  const result = buildExamLearningPaths(state, { today: TODAY });
  assert.equal(result.paths.length, 2);
  assert.equal(result.paths[0].examDate, result.paths[1].examDate);
  assert.equal(result.todayFocus.dueCount, 0);
  assert.ok(result.upcomingExams.length === 2);
  for (const path of result.paths) {
    assert.equal(path.entries[path.entries.length - 1].kind, 'final');
    assert.equal(path.entries[path.entries.length - 1].date, '2027-01-11');
  }
  const finals = result.paths.map((path) => path.reviewDay).filter(Boolean);
  assert.equal(new Set(finals.map((entry) => entry.id)).size, 1, 'Ein gemeinsamer Wiederholungstag');
  assert.match(finals[0].title, /Prüfungsfach Alpha \+ Prüfungsfach Beta/);
  assert.equal(finals[0].date, '2027-01-11');

  // Jede Klausur bekommt eigene Lerneinheiten, keine Überschneidung am selben Tag.
  for (const path of result.paths) {
    assert.ok(path.entries.some((entry) => entry.kind === 'learn'), `${path.title} braucht Lerneinheiten`);
    assert.ok(path.entries.filter((entry) => entry.kind === 'learn').every((entry) => path.subjectName.split(' + ').includes(entry.subjectName)));
  }
  const unique = new Map();
  for (const path of result.paths) for (const entry of path.entries) unique.set(entry.id, entry);
  const byDate = new Map();
  for (const entry of unique.values()) {
    if (!byDate.has(entry.date)) byDate.set(entry.date, []);
    byDate.get(entry.date).push(entry);
  }
  for (const [date, list] of byDate.entries()) {
    assert.equal(list.length, 1, `${date} hat mehr als eine Einheit`);
    const subjects = list[0].subjectName.split(' + ');
    assert.equal(new Set(subjects).size, subjects.length, `Fach doppelt am ${date}`);
  }
  // Beide Fächer bekommen sichtbare Tage; der jeweils andere Tag ist als belegt markiert.
  for (const path of result.paths) {
    assert.ok(path.days.some((row) => row.own), `${path.title} hat eigene Tage`);
    assert.ok(path.days.some((row) => row.occupied), `${path.title} zeigt belegte Tage`);
  }
});

test('Runde 28: fällige Fehlerheft-Aufgabe plant sich in den Lernweg ein und steht als eine Sache heute oben', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const book = await import('../../app/src/mistakeBook.js');
  let current = book.recordTrainerAttempt(
    book.emptyMistakeBook(),
    wrongAttempt('r1', 's-a', 'Prüfungsfach Alpha', '2027-01-04T10:00:00.000Z', 'Ableitung erklären', 'Ableitungen'),
  );
  // Morgen fällig, nicht heute: heute bleibt die geplante Einheit dran, das Fehlerheft wird ehrlich gezählt.
  const tomorrow = buildExamLearningPaths(
    stateWith({ exams: [exam('e-a', 's-a', '2027-01-12')], topics: [['s-a', 'A1'], ['s-a', 'A2']] }),
    { today: TODAY, mistakeBook: current },
  );
  assert.equal(tomorrow.todayFocus.kind, 'practice');
  assert.equal(tomorrow.mistakes.open, 1);
  assert.equal(tomorrow.mistakes.dueToday, 0);

  const todayResult = buildExamLearningPaths(
    stateWith({ exams: [exam('e-a', 's-a', '2027-01-12')], topics: [['s-a', 'A1'], ['s-a', 'A2']] }),
    { today: '2027-01-05', mistakeBook: current },
  );
  assert.equal(todayResult.todayFocus.kind, 'mistake');
  assert.equal(todayResult.todayFocus.action, 'mistake');
  assert.equal(todayResult.todayFocus.buttonLabel, 'Jetzt üben');
  assert.match(todayResult.todayFocus.title, /Fehlerheft: Ableitungen/);
  assert.equal(todayResult.mistakes.open, 1);
  assert.equal(todayResult.mistakes.dueToday, 1);

  const alpha = todayResult.paths[0];
  const mistakeEntry = alpha.entries.find((entry) => entry.kind === 'mistake');
  assert.ok(mistakeEntry, 'Fällige Fehlerheft-Aufgabe steht im Lernweg');
  assert.equal(mistakeEntry.date, '2027-01-05');
  assert.equal(mistakeEntry.mistakeId, current.entries[0].id);
  assert.equal(mistakeEntry.minutes, 15);
  assert.match(mistakeEntry.title, /Fehlerheft: Ableitungen/);
  assert.equal(alpha.days.find((row) => row.date === '2027-01-05').entry.kind, 'mistake');
  // Keine zweite Einheit am selben Tag.
  assert.equal(alpha.entries.filter((entry) => entry.date === '2027-01-05').length, 1);
});

test('Runde 28: Oberfläche, Offline-Bausteine und Prüfungsmodus sind ehrlich eingebunden', () => {
  const todayPage = readSource('app/src/TodayPage.jsx');
  assert.match(todayPage, /ExamPathFocus/);
  assert.match(todayPage, /<ExamPathFocus/);
  const focus = readSource('app/src/ExamPathFocus.jsx');
  for (const marker of [
    'data-today-focus',
    'data-today-focus-countdown',
    'data-today-focus-one',
    'data-today-focus-title',
    'data-today-focus-detail',
    'data-today-focus-note',
    'data-today-focus-button',
    'data-today-focus-same-day',
  ]) {
    assert.ok(focus.includes(marker), `${marker} fehlt im Tagesblick-Fokus.`);
  }
  assert.match(focus, /Jetzt üben/);
  assert.match(focus, /genau eine Sache/);
  assert.equal(focus.includes('fetch('), false);
  assert.equal(focus.includes('XMLHttpRequest'), false);

  const pathView = readSource('app/src/ExamPathView.jsx');
  for (const marker of [
    'data-exam-path',
    'data-exam-path-empty',
    'data-exam-path-tabs',
    'data-exam-path-tab',
    'data-exam-path-today',
    'data-exam-path-panel',
    'data-exam-path-mistakes',
    'data-exam-path-shortfall',
    'data-exam-path-days',
    'data-exam-path-day',
    'data-exam-path-legend',
    'data-exam-path-holidays',
    'data-exam-path-note',
    'data-exam-path-create-exam',
  ]) {
    assert.ok(pathView.includes(marker), `${marker} fehlt im Lernweg.`);
  }
  assert.match(pathView, /Wochenende/);
  assert.match(pathView, /Ferien/);
  assert.match(pathView, /Pause/);
  assert.match(pathView, /Wiederholungstag/);
  assert.match(pathView, /1, 3, 7 und 14 Tagen/);
  assert.equal(pathView.includes('fetch('), false);
  assert.equal(pathView.includes('XMLHttpRequest'), false);

  const studyPlan = readSource('app/src/StudyPlanView.jsx');
  assert.match(studyPlan, /ExamPathView/);
  assert.match(studyPlan, /data-open-exam-path/);
  assert.match(studyPlan, /Lernweg je Klausur/);

  const mistakeView = readSource('app/src/MistakeBookView.jsx');
  for (const marker of ['data-mistake-schedule', 'data-mistake-stat="due"', 'data-mistake-review', 'data-mistake-feedback-spacing']) {
    assert.ok(mistakeView.includes(marker), `${marker} fehlt im Fehlerheft.`);
  }
  assert.match(mistakeView, /1, 3, 7 und 14 Tagen/);
  assert.match(mistakeView, /mistakeStart\.v1/);
  assert.match(mistakeView, /buildTodayRound\(book\.entries, \{ limit: MISTAKE_ROUND_SIZE, today: todayKey \}\)/);

  const sim = readSource('app/src/ExamSimulation.jsx');
  for (const marker of [
    'data-exam-sim-rules',
    'data-exam-sim-no-help',
    'data-exam-sim-honest',
    'data-exam-sim-subject-result',
    'data-exam-sim-honest-sat',
    'data-exam-sim-honest-missed',
    'data-exam-sim-mistake-note',
  ]) {
    assert.ok(sim.includes(marker), `${marker} fehlt im Prüfungsmodus.`);
  }
  assert.match(sim, /Prüfungsmodus/);
  assert.match(sim, /Keine Hilfen/);
  assert.match(sim, /Ehrlicher Blick: Was saß, was nicht/);
  assert.match(sim, /automatisch im Fehlerheft gelandet/);
  assert.match(sim, /Auswertung nach Fach und Thema/);
  assert.ok(sim.includes('recordSimulationInStorage(attempt)'));

  const css = readSource('app/src/publicPolish.css');
  for (const selector of [
    '.dc-path-focus',
    '.dc-path-day.is-ferien',
    '.dc-path-day.is-pause',
    '.dc-path-day.is-reviewday',
    '.dc-examsim-rules',
    '.dc-examsim-honest',
    '.dc-examsim-nohelp',
    '.dc-mb-schedule',
  ]) {
    assert.ok(css.includes(selector), `${selector} fehlt im R28-CSS.`);
  }

  const moduleSource = readSource('app/src/examLearningPath.js');
  assert.equal(moduleSource.includes('fetch('), false);
  assert.equal(moduleSource.includes('XMLHttpRequest'), false);
  assert.equal(moduleSource.includes('apiKey'), false);
  assert.equal(moduleSource.includes('localStorage'), false);
  assert.match(moduleSource, /MISTAKE_REVIEW_INTERVALS/);
  assert.match(moduleSource, /Runde 28/);
});
