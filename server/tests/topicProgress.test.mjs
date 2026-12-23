import { readAppSource } from './appSource.mjs';
import { readMaterialSource } from './materialSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const topicList = await import(url('app/src/topicList.js'));
const topicImport = await import(url('app/src/topicImport.js'));
const topicHistory = await import(url('app/src/topicHistory.js'));
const materialPractice = await import(url('app/src/materialPractice.js'));
const dates = await import(url('src/lib/dates.js'));

const NOW = '2026-12-23T10:00:00.000Z';
const TODAY = '2026-12-23';

function makeLearning(overrides = {}) {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik' },
      { id: 's-en', name: 'Englisch' },
    ],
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

test('Themen-Import: Aufzählungen entfernen, Doppelungen zusammenlegen, Vorschlag abwählen', () => {
  const raw =
    '1. Satz des Pythagoras\n- satz des pythagoras.\n• Lineare Funktionen\n2) Quadratische Funktionen\n  lineare   funktionen ';
  const cleaned = topicImport.stripListMarkers(raw);
  assert.equal(
    cleaned,
    'Satz des Pythagoras\nsatz des pythagoras.\nLineare Funktionen\nQuadratische Funktionen\nlineare funktionen',
  );

  const existing = makeLearning({
    trainerTopics: [topic('t0', 's-math', 'Lineare Funktionen', 'safe')],
  });
  const existingTitles = topicList.getSubjectTopics(existing, 's-math').map((item) => item.title);
  const lines = topicImport.topicLinesFromText(raw);
  const built = topicImport.buildTopicProposal(existingTitles, lines);
  assert.deepEqual(
    built.items.map((item) => item.title),
    ['Satz des Pythagoras', 'Quadratische Funktionen'],
  );
  assert.equal(built.items.every((item) => item.checked), true);
  assert.equal(built.mergedDuplicates, 1);
  assert.equal(built.existingDuplicates, 2);
  assert.equal(built.duplicates, 3);

  // Unchecking removes an item from the selection without saving anything.
  const toggled = topicImport.toggleProposalItem(built.items, built.items[1].id);
  assert.equal(toggled[1].checked, false);
  assert.equal(topicImport.proposalSelectedCount(toggled), 1);
  assert.deepEqual(topicImport.selectedProposalTitles(toggled), ['Satz des Pythagoras']);
  const renamed = topicImport.updateProposalTitle(toggled, toggled[0].id, '  Satz des Pythagoras (Satz)  ');
  assert.equal(topicImport.selectedProposalTitles(renamed)[0], 'Satz des Pythagoras (Satz)');

  let seq = 0;
  const result = topicImport.applyTopicProposal(existing, 's-math', toggled, {
    now: NOW,
    makeId: () => `tt-${++seq}`,
  });
  assert.equal(result.error, '');
  assert.equal(result.duplicates, 0);
  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].title, 'Satz des Pythagoras');
  assert.equal(result.added[0].source, 'material');
  assert.equal(
    result.learning.trainerTopics.some((item) => /quadratisch/i.test(item.title)),
    false,
  );
  assert.equal(
    result.learning.trainerTopics.filter((item) => /lineare funktionen/i.test(item.title)).length,
    1,
  );

  // A second suggestion merges duplicates against the current list and inside itself.
  const newTitles = topicList
    .getSubjectTopics(result.learning, 's-math')
    .map((item) => item.title);
  const again = topicImport.buildTopicProposal(newTitles, [
    'satz des pythagoras',
    'Quadratische Funktionen',
    'quadratische funktionen',
  ]);
  assert.deepEqual(again.items.map((item) => item.title), ['Quadratische Funktionen']);
  assert.equal(again.existingDuplicates, 1);
  assert.equal(again.mergedDuplicates, 1);

  // Confirming with every item unchecked is refused.
  const none = topicImport.applyTopicProposal(
    result.learning,
    's-math',
    built.items.map((item) => ({ ...item, checked: false })),
  );
  assert.equal(none.error, 'Bitte wähle mindestens ein Thema aus.');
  assert.equal(none.learning, result.learning);

  const normalized = topicImport.normalizeTopicProposal({
    topics: ['A', 'a', ' B ', { title: 'C' }, ''],
  });
  assert.equal(normalized.error, '');
  assert.deepEqual(normalized.value.topics, ['A', 'B', 'C']);
  // List markers from an AI response are removed and count as duplicates.
  const marked = topicImport.normalizeTopicProposal({
    topics: ['- Satz des Pythagoras', '1. Satz des Pythagoras', '2) Bruchgleichungen'],
  });
  assert.equal(marked.error, '');
  assert.deepEqual(marked.value.topics, ['Satz des Pythagoras', 'Bruchgleichungen']);
  const markedExisting = topicImport.buildTopicProposal(
    ['Satz des Pythagoras'],
    ['- satz des pythagoras.', '1. Bruchgleichungen'],
  );
  assert.deepEqual(markedExisting.items.map((item) => item.title), ['Bruchgleichungen']);
  assert.equal(markedExisting.existingDuplicates, 1);
  assert.equal(markedExisting.mergedDuplicates, 0);
  assert.match(topicImport.normalizeTopicProposal({ topics: [] }).error, /keine Themen erkannt/);
  assert.equal(topicImport.normalizeTopicProposal({ something: true }).value, null);
  assert.ok(topicImport.TOPIC_IMPORT_PRIVACY_PHOTO.includes('Das Foto bleibt auf deinem Gerät.'));
  assert.ok(topicImport.TOPIC_IMPORT_PRIVACY_PHOTO.includes('an deinen eingestellten KI-Anbieter'));
});

test('Fortschritt: ein Tageswert je Fach und Gesamt, alte Tage werden zu Wochen zusammengefasst', () => {
  let learning = makeLearning({
    trainerTopics: [
      topic('t1', 's-math', 'A', 'safe'),
      topic('t2', 's-math', 'B', 'cannot'),
      topic('t3', 's-en', 'C', 'safe'),
    ],
  });
  let next = topicHistory.recordTopicHistory(learning, TODAY);
  assert.notEqual(next, learning);
  assert.equal(next.topicHistory.days.length, 1);
  assert.deepEqual(next.topicHistory.days[0], {
    date: TODAY,
    subjects: { 's-math': 50, 's-en': 100 },
    overall: 67,
  });

  // Same day again: the value is updated, never duplicated. One value per day/subject.
  next = topicHistory.recordTopicHistory(
    {
      ...next,
      trainerTopics: next.trainerTopics.map((item) =>
        item.id === 't2' ? { ...item, status: 'safe' } : item,
      ),
    },
    TODAY,
  );
  assert.equal(next.topicHistory.days.length, 1);
  assert.deepEqual(next.topicHistory.days[0].subjects, { 's-math': 100, 's-en': 100 });
  assert.equal(next.topicHistory.days[0].overall, 100);
  assert.equal(topicHistory.recordTopicHistory(next, TODAY), next);

  const oldDays = [
    { date: '2026-11-02', subjects: { 's-math': 20 }, overall: 20 },
    { date: '2026-11-03', subjects: { 's-math': 40 }, overall: 40 },
    { date: '2026-11-04', subjects: { 's-math': 60 }, overall: 60 },
    { date: '2026-11-30', subjects: { 's-math': 50 }, overall: 50 },
    { date: '2026-12-23', subjects: { 's-math': 100 }, overall: 100 },
  ];
  const compacted = topicHistory.compactTopicHistory(
    { days: oldDays, weeks: [] },
    { today: TODAY },
  );
  assert.deepEqual(
    compacted.days.map((day) => day.date),
    ['2026-11-30', '2026-12-23'],
  );
  assert.equal(compacted.weeks.length, 1);
  assert.deepEqual(
    {
      start: compacted.weeks[0].start,
      end: compacted.weeks[0].end,
      math: compacted.weeks[0].subjects['s-math'],
      overall: compacted.weeks[0].overall,
      samples: compacted.weeks[0].subjectSamples['s-math'],
      overallSamples: compacted.weeks[0].overallSamples,
    },
    {
      start: '2026-11-02',
      end: '2026-11-08',
      math: 40,
      overall: 40,
      samples: 3,
      overallSamples: 3,
    },
  );

  // Normalising malformed / duplicate days keeps one entry per date.
  const normalized = topicHistory.normalizeTopicHistory({
    days: [
      oldDays[0],
      { date: oldDays[0].date, subjects: { 's-math': 70 }, overall: 70 },
      { date: 'bad', subjects: { 's-math': 10 } },
      { date: '2026-12-23', subjects: { unknown: 99, 's-math': 150 }, overall: -5 },
    ],
    weeks: [{ start: '2026-11-02', subjects: { 's-math': 30 }, overall: 30 }],
  });
  assert.equal(normalized.days.length, 2);
  assert.equal(normalized.days[0].subjects['s-math'], 70);
  assert.equal(normalized.days[1].subjects['s-math'], 100);
  assert.equal(normalized.days[1].overall, 0);
  assert.equal(normalized.weeks.length, 1);

  // 40 days of history stay small: recent 28 days daily, older days folded into weeks.
  const manyDays = Array.from({ length: 40 }, (_, index) => {
    const date = dates.addDays(TODAY, -39 + index);
    return { date, subjects: { 's-math': index % 101 }, overall: index % 101 };
  });
  let learned = topicHistory.recordTopicHistory(
    { ...learning, topicHistory: { days: manyDays, weeks: [] } },
    TODAY,
  );
  assert.ok(learned.topicHistory.days.length <= 28);
  assert.ok(learned.topicHistory.weeks.length >= 2);
  assert.ok(learned.topicHistory.days.every((day) => day.date >= '2026-11-26'));
  assert.equal(topicHistory.recordTopicHistory(learned, TODAY), learned);
  // JSON round-trip (backup/import) keeps the shape normalisable.
  const roundTrip = topicHistory.normalizeTopicHistory(
    JSON.parse(JSON.stringify(learned.topicHistory)),
  );
  assert.deepEqual(roundTrip, learned.topicHistory);

  // More than 366 days are folded into weeks on import instead of being dropped.
  const manyYears = Array.from({ length: 400 }, (_, index) => {
    const date = dates.addDays(TODAY, -399 + index);
    return { date, subjects: { 's-math': index % 101 }, overall: index % 101 };
  });
  const folded = topicHistory.normalizeTopicHistory({ days: manyYears, weeks: [] });
  assert.equal(folded.days.length, 366);
  assert.ok(folded.weeks.length >= 5);
  assert.equal(
    folded.days.length +
      folded.weeks.reduce((sum, week) => sum + (week.subjectSamples['s-math'] || 0), 0),
    400,
  );
  assert.ok(folded.weeks[0].start <= dates.addDays(TODAY, -399));
});

test('Fortschritt: Kurve, Ringtrend und Wochenabsatz nutzen echte Werte; vor zwei Wochen ehrlich zu wenig Daten', () => {
  const current = makeLearning({
    trainerTopics: [
      topic('m1', 's-math', 'Lineare Funktionen', 'safe'),
      topic('m2', 's-math', 'Quadratische Gleichungen', 'cannot'),
      topic('e1', 's-en', 'Vokabeln', 'safe'),
    ],
  });

  const early = {
    ...current,
    topicHistory: {
      days: [
        { date: '2026-12-17', subjects: { 's-math': 25, 's-en': 100 }, overall: 50 },
        { date: '2026-12-23', subjects: { 's-math': 50, 's-en': 100 }, overall: 67 },
      ],
      weeks: [],
    },
  };
  let trend = topicHistory.buildTopicTrend(early, TODAY);
  assert.equal(trend.ready, false);
  assert.equal(trend.spanDays, 7);
  assert.equal(trend.missingDays, 7);
  assert.equal(trend.overall.ready, false);
  assert.equal(trend.overall.label, 'Noch zu wenig Daten');
  assert.equal(trend.bySubject['s-math'].ready, false);
  assert.equal(trend.bySubject['s-math'].label, 'Noch zu wenig Daten');
  let insight = topicHistory.buildTopicWeeklyInsight(early, TODAY);
  assert.equal(insight.ready, false);
  assert.match(insight.text, /Noch zu wenig Daten/);
  assert.match(insight.text, /fehlen noch 7 Tage/);
  assert.equal(insight.better.length, 0);
  const earlyCurve = topicHistory.buildTopicCurve(early, TODAY);
  assert.equal(earlyCurve.ready, false);
  assert.deepEqual(
    earlyCurve.points.map((point) => [point.date, point.percent]),
    [
      ['2026-12-17', 50],
      ['2026-12-23', 67],
    ],
  );
  assert.equal(earlyCurve.missingDates.length, 12);

  // Two weeks: earliest day 2026-12-10, baseline at/before 2026-12-16.
  const enough = {
    ...current,
    topicHistory: {
      days: [
        { date: '2026-12-10', subjects: { 's-math': 20, 's-en': 100 }, overall: 40 },
        { date: '2026-12-16', subjects: { 's-math': 25, 's-en': 100 }, overall: 50 },
        { date: '2026-12-20', subjects: { 's-math': 40, 's-en': 100 }, overall: 60 },
        { date: '2026-12-21', subjects: { 's-math': 45, 's-en': 100 }, overall: 64 },
        { date: '2026-12-23', subjects: { 's-math': 50, 's-en': 100 }, overall: 67 },
      ],
      weeks: [],
    },
  };
  trend = topicHistory.buildTopicTrend(enough, TODAY);
  assert.equal(trend.ready, true);
  assert.equal(trend.spanDays, 14);
  assert.equal(trend.baselineDate, '2026-12-16');
  assert.deepEqual(
    {
      ready: trend.bySubject['s-math'].ready,
      direction: trend.bySubject['s-math'].direction,
      delta: trend.bySubject['s-math'].delta,
      label: trend.bySubject['s-math'].label,
      current: trend.bySubject['s-math'].currentPercent,
      baseline: trend.bySubject['s-math'].baselinePercent,
    },
    {
      ready: true,
      direction: 'up',
      delta: 25,
      label: '+25 Punkte',
      current: 50,
      baseline: 25,
    },
  );
  assert.equal(trend.bySubject['s-en'].direction, 'same');
  assert.equal(trend.bySubject['s-en'].label, 'Gleich geblieben');
  assert.equal(trend.bySubject['s-en'].delta, 0);
  assert.equal(trend.overall.ready, true);
  assert.equal(trend.overall.direction, 'up');
  assert.equal(trend.overall.delta, 17);
  assert.equal(trend.overall.label, '+17 Punkte');

  insight = topicHistory.buildTopicWeeklyInsight(enough, TODAY);
  assert.equal(insight.ready, true);
  assert.match(insight.text, /Besser: Mathematik \(50 % statt 25 %, \+25 Punkte\)/);
  assert.match(insight.text, /Gleich geblieben: Englisch \(100 %\)/);
  assert.match(
    insight.text,
    /Nächster Schritt: „Quadratische Gleichungen“ in Mathematik \(kann ich nicht\)/,
  );
  assert.equal(insight.nextStep.topic, 'Quadratische Gleichungen');
  assert.equal(insight.better.length, 1);
  assert.equal(insight.same.length, 1);

  const curve = topicHistory.buildTopicCurve(enough, TODAY);
  assert.equal(curve.ready, true);
  assert.equal(curve.days, 14);
  assert.deepEqual(
    curve.points.map((point) => [point.date, point.percent]),
    [
      ['2026-12-10', 40],
      ['2026-12-16', 50],
      ['2026-12-20', 60],
      ['2026-12-21', 64],
      ['2026-12-23', 67],
    ],
  );
  assert.ok(curve.missingDates.includes('2026-12-22'));
  assert.equal(curve.recordedDays, 5);
  assert.equal(curve.missingDates.length, 9);
  assert.equal(curve.points.some((point) => point.percent === 0), false);
  // Missing days break the line instead of inventing values.
  assert.deepEqual(
    curve.segments.map((segment) => segment.map((point) => point.date)),
    [['2026-12-10'], ['2026-12-16'], ['2026-12-20', '2026-12-21'], ['2026-12-23']],
  );

  // Without any topics the app does not invent a trend or numbers.
  const empty = topicHistory.buildTopicWeeklyInsight(makeLearning(), TODAY);
  assert.equal(empty.ready, false);
  assert.match(empty.text, /Noch zu wenig Daten/);
  assert.equal(empty.trend.overall.ready, false);

  // An old value (22 days ago) is not called "zur letzten Woche".
  const stale = {
    ...current,
    topicHistory: {
      days: [
        { date: '2026-12-01', subjects: { 's-math': 20, 's-en': 100 }, overall: 40 },
        { date: '2026-12-23', subjects: { 's-math': 50, 's-en': 100 }, overall: 67 },
      ],
      weeks: [],
    },
  };
  const staleTrend = topicHistory.buildTopicTrend(stale, TODAY);
  assert.equal(staleTrend.spanDays, 23);
  assert.equal(staleTrend.ready, false);
  assert.equal(staleTrend.baselineDate, '');
  assert.equal(staleTrend.overall.label, 'Noch zu wenig Daten');
  assert.equal(staleTrend.overall.detail, 'Kein Wert aus der letzten Woche.');
  assert.equal(staleTrend.bySubject['s-math'].ready, false);
  assert.equal(staleTrend.bySubject['s-math'].detail, 'Kein Wert aus der letzten Woche.');
  const staleInsight = topicHistory.buildTopicWeeklyInsight(stale, TODAY);
  assert.equal(staleInsight.ready, false);
  assert.match(staleInsight.text, /Noch zu wenig Daten/);
  assert.match(staleInsight.text, /letzte Woche fehlt ein Vergleichswert/);
  assert.doesNotMatch(staleInsight.text, /fehlen noch 0/);
  assert.doesNotMatch(staleInsight.text, /zur letzten Woche/);
});

test('Browser-KI: proposeTopics nutzt Text oder Foto über den bestehenden Anbieterweg', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'browserAi.js');
  const patchedCode = entry.patch(source('src/lib/browserAi.js'));
  assert.notEqual(patchedCode, source('src/lib/browserAi.js'));
  assert.equal(entry.patch(patchedCode), patchedCode);
  const runtimeCode = patchedCode
    .replace("from './appVariant.js'", `from '${url('src/lib/appVariant.js')}'`)
    .replace("from '../../app/src/topicImport.js'", `from '${url('app/src/topicImport.js')}'`)
    .replace("from './publicInput.js'", `from '${url('src/lib/publicInput.js')}'`)
    .replace("from './cleanInput.js'", `from '${url('src/lib/cleanInput.js')}'`)
    .replace("from './grades.js'", `from '${url('src/lib/grades.js')}'`)
    .replace("from './photoImport.js'", `from '${url('src/lib/photoImport.js')}'`);
  const browserAiRuntime = await import(
    `data:text/javascript;base64,${Buffer.from(runtimeCode, 'utf8').toString('base64')}`
  );
  const memoryStorage = () => {
    const map = new Map();
    return {
      getItem: (key) => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: (key) => map.delete(key),
    };
  };
  const storage = memoryStorage();
  storage.setItem(
    browserAiRuntime.BROWSER_AI_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      provider: 'gemini',
      models: { gemini: 'gemini-3.8-flash' },
      baseUrls: { openai: '' },
      keys: { gemini: 'gemini-browser-test-key-123' },
      limitUsd: 8,
      usage: {},
    }),
  );
  const calls = [];
  const fetchImpl = async (target, options = {}) => {
    calls.push({ url: String(target), body: JSON.parse(options.body || '{}') });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    topics: ['Satz des Pythagoras', 'satz des pythagoras.', 'Bruchgleichungen'],
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 30, totalTokenCount: 150 },
      }),
    };
  };
  const service = browserAiRuntime.createBrowserAiService({
    storage,
    fetchImpl,
    now: () => new Date('2026-12-23T10:00:00Z'),
  });
  const textRun = await service.proposeTopics({
    subjectName: 'Mathematik',
    text: '1. Satz des Pythagoras\n2. Bruchgleichungen',
  });
  assert.deepEqual(textRun.result.topics, ['Satz des Pythagoras', 'Bruchgleichungen']);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/generativelanguage\.googleapis\.com\//);
  const textBody = JSON.stringify(calls[0].body);
  assert.ok(textBody.includes('<<<NUTZERDATEN>>>'));
  assert.ok(textBody.includes('<<<ENDE NUTZERDATEN>>>'));
  assert.ok(textBody.includes('Bruchgleichungen'));
  assert.equal(textRun.state.usage.last.kind, 'topics');

  const photoRun = await service.proposeTopics({
    subjectName: 'Mathematik',
    mime: 'image/png',
    base64: 'iVBORw0KGgo=',
    fileName: 'arbeitsblatt.png',
  });
  assert.deepEqual(photoRun.result.topics, ['Satz des Pythagoras', 'Bruchgleichungen']);
  assert.equal(calls.length, 2);
  const photoParts = calls[1].body.contents?.[0]?.parts || [];
  assert.ok(photoParts.some((part) => part.inlineData || part.inline_data));
  assert.equal(photoRun.state.usage.last.kind, 'topics');

  const noKeyService = browserAiRuntime.createBrowserAiService({
    storage: memoryStorage(),
    fetchImpl: async () => {
      throw new Error('Ohne Schlüssel darf keine Anfrage rausgehen.');
    },
  });
  await assert.rejects(
    () => noKeyService.proposeTopics({ text: 'Lineare Funktionen' }),
    (error) => error.code === 'missing_key',
  );
  await assert.rejects(
    () => service.proposeTopics({ subjectName: 'Mathematik' }),
    (error) => error.code === 'validation',
  );
});

test('Materialien: Vorschlagsliste wird für Karteikarten und Quiz der gewählten Themen genutzt', async () => {
  const built = topicImport.buildTopicProposal([], [
    '- Lineare Funktionen',
    '1. lineare funktionen',
    'Satz des Pythagoras',
    '2) Bruchgleichungen',
  ]);
  assert.deepEqual(built.items.map((item) => item.title), [
    'Lineare Funktionen',
    'Satz des Pythagoras',
    'Bruchgleichungen',
  ]);
  assert.equal(built.mergedDuplicates, 1);
  const unchecked = topicImport.toggleProposalItem(built.items, built.items[1].id);
  const chosen = topicImport.selectedProposalTitles(unchecked);
  assert.deepEqual(chosen, ['Lineare Funktionen', 'Bruchgleichungen']);
  assert.equal(materialPractice.buildMaterialPracticeTopic(chosen), 'Lineare Funktionen · Bruchgleichungen');
  assert.equal(materialPractice.MATERIAL_PRACTICE_AI_COST, 2);

  const learning = makeLearning({
    materials: [
      {
        id: 'm1',
        title: 'Arbeitsblatt Ableitungen',
        subjectId: 's-math',
        examId: null,
        kind: 'image',
        text: 'Aufgaben zu linearen Funktionen und Bruchgleichungen.',
      },
    ],
    cards: [],
    library: [],
  });
  const next = materialPractice.applyMaterialPractice(learning, {
    material: learning.materials[0],
    subject: learning.subjects[0],
    topics: chosen,
    cards: [
      { front: 'Was ist eine lineare Funktion?', back: 'f(x) = mx + b', sourceIds: ['m1'] },
      { front: '', back: 'ungültig' },
    ],
    quiz: [
      {
        type: 'single',
        topic: 'Lineare Funktionen',
        prompt: 'Wie sieht eine lineare Funktion aus?',
        options: ['f(x) = mx + b', 'x^2'],
        correctIndex: 0,
        answer: 'f(x) = mx + b',
        explanation: 'Steigung plus Achsenabschnitt.',
        points: 1,
      },
    ],
    today: TODAY,
    now: NOW,
  });
  assert.equal(next.cards.length, 1);
  assert.equal(next.cards[0].front, 'Was ist eine lineare Funktion?');
  assert.deepEqual(next.cards[0].materialIds, ['m1']);
  assert.equal(next.cards[0].subjectId, 's-math');
  assert.equal(next.cards[0].dueDate, TODAY);
  const cardsArtifact = next.library.find((item) => item.kind === 'cards');
  const quizArtifact = next.library.find((item) => item.kind === 'quiz');
  assert.ok(cardsArtifact);
  assert.ok(quizArtifact);
  assert.equal(next.cards[0].libraryId, cardsArtifact.id);
  assert.equal(cardsArtifact.cards.length, 1);
  assert.equal(quizArtifact.questions.length, 1);
  assert.equal(quizArtifact.subjectName, 'Mathematik');
  assert.match(cardsArtifact.title, /Lineare Funktionen, Bruchgleichungen/);
  assert.match(quizArtifact.title, /Lineare Funktionen, Bruchgleichungen/);
  assert.equal(cardsArtifact.topic, 'Lineare Funktionen · Bruchgleichungen');
  assert.equal(quizArtifact.topic, 'Lineare Funktionen · Bruchgleichungen');
  assert.equal(cardsArtifact.sources[0].id, 'm1');
  assert.ok(cardsArtifact.sourceHash);

  // Only the quiz may exist if card generation failed; no text means no practice.
  const onlyQuiz = materialPractice.applyMaterialPractice(learning, {
    material: learning.materials[0],
    subject: learning.subjects[0],
    topics: chosen,
    cards: null,
    quiz: [{ prompt: 'Frage', type: 'single', options: ['A', 'B'], correctIndex: 0, points: 1 }],
  });
  assert.equal(onlyQuiz.cards.length, 0);
  assert.equal(onlyQuiz.library.filter((item) => item.kind === 'quiz').length, 1);
  assert.equal(onlyQuiz.library.some((item) => item.kind === 'cards'), false);
  const noText = materialPractice.applyMaterialPractice(learning, {
    material: { ...learning.materials[0], text: '   ' },
    subject: learning.subjects[0],
    topics: chosen,
    cards: [{ front: 'A', back: 'B' }],
    quiz: [{ prompt: 'Frage' }],
  });
  assert.equal(noText, learning);

  const modal = readMaterialSource();
  for (const text of [
    'Themen vorschlagen',
    'Themenvorschlag für dieses Material',
    'Speichern + Karten & Quiz',
    'Karteikarten und Quiz für diese Themen erstellen',
    'aiApi.proposeTopics(',
    'applyMaterialPractice(',
    'Karteikarten und Quiz für die gewählten Themen werden erstellt',
  ]) {
    assert.ok(modal.includes(text), `Material-Modal-Text fehlt: ${text}`);
  }
  assert.ok(modal.includes('<TopicProposalList'));
  const list = source('app/src/TopicProposalList.jsx');
  assert.ok(list.includes('role="checkbox"'));
  assert.ok(list.includes('aria-checked={item.checked}'));
  assert.equal(source('app/src/TopicImportModal.jsx').includes('<TopicProposalList'), true);
  const css = source('app/src/public.css');
  assert.match(css, /\.topic-material-topics\s*\{/);
  assert.match(css, /\.topic-material-topics__auto\s*\{[^}]*min-height:\s*44px/s);

  const { PUBLIC_VIEW_PATCHES } = await import(url('app/publicViewPatch.js'));
  const learnMaterialsPatch = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnMaterials.jsx');
  assert.ok(learnMaterialsPatch);
  const patchedMaterials = learnMaterialsPatch.patch(source('src/components/learn/LearnMaterials.jsx'));
  assert.ok(patchedMaterials.includes('onPracticeStatus: setFeedback'));
  assert.ok(patchedMaterials.includes('return records;'));
  assert.ok(patchedMaterials.includes('mutate,'));
  assert.equal(learnMaterialsPatch.patch(patchedMaterials), patchedMaterials);
  const browserAiPatch = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'browserAi.js');
  const patchedAi = browserAiPatch.patch(source('src/lib/browserAi.js'));
  assert.equal((patchedAi.match(/cleanLine\(input\.topic, 300\)/g) || []).length, 2);
  assert.equal(source('src/components/learn/LearnMaterials.jsx').includes('onPracticeStatus'), false);
});

test('Themen-Import und Fortschritt: Oberfläche, Datenschutz und 44-px-Ziele sind vorhanden', () => {
  const subjects = source('app/src/SubjectTopics.jsx');
  assert.ok(subjects.includes('Themen aus Foto oder Text holen'));
  assert.ok(subjects.includes('data-topic-import-open'));
  assert.ok(subjects.includes('<TopicTrendBadge trend={trend.overall} />'));
  assert.ok(subjects.includes('<TopicTrendBadge trend={subjectTrend} />'));

  const modal = source('app/src/TopicImportModal.jsx');
  for (const text of [
    'Themen aus Foto oder Text holen',
    'Aufzählungszeichen und Nummern entfernen',
    'Liste ohne KI übernehmen',
    'Nichts wird ungefragt gespeichert.',
    'data-topic-import-confirm',
    '<TopicProposalList',
    'TOPIC_IMPORT_PRIVACY_PHOTO',
    'TOPIC_IMPORT_PRIVACY_TEXT',
  ]) {
    assert.ok(modal.includes(text), `Modal-Text fehlt: ${text}`);
  }

  const weekly = source('app/src/TopicWeeklySummary.jsx');
  assert.ok(weekly.includes('data-topic-weekly-summary'));
  assert.ok(weekly.includes('data-topic-curve'));
  assert.ok(weekly.includes('Tage ohne Eintrag bleiben leer'));
  assert.ok(weekly.includes('data-topic-curve-point'));

  const css = source('app/src/public.css');
  assert.ok(css.includes('.topic-proposal__check'));
  assert.match(css, /\.topic-proposal__check\s*\{[^}]*width:\s*44px/s);
  assert.match(css, /\.topic-proposal__check\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.topic-trend\s+\.grade-delta\s*\{/);
  assert.match(css, /\.topic-weekly-progress__chart\s*\{/);

  const app = readAppSource();
  assert.ok(app.includes('recordTopicHistory(result.learning, today)'));
  assert.ok(app.includes("import { recordTopicHistory } from './topicHistory.js';"));

  const picker = source('app/src/PublicFilePicker.jsx');
  assert.ok(picker.includes('photoOnly ? ('));
  assert.ok(picker.includes('accept={PUBLIC_PHOTO_ACCEPT}'));
  assert.ok(picker.includes('accept={PUBLIC_FILE_ACCEPT}\n          multiple'));
  assert.ok(source('app/src/TopicImportModal.jsx').includes('key="proposal-review"'));
  assert.equal(source('app/src/topicImport.js').includes('TOPIC_IMPORT_NO_KEY_MESSAGE'), false);
  assert.equal(source('app/src/topicHistory.js').includes('topicHistoryBaselineDay'), false);
  assert.equal(source('app/src/TopicWeeklySummary.jsx').includes('curvePath'), false);
});
