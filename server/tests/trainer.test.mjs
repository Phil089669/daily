import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  buildTrainerReport,
  buildTrainerSources,
  reviewDueLabel,
  suggestTrainerTopics,
  trainerStepLabel,
  trainerTopicSourceLabel,
  updateTrainerReviews,
} from '../../src/lib/trainer.js';

const TODAY = '2026-12-22';

function baseLearning() {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik', color: 'blue', icon: 'calculator' },
      { id: 's-de', name: 'Deutsch', color: 'violet', icon: 'book' },
    ],
    exams: [],
    materials: [
      {
        id: 'm1',
        title: 'Merkblatt: Pythagoras',
        subjectId: 's-math',
        kind: 'text',
        text: 'Satz des Pythagoras: a² + b² = c². In jedem rechtwinkligen Dreieck gilt dieser Zusammenhang.',
        createdAt: '2026-12-10',
      },
      {
        id: 'm2',
        title: 'Lineare Funktionen',
        subjectId: 's-math',
        kind: 'text',
        text: 'Eine lineare Funktion hat die Form y = m x + b. Die Steigung ist m.',
        createdAt: '2026-12-11',
      },
      {
        id: 'm3',
        title: 'Ohne Text',
        subjectId: 's-math',
        kind: 'text',
        text: '',
      },
      {
        id: 'm4',
        title: 'Gedichtanalyse',
        subjectId: 's-de',
        kind: 'text',
        text: 'Strophe, Vers und Reim.',
        createdAt: '2026-12-12',
      },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Satzgruppe des Pythagoras',
        subjectId: 's-math',
        origin: 'manual',
        sourceMaterials: [],
        sections: [
          { heading: 'Satz des Pythagoras', points: [{ text: 'a² + b² = c²' }] },
          { heading: 'Höhensatz', points: [{ text: 'h² = p · q' }] },
          { heading: 'Satz des Pythagoras', points: [{ text: 'doppelt' }] },
        ],
        definitions: [],
        questions: [],
        createdAt: '2026-12-12',
        updatedAt: '2026-12-15',
      },
      {
        id: 'n2',
        title: 'Deutsch Zettel',
        subjectId: 's-de',
        origin: 'manual',
        sourceMaterials: [],
        sections: [{ heading: 'Stilmittel', points: [{ text: 'Metapher' }] }],
        definitions: [],
        questions: [],
        createdAt: '2026-12-12',
        updatedAt: '2026-12-12',
      },
    ],
    trainerTopics: [
      { id: 't0', subjectId: 's-math', title: 'Lineare Funktionen', source: 'manual' },
    ],
  };
}

function attempt(id, topic, points, earnedPoints, day = '2026-12-20') {
  return {
    id,
    subjectId: 's-math',
    topic,
    prompt: `Aufgabe zu ${topic}`,
    points,
    earnedPoints,
    answer: 'Musterlösung',
    createdAt: `${day}T10:00:00.000Z`,
    completedAt: `${day}T10:00:00.000Z`,
  };
}

test('Prüfungstrainer: normalizeLearning säubert Themen, Aufgaben und Wiederholungen', () => {
  const learning = normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik', color: 'blue', icon: 'calculator' }],
    trainerTopics: [
      { id: 't1', subjectId: 's-math', title: '  Pythagoras  ', source: 'note' },
      { id: 't2', subjectId: 's-math', title: 'pythagoras', source: 'material' },
      { id: 't3', subjectId: 's-math', title: 'Ableitung', source: 'quatsch' },
      { id: 't4', subjectId: 'fehlt', title: 'Fremd' },
      { id: 't5', subjectId: 's-math', title: '   ' },
    ],
    trainerAttempts: [
      {
        id: 'a1',
        subjectId: 's-math',
        topic: 'Pythagoras',
        prompt: ' Berechne die Hypotenuse. ',
        points: 8,
        earnedPoints: 99,
        answer: 'c = 5',
        feedback: 'Fast.',
        missing: 'Einheit fehlt.',
        repeat: 'Satz des Pythagoras wiederholen.',
        sources: [{ id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' }],
        sourceIds: ['m1', 'fremd'],
        mode: 'full',
        completedAt: '2026-12-21T10:00:00.000Z',
      },
      { id: 'a2', subjectId: 's-math', topic: 'Ohne Aufgabe', prompt: '' },
      { id: 'a3', subjectId: 'fehlt', topic: 'Fremd', prompt: 'Test' },
    ],
    trainerReviews: [
      {
        id: 'r1',
        subjectId: 's-math',
        topic: 'Pythagoras',
        step: 9,
        nextDueDate: '2026-12-23',
        lastPct: 140,
      },
      {
        id: 'r2',
        subjectId: 's-math',
        topic: 'pythagoras',
        step: 1,
        nextDueDate: 'bald',
      },
      { id: 'r3', subjectId: 's-math', topic: 'Ableitung', step: 0, nextDueDate: 'bald' },
    ],
  });

  assert.deepEqual(
    learning.trainerTopics.map((topic) => [topic.title, topic.source]),
    [
      ['Pythagoras', 'note'],
      ['Ableitung', 'manual'],
    ],
  );
  assert.equal(learning.trainerAttempts.length, 1);
  const saved = learning.trainerAttempts[0];
  assert.equal(saved.prompt, 'Berechne die Hypotenuse.');
  assert.equal(saved.earnedPoints, 8);
  assert.equal(saved.mode, 'full');
  assert.equal(saved.missing, 'Einheit fehlt.');
  assert.equal(saved.repeat, 'Satz des Pythagoras wiederholen.');
  assert.deepEqual(saved.sourceIds, ['m1']);

  assert.equal(learning.trainerReviews.length, 2);
  assert.equal(learning.trainerReviews[0].step, 3);
  assert.equal(learning.trainerReviews[0].lastPct, 100);
  assert.equal(learning.trainerReviews[1].topic, 'Ableitung');
  assert.equal(learning.trainerReviews[1].step, 1);
  assert.equal(learning.trainerReviews[1].nextDueDate, '');
});

test('Prüfungstrainer: Themenvorschläge kommen aus Lernzetteln und Materialien des Fachs', () => {
  const learning = baseLearning();
  const suggestions = suggestTrainerTopics(learning, 's-math');
  const titles = suggestions.map((item) => item.title);
  assert.ok(titles.includes('Satzgruppe des Pythagoras'));
  assert.ok(titles.includes('Satz des Pythagoras'));
  assert.ok(titles.includes('Höhensatz'));
  assert.ok(titles.includes('Pythagoras'));
  assert.equal(titles.includes('Lineare Funktionen'), false, 'bereits angelegtes Thema wird nicht doppelt vorgeschlagen');
  assert.equal(titles.includes('Gedichtanalyse'), false, 'anderes Fach wird nicht vorgeschlagen');
  assert.equal(titles.includes('Deutsch Zettel'), false);
  assert.equal(new Set(titles.map((title) => title.toLowerCase())).size, titles.length);
  const pythagoras = suggestions.find((item) => item.title === 'Pythagoras');
  assert.equal(pythagoras.source, 'material');
  assert.equal(pythagoras.detail, 'Material');
  assert.equal(suggestTrainerTopics(learning, '').length, 0);
});

test('Prüfungstrainer: Quellen werden automatisch nach Thema gewählt und begrenzt', () => {
  const learning = baseLearning();

  const linear = buildTrainerSources(learning, 's-math', 'Lineare Funktionen');
  assert.equal(linear.sources[0].id, 'm2');
  assert.equal(linear.sources[0].kind, 'material');
  assert.equal(linear.noteCount, 1);
  assert.equal(linear.materialCount, 2);
  assert.equal(linear.sources.some((source) => source.id === 'm3'), false, 'Material ohne Text fehlt');
  assert.equal(linear.sources.some((source) => source.id === 'm4'), false, 'anderes Fach fehlt');

  const hohensatz = buildTrainerSources(learning, 's-math', 'Höhensatz');
  assert.equal(hohensatz.sources[0].id, 'n1');
  assert.equal(hohensatz.sources[0].kind, 'note');
  assert.match(hohensatz.sources[0].text, /Höhensatz/);

  const all = buildTrainerSources(learning, 's-math', '');
  assert.equal(all.sources.length, 3);
  assert.equal(all.sources[0].kind, 'note', 'ohne Thema stehen Lernzettel vorn');

  const empty = buildTrainerSources(learning, 's-de', '');
  assert.equal(empty.sources.length, 2);
  assert.equal(empty.sources[0].id, 'n2');
  assert.equal(empty.sources[0].kind, 'note');
  assert.equal(empty.sources[1].id, 'm4');
  assert.deepEqual(buildTrainerSources(learning, 'fehlt', 'x'), {
    sources: [],
    totalChars: 0,
    noteCount: 0,
    materialCount: 0,
  });

  const many = {
    subjects: [{ id: 's1', name: 'Biologie', color: 'teal', icon: 'leaf' }],
    materials: Array.from({ length: 8 }, (_, index) => ({
      id: `mat-${index}`,
      title: `Thema ${index}`,
      subjectId: 's1',
      kind: 'text',
      text: 'x'.repeat(8000),
    })),
  };
  const limited = buildTrainerSources(many, 's1', '');
  assert.ok(limited.sources.length <= 6);
  assert.equal(limited.totalChars, 36000);
  assert.ok(limited.sources.every((source) => source.text.length > 0));
});

test('Prüfungstrainer: Wiederholungen laufen nach 1, 3 und 7 Tagen', () => {
  const topic = { subjectId: 's-math', topic: 'Pythagoras' };
  let reviews = updateTrainerReviews([], [{ ...topic, pct: 50 }], {
    today: TODAY,
    at: '2026-12-22T10:00:00.000Z',
  });
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].step, 1);
  assert.equal(reviews[0].nextDueDate, addDays(TODAY, 1));
  assert.equal(reviews[0].lastPct, 50);
  assert.equal(trainerStepLabel(reviews[0], TODAY), 'Wiederholung 1/3 · Morgen fällig');
  assert.equal(reviewDueLabel(reviews[0].nextDueDate, addDays(TODAY, 1)), 'Heute fällig');

  // Still weak on the review day: back to 1 day.
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 40 }], {
    today: addDays(TODAY, 1),
  });
  assert.equal(reviews[0].step, 1);
  assert.equal(reviews[0].nextDueDate, addDays(TODAY, 2));

  // Strong on the due day: 1 -> 3 days.
  const day2 = addDays(TODAY, 2);
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 80 }], { today: day2 });
  assert.equal(reviews[0].step, 2);
  assert.equal(reviews[0].nextDueDate, addDays(day2, 3));

  // Extra practice before due keeps the schedule.
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 95 }], {
    today: addDays(day2, 1),
  });
  assert.equal(reviews[0].step, 2);
  assert.equal(reviews[0].nextDueDate, addDays(day2, 3));

  // Strong on the due day: 3 -> 7 days.
  const due3 = addDays(day2, 3);
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 75 }], { today: due3 });
  assert.equal(reviews[0].step, 3);
  assert.equal(reviews[0].nextDueDate, addDays(due3, 7));

  // Strong after the last step keeps a 7-day refresh instead of dropping the topic.
  const due7 = addDays(due3, 7);
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 90 }], { today: due7 });
  assert.equal(reviews[0].step, 3);
  assert.equal(reviews[0].nextDueDate, addDays(due7, 7));

  // A weak result resets to day 1, even after step 3.
  reviews = updateTrainerReviews(reviews, [{ ...topic, pct: 30 }], { today: due7 });
  assert.equal(reviews[0].step, 1);
  assert.equal(reviews[0].nextDueDate, addDays(due7, 1));

  // New topics are separate; even a strong first try gets a first review after 1 day.
  reviews = updateTrainerReviews(
    reviews,
    [
      { subjectId: 's-math', topic: 'Ableitung', pct: 85 },
      { subjectId: 's-de', topic: 'Pythagoras', pct: 20 },
    ],
    { today: TODAY },
  );
  assert.equal(reviews.length, 3);
  const ableitung = reviews.find((review) => review.topic === 'Ableitung');
  assert.equal(ableitung.step, 1);
  assert.equal(ableitung.nextDueDate, addDays(TODAY, 1));
  assert.equal(reviews.filter((review) => review.topic === 'Pythagoras').length, 2);
  assert.equal(reviewDueLabel(addDays(TODAY, 1), TODAY), 'Morgen fällig');
  assert.equal(reviewDueLabel(addDays(TODAY, 5), TODAY), 'In 5 Tagen fällig');
});

test('Prüfungstrainer: Fortschritt, Trainingsplan und nächster Schritt sind ehrlich', () => {
  const learning = {
    ...baseLearning(),
    trainerTopics: [
      { id: 't1', subjectId: 's-math', title: 'Wahrscheinlichkeit', source: 'manual' },
      { id: 't2', subjectId: 's-math', title: 'Kettenregel', source: 'manual' },
      { id: 't3', subjectId: 's-math', title: 'Pythagoras', source: 'manual' },
      { id: 't4', subjectId: 's-math', title: 'Ableitung', source: 'manual' },
    ],
    trainerAttempts: [
      attempt('a1', 'Ableitung', 10, 8),
      attempt('a2', 'Pythagoras', 8, 2),
      attempt('a3', 'Kettenregel', 10, 3),
    ],
  };
  const exams = [
    {
      id: 'e1',
      title: 'Abschlussprüfung Mathematik',
      subjectId: 's-math',
      date: addDays(TODAY, 5),
      type: 'abschlusspruefung',
    },
    {
      id: 'e2',
      title: 'Deutschprüfung',
      subjectId: 's-de',
      date: addDays(TODAY, 2),
      type: 'abschlusspruefung',
    },
  ];
  const report = buildTrainerReport({
    learning,
    exams,
    subjectId: 's-math',
    today: TODAY,
  });
  assert.equal(report.exam.id, 'e1');
  assert.equal(report.countdown.days, 5);
  assert.equal(report.completed, 3);
  assert.equal(report.totalPoints, 28);
  assert.equal(report.earnedPoints, 13);
  assert.equal(report.avgPoints, 4.3);
  assert.equal(report.avgPct, 46);
  assert.deepEqual(report.solidTopics.map((topic) => topic.title), ['Ableitung']);
  assert.deepEqual(report.weakTopics.map((topic) => [topic.title, topic.pct]), [
    ['Pythagoras', 25],
    ['Kettenregel', 30],
  ]);
  assert.deepEqual(report.openTopics.map((topic) => topic.title), ['Wahrscheinlichkeit']);
  assert.deepEqual(report.reviewList.map((topic) => topic.title), [
    'Pythagoras',
    'Kettenregel',
    'Ableitung',
  ]);
  assert.equal(report.nextStep.action, 'practice');
  assert.equal(report.nextStep.topic, 'Pythagoras');
  assert.match(report.nextStep.title, /Schwächstes Thema üben/);
  assert.match(report.nextStep.text, /25 %/);
  assert.equal(report.dueCount, 0);

  // No data yet: no fake averages, and the next step is to add topics.
  const empty = buildTrainerReport({
    learning: { subjects: baseLearning().subjects },
    exams,
    subjectId: 's-math',
    today: TODAY,
  });
  assert.equal(empty.completed, 0);
  assert.equal(empty.avgPoints, null);
  assert.equal(empty.avgPct, null);
  assert.equal(empty.topics.length, 0);
  assert.equal(empty.nextStep.action, 'topics');

  const withTopics = buildTrainerReport({
    learning: {
      subjects: baseLearning().subjects,
      trainerTopics: [{ id: 't1', subjectId: 's-math', title: 'Ableitung', source: 'manual' }],
    },
    exams,
    subjectId: 's-math',
    today: TODAY,
  });
  assert.equal(withTopics.nextStep.action, 'practice');
  assert.equal(withTopics.nextStep.topic, 'Ableitung');

  // A due review is more important than a weak topic that is not due.
  const dueLearning = {
    ...learning,
    trainerReviews: [
      {
        id: 'r-due',
        subjectId: 's-math',
        topic: 'Ableitung',
        step: 2,
        nextDueDate: TODAY,
        lastPct: 80,
      },
    ],
  };
  const dueReport = buildTrainerReport({
    learning: dueLearning,
    exams,
    subjectId: 's-math',
    today: TODAY,
  });
  assert.equal(dueReport.dueCount, 1);
  assert.equal(dueReport.nextStep.topic, 'Ableitung');
  assert.match(dueReport.nextStep.title, /Wiederholung fällig/);

  // All topics solid and no due review: full run under time.
  const allStrong = {
    ...learning,
    trainerTopics: [
      { id: 't2', subjectId: 's-math', title: 'Kettenregel', source: 'manual' },
      { id: 't3', subjectId: 's-math', title: 'Pythagoras', source: 'manual' },
      { id: 't4', subjectId: 's-math', title: 'Ableitung', source: 'manual' },
    ],
    trainerAttempts: [
      attempt('a1', 'Ableitung', 10, 9),
      attempt('a2', 'Pythagoras', 8, 7),
      attempt('a3', 'Kettenregel', 10, 8),
    ],
  };
  const strongReport = buildTrainerReport({
    learning: allStrong,
    exams,
    subjectId: 's-math',
    today: TODAY,
  });
  assert.equal(strongReport.openTopics.length, 0);
  assert.equal(strongReport.weakTopics.length, 0);
  assert.equal(strongReport.nextStep.action, 'full');
  assert.match(strongReport.nextStep.text, /Abschlussprüfung Mathematik/);
  assert.equal(trainerTopicSourceLabel('manual'), 'Selbst angelegt');
  assert.equal(trainerTopicSourceLabel('note'), 'Aus Lernzettel');
  assert.equal(trainerTopicSourceLabel('material'), 'Aus Material');
  assert.equal(buildTrainerReport({ learning, exams, subjectId: 'fehlt', today: TODAY }), null);
});
