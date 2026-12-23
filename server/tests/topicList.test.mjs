import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const topics = await import(url('app/src/topicList.js'));
const topicWeek = await import(url('app/src/topicWeek.js'));
const studyPlan = await import(url('app/src/studyPlan.js'));
const readiness = await import(url('app/src/readiness.js'));
const practiceRound = await import(url('app/src/practiceRound.js'));
const learningLib = await import(url('src/lib/learning.js'));

const NOW = '2026-12-23T10:00:00.000Z';
const TODAY = '2026-12-23';

function subject(id, name) {
  return { id, name };
}

function makeLearning(overrides = {}) {
  return {
    subjects: [subject('s-math', 'Mathematik'), subject('s-en', 'Englisch')],
    trainerTopics: [],
    ...overrides,
  };
}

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

test('Stoffliste: Status, Reihenfolge und Anteil sicher sind zentral definiert', () => {
  assert.deepEqual(topics.TOPIC_STATUSES, ['safe', 'unsure', 'cannot']);
  assert.equal(topics.TOPIC_STATUS_LABELS.safe, 'kann ich');
  assert.equal(topics.TOPIC_STATUS_LABELS.unsure, 'unsicher');
  assert.equal(topics.TOPIC_STATUS_LABELS.cannot, 'kann ich nicht');
  assert.equal(topics.normalizeTopicStatus(''), 'unsure');
  assert.equal(topics.normalizeTopicStatus('unknown'), 'unsure');
  assert.equal(topics.normalizeTopicStatus('safe'), 'safe');
  assert.equal(topics.nextTopicStatus('unsure'), 'cannot');
  assert.equal(topics.nextTopicStatus('cannot'), 'safe');
  assert.equal(topics.nextTopicStatus('safe'), 'unsure');

  const learning = makeLearning({
    trainerTopics: [
      topic('t1', 's-math', 'A', 'safe'),
      topic('t2', 's-math', 'B', 'unsure'),
      topic('t3', 's-math', 'C', 'cannot'),
      topic('t4', 's-en', 'D', 'safe'),
    ],
  });
  let progress = topics.topicProgressForSubject(learning, 's-math');
  assert.deepEqual(progress, {
    total: 3,
    safe: 1,
    unsure: 1,
    cannot: 1,
    hasTopics: true,
    percent: 33,
  });
  progress = topics.topicProgressOverall(learning);
  assert.equal(progress.total, 4);
  assert.equal(progress.safe, 2);
  assert.equal(progress.percent, 50);
  assert.equal(topics.topicProgressForSubject(makeLearning(), 's-math').percent, 0);
  assert.equal(topics.topicProgressForSubject(makeLearning(), 's-math').hasTopics, false);

  // Weakest topic: cannot before unsure, original order breaks ties, safe is none.
  assert.equal(topics.weakestTopicForSubject(learning, 's-math').id, 't3');
  assert.equal(topics.weakestTopicForSubject(learning, 's-en'), null);
  const ties = makeLearning({
    trainerTopics: [
      topic('a', 's-math', 'A', 'unsure'),
      topic('b', 's-math', 'B', 'cannot'),
      topic('c', 's-math', 'C', 'cannot'),
    ],
  });
  assert.equal(topics.weakestTopicForSubject(ties, 's-math').id, 'b');
});

test('Stoffliste: einzeln und als Liste hinzufügen, doppelte und ungültige Eingaben', () => {
  let seq = 0;
  const makeId = () => `tt-${++seq}`;
  let learning = makeLearning();
  let result = topics.addTopicsToSubject(learning, 's-math', 'Lineare Funktionen', { now: NOW, makeId });
  assert.equal(result.error, '');
  assert.equal(result.duplicates, 0);
  assert.equal(result.added.length, 1);
  assert.deepEqual(
    {
      id: result.added[0].id,
      subjectId: result.added[0].subjectId,
      title: result.added[0].title,
      source: result.added[0].source,
      status: result.added[0].status,
    },
    {
      id: 'tt-1',
      subjectId: 's-math',
      title: 'Lineare Funktionen',
      source: 'manual',
      status: 'unsure',
    },
  );
  learning = result.learning;

  result = topics.addTopicsToSubject(learning, 's-math', 'lineare funktionen', { now: NOW, makeId });
  assert.match(result.error, /steht schon auf der Liste/);
  assert.deepEqual(result.added, []);

  result = topics.addTopicsToSubject(learning, 's-math', '   ', { now: NOW, makeId });
  assert.equal(result.error, 'Bitte gib ein Thema ein.');
  result = topics.addTopicsToSubject(learning, 's-math', ' \n \n', { now: NOW, makeId });
  assert.equal(result.error, 'Bitte gib mindestens ein Thema ein.');
  result = topics.addTopicsToSubject(learning, 's-math', 'x'.repeat(91), { now: NOW, makeId });
  assert.match(result.error, /höchstens 90 Zeichen/);

  // Whole list: trims lines, ignores empty lines and skips duplicates.
  result = topics.addTopicsToSubject(
    learning,
    's-math',
    '  Quadratische Funktionen  \n\n lineare funktionen \nSatz des Pythagoras\nSatz des Pythagoras \n',
    { now: NOW, makeId },
  );
  assert.equal(result.error, '');
  assert.deepEqual(result.added.map((entry) => entry.title), ['Quadratische Funktionen', 'Satz des Pythagoras']);
  assert.equal(result.duplicates, 2);
  learning = result.learning;
  assert.equal(topics.getSubjectTopics(learning, 's-math').length, 3);

  // A list with only duplicates gives a calm German error.
  result = topics.addTopicsToSubject(learning, 's-math', 'Satz des Pythagoras\nlineare funktionen', { now: NOW, makeId });
  assert.match(result.error, /stehen schon auf der Liste/);
  assert.equal(result.learning, learning);

  // Upper bound of the shared trainerTopics normaliser.
  const full = Array.from({ length: 400 }, (_, index) => topic(`full-${index}`, 's-math', `Thema ${index}`));
  result = topics.addTopicsToSubject(makeLearning({ trainerTopics: full }), 's-math', 'Noch eins', { makeId });
  assert.match(result.error, /höchstens 400 Themen/);
});

test('Stoffliste: umbenennen, Stand tippen, sortieren und löschen', () => {
  let learning = makeLearning({
    trainerTopics: [
      topic('a', 's-math', 'Alpha', 'unsure'),
      topic('b', 's-math', 'Beta', 'cannot'),
      topic('c', 's-math', 'Gamma', 'safe'),
      topic('x', 's-en', 'Englisch eins', 'safe'),
    ],
  });
  let result = topics.renameTopicInLearning(learning, 'a', '  ', { now: NOW });
  assert.equal(result.error, 'Bitte gib einen Namen für das Thema ein.');
  result = topics.renameTopicInLearning(learning, 'a', 'y'.repeat(91), { now: NOW });
  assert.match(result.error, /höchstens 90 Zeichen/);
  result = topics.renameTopicInLearning(learning, 'a', 'beta', { now: NOW });
  assert.match(result.error, /steht schon auf der Liste/);
  result = topics.renameTopicInLearning(learning, 'missing', 'Neu', { now: NOW });
  assert.match(result.error, /nicht gefunden/);
  result = topics.renameTopicInLearning(learning, 'b', 'Beta neu', { now: NOW });
  assert.equal(result.error, '');
  assert.equal(result.topic.title, 'Beta neu');
  assert.equal(result.topic.status, 'cannot');
  learning = result.learning;

  result = topics.cycleTopicStatusInLearning(learning, 'a', { now: NOW });
  assert.equal(result.error, '');
  assert.equal(result.topic.status, 'cannot');
  learning = result.learning;
  result = topics.cycleTopicStatusInLearning(learning, 'a', { now: NOW });
  assert.equal(result.topic.status, 'safe');
  learning = result.learning;
  result = topics.setTopicStatusInLearning(learning, 'c', 'unsure', { now: NOW });
  assert.equal(result.topic.status, 'unsure');
  learning = result.learning;
  result = topics.setTopicStatusInLearning(learning, 'missing', 'safe', { now: NOW });
  assert.match(result.error, /nicht gefunden/);

  // Sort only inside the subject: English keeps its slot at the end.
  result = topics.moveTopicInLearning(learning, 'c', -1);
  assert.equal(result.moved, true);
  learning = result.learning;
  assert.deepEqual(
    topics.getSubjectTopics(learning, 's-math').map((entry) => entry.id),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(
    topics.getSubjectTopics(learning, 's-en').map((entry) => entry.id),
    ['x'],
  );
  assert.equal(learning.trainerTopics[3].id, 'x');
  result = topics.moveTopicInLearning(learning, 'a', -1);
  assert.equal(result.moved, false);
  assert.equal(result.learning, learning);
  result = topics.moveTopicInLearning(learning, 'b', 1);
  assert.equal(result.moved, false);

  result = topics.deleteTopicFromLearning(learning, 'c');
  assert.equal(result.error, '');
  assert.equal(result.removed.title, 'Gamma');
  learning = result.learning;
  assert.deepEqual(
    topics.getSubjectTopics(learning, 's-math').map((entry) => entry.id),
    ['a', 'b'],
  );
  result = topics.deleteTopicFromLearning(learning, 'missing');
  assert.match(result.error, /nicht gefunden/);
});

test('Stoffliste: Normalisieren behält den Stand, alte Themen starten als unsicher', () => {
  const raw = makeLearning({
    trainerTopics: [
      { ...topic('old', 's-math', 'Alt', 'cannot'), status: undefined },
      topic('known', 's-math', 'Bekannt', 'safe'),
      topic('bad', 's-math', 'Kaputt', 'vielleicht'),
    ],
  });
  const normalized = learningLib.normalizeLearning(raw);
  assert.equal('status' in normalized.trainerTopics[0], false);
  const restored = topics.withTopicStatuses(raw, normalized);
  assert.deepEqual(
    restored.trainerTopics.map((entry) => entry.status),
    ['unsure', 'safe', 'unsure'],
  );
  // Unknown status values become the safe default "unsicher" and survive edits.
  const changed = topics.setTopicStatusInLearning(raw, 'bad', 'cannot', { now: NOW });
  assert.equal(changed.topic.status, 'cannot');
  assert.deepEqual(
    topics.withTopicStatuses(raw, normalized).trainerTopics.map((entry) => entry.title),
    ['Alt', 'Bekannt', 'Kaputt'],
  );
});

test('Lernplan: Stofflisten-Status kommt zuerst, nicht gekonnt vor unsicher', () => {
  const learning = makeLearning({
    trainerTopics: [
      topic('a', 's-math', 'A', 'safe'),
      topic('b', 's-math', 'B', 'cannot'),
      topic('c', 's-math', 'C', 'unsure'),
      topic('d', 's-math', 'D', 'safe'),
    ],
  });
  const state = { learning };
  const options = studyPlan.collectTopicOptions(state, 's-math');
  const byName = Object.fromEntries(options.map((option) => [option.name, option]));
  assert.equal(byName.B.status, 'cannot');
  assert.equal(byName.C.status, 'unsure');
  assert.equal(byName.B.weak, true);
  assert.match(byName.B.reason, /Selbsteinschätzung: kann ich nicht/);
  assert.match(byName.C.reason, /Selbsteinschätzung: unsicher/);
  assert.equal(byName.A.weak, false);

  const ranked = studyPlan.rankTopicOptions(options);
  assert.deepEqual(ranked.slice(0, 2).map((option) => option.name), ['B', 'C']);
  const proposal = studyPlan.proposeTopicSelection(options, 2);
  assert.deepEqual(proposal.map((option) => option.name), ['B', 'C']);

  const weak = studyPlan.weakTopicsForPlan(state, {
    subjectId: 's-math',
    topics: ['A', 'B', 'C', 'D'],
  });
  assert.deepEqual(weak.map((item) => item.topic), ['B', 'C']);
  assert.equal(weak[0].status, 'cannot');
  assert.match(weak[0].reason, /20|kann ich nicht/);
  assert.match(weak[1].reason, /unsicher/);

  const rebuilt = studyPlan.rebuildStudyPlanData({
    learning,
    tasks: [],
    plan: {
      id: 'plan-status',
      subjectId: 's-math',
      examDate: '2026-12-29',
      topics: ['A', 'B', 'C'],
    },
    today: TODAY,
    now: NOW,
  });
  assert.equal(rebuilt.changed, true);
  assert.deepEqual(rebuilt.plan.topics, ['B', 'C', 'A']);
  const learnEntries = rebuilt.plan.entries.filter((entry) => entry.kind === 'learn');
  assert.equal(learnEntries[0].topic, 'B');
  const reviewCount = (topicName) =>
    rebuilt.plan.entries.filter((entry) => entry.kind === 'review' && entry.topic === topicName).length;
  assert.ok(reviewCount('B') >= reviewCount('A'));
  const weakDetails = studyPlan.weakTopicsForPlan({ learning: rebuilt.learning }, rebuilt.plan);
  assert.deepEqual(weakDetails.map((item) => item.topic), ['B', 'C']);
});

test('Prüfungsreife: Selbstbewertung wird empfohlen und "Jetzt üben" nimmt das schwächste Thema', () => {
  const learning = makeLearning({
    trainerTopics: [
      topic('a', 's-math', 'A', 'safe'),
      topic('b', 's-math', 'B', 'cannot'),
      topic('c', 's-math', 'C', 'unsure'),
    ],
  });
  let report = readiness.buildReadinessReport({ learning }, TODAY);
  assert.equal(report.recommendations[0].topic, 'B');
  assert.equal(report.recommendations[0].status, 'cannot');
  assert.match(report.recommendations[0].reason, /Selbsteinschätzung: kann ich nicht/);
  assert.equal(report.recommendations[1].topic, 'C');
  assert.equal(report.recommendations[1].status, 'unsure');
  assert.equal(report.recommendations.some((rec) => rec.topic === 'A'), false);

  // With real graded tasks, a "kann ich nicht" topic still comes before measured topics.
  const taskList = Array.from({ length: 5 }, (_, index) => ({
    id: `T${index + 1}`,
    topic: 'Gemessen',
    prompt: 'Aufgabe',
    totalPoints: 10,
    earnedPoints: 8,
    empty: false,
  }));
  const withResults = {
    learning: makeLearning({
      trainerTopics: [
        topic('gemessen', 's-math', 'Gemessen', 'safe'),
        topic('schwach', 's-math', 'Schwach', 'cannot'),
      ],
      gradeHistory: [
        {
          id: 'mock:grade-1',
          attemptId: 'grade-1',
          kind: 'mock',
          subjectId: 's-math',
          title: 'Probeklausur',
          completedAt: '2026-12-21T12:00:00.000Z',
          tasks: taskList,
        },
      ],
    }),
  };
  report = readiness.buildReadinessReport(withResults, TODAY);
  assert.equal(report.recommendations[0].topic, 'Schwach');
  assert.equal(report.recommendations[0].subjectId, 's-math');
  const next = practiceRound.practiceNextStep({
    state: withResults,
    today: TODAY,
    entry: { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Gemessen' },
    outcome: { view: { grade: 5, percent: 40 } },
    cardsAvailable: false,
  });
  assert.equal(next.kind, 'practice');
  assert.equal(next.entry.subjectId, 's-math');
  assert.equal(next.entry.subjectName, 'Mathematik');
  assert.equal(next.entry.topic, 'Schwach');
});

test('Wochenplan: Themen werden nach Stand auf die nächsten sieben Tage verteilt', () => {
  const learning = makeLearning({
    trainerTopics: [
      topic('a', 's-math', 'A', 'safe'),
      topic('b', 's-math', 'B', 'cannot'),
      topic('c', 's-math', 'C', 'unsure'),
      topic('x', 's-en', 'Englisch', 'cannot'),
    ],
  });
  const week = topicWeek.buildTopicWeekPlan(learning, 's-math', TODAY);
  assert.equal(week.hasTopics, true);
  assert.equal(week.totalTopics, 3);
  assert.equal(week.days.length, 7);
  assert.equal(week.days[0].date, '2026-12-23');
  assert.equal(week.days[0].weekday, 'Mi');
  assert.equal(week.days[0].relative, 'Heute');
  assert.equal(week.days[1].date, '2026-12-24');
  assert.equal(week.days[1].relative, 'Morgen');
  assert.equal(week.days[6].date, '2026-12-29');
  assert.deepEqual(
    week.days.slice(0, 3).map((day) => day.topics[0].title),
    ['B', 'C', 'A'],
  );
  assert.deepEqual(
    week.days.slice(0, 3).map((day) => day.topics[0].status),
    ['cannot', 'unsure', 'safe'],
  );
  assert.equal(week.days[0].topics[0].statusLabel, 'kann ich nicht');
  assert.equal(week.days[3].topics.length, 0);
  assert.equal(week.ordered.length, 3);
  assert.equal(week.ordered.some((entry) => entry.subjectId === 's-en'), false);
  assert.equal(week.weakest.id, 'b');

  // Ten topics spread across all days instead of piling up on day one.
  const ten = makeLearning({
    trainerTopics: Array.from({ length: 10 }, (_, index) =>
      topic(`t${index + 1}`, 's-math', `Thema ${index + 1}`, index === 9 ? 'cannot' : 'safe'),
    ),
  });
  const spread = topicWeek.buildTopicWeekPlan(ten, 's-math', TODAY);
  assert.deepEqual(spread.days.map((day) => day.topics.length), [2, 2, 2, 1, 1, 1, 1]);
  assert.equal(spread.days[0].topics[0].title, 'Thema 10');
  assert.equal(spread.scheduledCount, 10);
  assert.equal(spread.backlog.length, 0);

  // More than 21 topics: the rest is named calmly after the week.
  const many = makeLearning({
    trainerTopics: Array.from({ length: 23 }, (_, index) =>
      topic(`m${index + 1}`, 's-math', `Viel ${index + 1}`, 'unsure'),
    ),
  });
  const overflow = topicWeek.buildTopicWeekPlan(many, 's-math', TODAY);
  assert.equal(overflow.days.every((day) => day.topics.length === 3), true);
  assert.equal(overflow.scheduledCount, 21);
  assert.deepEqual(overflow.backlog.map((entry) => entry.title), ['Viel 22', 'Viel 23']);

  const empty = topicWeek.buildTopicWeekPlan(learning, 's-unknown', TODAY);
  assert.equal(empty.hasTopics, false);
  assert.equal(empty.weakest, null);
  assert.equal(empty.days.every((day) => day.topics.length === 0), true);
});

test('Stoffliste: UI und Styles sind öffentlich verdrahtet, Deutsch und 44 px', () => {
  const component = source('app/src/SubjectTopics.jsx');
  for (const label of [
    'Stoffliste',
    'Wochenplan',
    'Ganze Liste einfügen',
    'Liste einfügen – ein Thema pro Zeile',
    'Erstes Thema eintragen',
    'TOPIC_STATUS_LABELS',
  ]) {
    assert.ok(component.includes(label), `Beschriftung fehlt: ${label}`);
  }
  for (const label of ['kann ich', 'unsicher', 'kann ich nicht']) {
    assert.ok(Object.values(topics.TOPIC_STATUS_LABELS).includes(label));
  }
  const logic = source('app/src/topicList.js');
  for (const message of [
    'Bitte gib ein Thema ein.',
    'Bitte gib mindestens ein Thema ein.',
    'Ein Thema darf höchstens',
    'Dieses Thema steht schon auf der Liste.',
    'Bitte gib einen Namen für das Thema ein.',
    'Das Thema wurde nicht gefunden.',
  ]) {
    assert.ok(logic.includes(message), `Fehlermeldung fehlt: ${message}`);
  }
  assert.match(component, /import \{ GradeDelta, GradeRing \}/);
  assert.match(component, /data-topic-week/);
  assert.match(component, /aria-expanded=\{bulkOpen\}/);
  assert.match(component, /role=\{feedback\.kind === 'error' \? 'alert' : 'status'\}/);
  assert.match(component, /className="topic-item__title"/);

  const css = source('app/src/public.css');
  assert.match(css, /\.topic-list \.icon-btn\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.topic-item__status\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.topic-add__row input\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.topic-item__title\s*\{[^}]*overflow-wrap:\s*anywhere/s);

  // The shared files stay untouched; only the public patch adds the UI.
  assert.equal(source('src/lib/learning.js').includes("status: ['safe'"), false);
  const learnSubjects = source('src/components/learn/LearnSubjects.jsx');
  assert.equal(learnSubjects.includes('SubjectTopics'), false);
  assert.equal(learnSubjects.includes('TopicOverview'), false);
  const gradeUi = source('src/components/learn/GradeUi.jsx');
  assert.equal(gradeUi.includes('ariaLabel'), false);
});
