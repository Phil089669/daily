import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  buildExerciseBank,
  exerciseStats,
  nextExerciseReviewDate,
  validateExerciseBank,
} from '../../app/src/uebungen.js';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { loadMistakeBook, recordTrainerInStorage } from '../../app/src/mistakeBook.js';
import {
  EXAM_DURATIONS,
  EXAM_GRADE_RULES,
  EXAM_STORAGE_KEY,
  EXAM_SUBJECTS,
  EXAM_TASK_LIMITS,
  applyExamAnswer,
  buildExamTasks,
  clearExamSession,
  createExamRunId,
  createExamSession,
  examElapsedSeconds,
  examGradeForPercent,
  examGradeKeyText,
  examPool,
  examResultWasSaved,
  examTaskLimit,
  finishExamSession,
  formatExamTimer,
  gradeExamSession,
  loadExamSession,
  normalizeExamSession,
  remainingExamSeconds,
  saveExamSession,
  setExamIndex,
  toggleExamMark,
} from '../../app/src/pruefung.js';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(readSource(file));

const files = ['mathematik.json', 'deutsch.json', 'englisch.json'];
const rawByFile = Object.fromEntries(
  files.map((file) => [file, readJson(`src/data/uebungen/${file}`)]),
);
// R31-Regression: die alten 204 Aufgaben aus Klasse 9/10 bleiben unverändert.
const rawBank = files.flatMap((file) => rawByFile[file]).filter((item) => [9, 10].includes(item.klasse));
const bank = buildExerciseBank(rawBank);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function countBy(list, pick) {
  const out = {};
  for (const item of list) {
    const key = pick(item);
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

// Independently recalculated answers of all 36 new math tasks in R31.
const NEW_MATH_ANSWERS = {
  'ma9-lin-07': '6',
  'ma9-lin-08': '15',
  'ma9-lin-09': '5',
  'ma9-lin-10': '9 cm',
  'ma10-lin-11': '14',
  'ma10-lin-12': '−1',
  'ma9-quad-09': '15',
  'ma9-quad-10': '9',
  'ma9-quad-11': 'x = 1 oder x = −7',
  'ma9-quad-12': '4 cm',
  'ma10-quad-13': 'S(3|−4)',
  'ma10-quad-14': 'x = 2 oder x = −4',
  'ma10-quad-15': '17',
  'ma10-quad-16': '−1',
  'ma9-pyth-07': '15 cm',
  'ma9-pyth-08': '24 cm',
  'ma9-pyth-09': '7,06 cm',
  'ma10-pyth-10': '5,20 cm',
  'ma10-pyth-11': '10',
  'ma10-pyth-12': '5 cm und 12 cm',
  'ma9-proz-07': '66 €',
  'ma9-proz-08': '75 %',
  'ma9-proz-09': '15 %',
  'ma10-proz-10': '15 €',
  'ma10-proz-11': '880 €',
  'ma10-proz-12': '1210 €',
  'ma9-wahr-05': '3/10',
  'ma9-wahr-06': '1/3',
  'ma10-wahr-07': '1/36',
  'ma10-wahr-08': '5/14',
  'ma10-trig-05': '0,5',
  'ma10-trig-06': '6,93 cm',
  'ma10-trig-07': '30°',
  'ma10-trig-08': '53,1°',
  'ma9-funk-03': '10',
  'ma9-funk-04': '−1',
};

test('R31: Aufgabenbestand hat mindestens 200 gültige Aufgaben mit voller Verteilung', () => {
  assert.ok(bank.length >= 200, `Nur ${bank.length} Aufgaben im Bestand.`);
  assert.equal(bank.length, rawBank.length, 'Der Bestand enthält ungültige Aufgaben.');
  assert.equal(rawBank.length, 204);
  const validation = validateExerciseBank(rawBank);
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.ok, true);

  assert.deepEqual(countBy(rawBank, (item) => item.fach), {
    Mathematik: 72,
    Deutsch: 66,
    Englisch: 66,
  });
  assert.deepEqual(countBy(rawBank, (item) => item.klasse), { 9: 96, 10: 108 });
  assert.deepEqual(countBy(rawBank, (item) => item.schwierigkeit), {
    leicht: 58,
    mittel: 97,
    schwer: 49,
  });

  const stats = exerciseStats(bank);
  assert.equal(stats.total, 204);
  assert.deepEqual(
    stats.bySubject.map((entry) => [entry.fach, entry.count]),
    [
      ['Mathematik', 72],
      ['Deutsch', 66],
      ['Englisch', 66],
    ],
  );
  assert.deepEqual(
    stats.bySubject.flatMap((entry) =>
      entry.topics.map((topic) => [entry.fach, topic.thema, topic.count]),
    ),
    [
      ['Mathematik', 'Lineare Gleichungen', 12],
      ['Mathematik', 'Quadratische Funktionen', 16],
      ['Mathematik', 'Satz des Pythagoras', 12],
      ['Mathematik', 'Prozent- und Zinsrechnung', 12],
      ['Mathematik', 'Wahrscheinlichkeit', 8],
      ['Mathematik', 'Trigonometrie', 8],
      ['Mathematik', 'Lineare Funktionen', 4],
      ['Deutsch', 'Rechtschreibung & Zeichensetzung', 18],
      ['Deutsch', 'Grammatik & Satzglieder', 18],
      ['Deutsch', 'Wortschatz & Stil', 15],
      ['Deutsch', 'Leseverstehen & Texte', 15],
      ['Englisch', 'Tenses', 18],
      ['Englisch', 'Questions & Conditionals', 8],
      ['Englisch', 'Passive & Reported Speech', 8],
      ['Englisch', 'Vocabulary', 16],
      ['Englisch', 'Reading & Everyday English', 16],
    ],
  );
  assert.equal(stats.byKlasse.find((entry) => entry.klasse === 9).count, 96);
  assert.equal(stats.byKlasse.find((entry) => entry.klasse === 10).count, 108);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'leicht').count, 58);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'mittel').count, 97);
  assert.equal(stats.byDifficulty.find((entry) => entry.id === 'schwer').count, 49);

  assert.deepEqual(
    countBy(rawBank, (item) => `${item.fach}|${item.klasse}`),
    {
      'Mathematik|9': 36,
      'Mathematik|10': 36,
      'Deutsch|9': 32,
      'Deutsch|10': 34,
      'Englisch|9': 28,
      'Englisch|10': 38,
    },
  );
  assert.deepEqual(
    countBy(rawBank, (item) => `${item.fach}|${item.schwierigkeit}`),
    {
      'Mathematik|leicht': 22,
      'Mathematik|mittel': 34,
      'Mathematik|schwer': 16,
      'Deutsch|leicht': 16,
      'Deutsch|mittel': 33,
      'Deutsch|schwer': 17,
      'Englisch|leicht': 20,
      'Englisch|mittel': 30,
      'Englisch|schwer': 16,
    },
  );
});

test('R31: Keine doppelten Aufgaben, gleiche Struktur und keine Floskeln', () => {
  const ids = rawBank.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  const normalize = (text) =>
    String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const questions = rawBank.map((item) => normalize(item.frage));
  assert.equal(new Set(questions).size, questions.length);
  const answers = rawBank.map((item) => normalize(item.antworten[item.richtig]));
  assert.ok(answers.every((text) => text.length > 0));

  for (const file of files) {
    const subject = file.replace('.json', '');
    const expectedFach = { mathematik: 'Mathematik', deutsch: 'Deutsch', englisch: 'Englisch' }[subject];
    assert.ok(rawByFile[file].every((item) => item.fach === expectedFach));
  }
  for (const item of rawBank) {
    const match = /^(ma|de|en)(9|10)-/.exec(item.id);
    assert.ok(match, `${item.id}: ID passt nicht zum Schema.`);
    assert.equal(Number(match[2]), item.klasse, `${item.id}: ID und Klasse widersprechen sich.`);
    assert.equal(item.antworten.length, 4, `${item.id}: vier Antworten erwartet.`);
    assert.equal(new Set(item.antworten).size, 4, `${item.id}: Antworten sind nicht eindeutig.`);
    assert.ok(['leicht', 'mittel', 'schwer'].includes(item.schwierigkeit));
    assert.ok(item.frage.trim().length >= 8);
    assert.ok(item.erklaerung.trim().length >= 20);
  }

  assert.equal(rawBank.filter((item) => item.id in NEW_MATH_ANSWERS).length, 36);
  assert.equal(rawBank.filter((item) => item.fach === 'Deutsch').length, 66);
  assert.equal(rawBank.filter((item) => item.fach === 'Englisch').length, 66);

  const banned = [/revolutionär/i, /ganz einfach/i, /mühelos/i, /blitzschnell/i, /Traumnote/i, /garantiert/i];
  for (const item of rawBank) {
    for (const pattern of banned) {
      assert.equal(pattern.test(`${item.frage} ${item.erklaerung}`), false, `${item.id}: ${pattern}`);
    }
  }
});

test('R31: Jede neue Mathe-Lösung ist unabhängig nachgerechnet', () => {
  assert.equal(Object.keys(NEW_MATH_ANSWERS).length, 36);
  const rawById = new Map(rawBank.map((item) => [item.id, item]));
  for (const [id, expected] of Object.entries(NEW_MATH_ANSWERS)) {
    const item = rawById.get(id);
    assert.ok(item, `${id} fehlt im Bestand.`);
    assert.equal(item.fach, 'Mathematik');
    assert.equal(item.antworten[item.richtig], expected, `${id}: falsche Lösung markiert.`);
    assert.ok(item.erklaerung.startsWith('Rechenweg:'), `${id}: Rechenweg fehlt.`);
    assert.ok(item.erklaerung.includes('→'), `${id}: Schritte fehlen.`);
  }
  for (const item of rawBank.filter((entry) => entry.fach === 'Mathematik')) {
    assert.ok(item.erklaerung.startsWith('Rechenweg:'), `${item.id}: Rechenweg fehlt.`);
    assert.ok(item.erklaerung.includes('→'), `${item.id}: Rechenweg-Schritte fehlen.`);
  }
});

test('R31: Aufgabenauswahl ist fest, fach- und klassengebunden und ohne Wiederholung', () => {
  assert.deepEqual(EXAM_DURATIONS, [20, 45, 90]);
  assert.deepEqual(EXAM_TASK_LIMITS, { 20: 10, 45: 20, 90: 40 });
  assert.equal(examTaskLimit(20), 10);
  assert.equal(examTaskLimit(45), 20);
  assert.equal(examTaskLimit(90), 40);
  assert.equal(examTaskLimit(30), 0);
  assert.deepEqual(
    EXAM_SUBJECTS.map((entry) => entry.fach),
    ['Mathematik', 'Deutsch', 'Englisch', 'Physik', 'Biologie', 'Geschichte'],
  );

  for (const subject of ['Mathematik', 'Deutsch', 'Englisch']) {
    for (const klasse of [9, 10]) {
      const pool = examPool(bank, { fach: subject, klasse });
      assert.ok(pool.length >= 28, `${subject} ${klasse}: zu kleiner Pool.`);
      assert.ok(pool.every((item) => item.fach === subject && item.klasse === klasse));
      for (const minutes of EXAM_DURATIONS) {
        const items = buildExamTasks(bank, { fach: subject, klasse, minutes });
        const expected = Math.min(EXAM_TASK_LIMITS[minutes], pool.length);
        assert.equal(items.length, expected, `${subject} ${klasse} ${minutes}: Anzahl.`);
        assert.ok(items.length <= 40);
        assert.equal(new Set(items.map((item) => item.id)).size, items.length);
        assert.ok(items.every((item) => item.fach === subject && item.klasse === klasse));
        assert.deepEqual(
          items.map((item) => item.id),
          buildExamTasks(bank, { fach: subject, klasse, minutes }).map((item) => item.id),
          'Die Auswahl ist nicht deterministisch.',
        );
        if (minutes === 90) {
          assert.equal(items.length, pool.length, '90 Minuten nutzen alle verfügbaren Aufgaben.');
        }
        if (minutes === 20) {
          const covered = new Set(items.map((item) => item.thema));
          const availableTopics = new Set(pool.map((item) => item.thema));
          assert.equal(
            covered.size,
            Math.min(10, availableTopics.size),
            `${subject} ${klasse}: Themen sollen zuerst abwechseln.`,
          );
        }
        // Within one topic, easier tasks come before harder ones.
        const rank = { leicht: 0, mittel: 1, schwer: 2 };
        const byTopic = new Map();
        for (const item of items) {
          if (!byTopic.has(item.thema)) byTopic.set(item.thema, []);
          byTopic.get(item.thema).push(rank[item.schwierigkeit]);
        }
        for (const values of byTopic.values()) {
          assert.deepEqual(values, [...values].sort((a, b) => a - b));
        }
      }
    }
  }
  assert.deepEqual(buildExamTasks(bank, { fach: 'Biologie', klasse: 10, minutes: 20 }), []);
  assert.deepEqual(buildExamTasks(bank, { fach: 'Mathematik', klasse: 8, minutes: 20 }), []);
  assert.deepEqual(buildExamTasks(bank, { fach: 'Mathematik', klasse: 10, minutes: 30 }), []);
});

test('R31: Timer läuft rückwärts und endet bei 0:00', () => {
  assert.equal(formatExamTimer(0), '00:00');
  assert.equal(formatExamTimer(-5), '00:00');
  assert.equal(formatExamTimer(9), '00:09');
  assert.equal(formatExamTimer(59), '00:59');
  assert.equal(formatExamTimer(60), '01:00');
  assert.equal(formatExamTimer(1200), '20:00');
  assert.equal(formatExamTimer(1199), '19:59');
  assert.equal(formatExamTimer(2700), '45:00');
  assert.equal(formatExamTimer(5400), '1:30:00');
  assert.equal(formatExamTimer(3599), '59:59');
  assert.equal(formatExamTimer(Number.NaN), '00:00');

  const session = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 9,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-timer',
  });
  assert.ok(session);
  assert.equal(session.startedAt, '2026-12-25T10:00:00.000Z');
  assert.equal(session.deadlineAt, '2026-12-25T10:20:00.000Z');
  assert.equal(remainingExamSeconds(session, '2026-12-25T10:00:00.000Z'), 1200);
  assert.equal(remainingExamSeconds(session, '2026-12-25T10:00:01.000Z'), 1199);
  assert.equal(remainingExamSeconds(session, '2026-12-25T10:05:00.000Z'), 900);
  assert.equal(remainingExamSeconds(session, '2026-12-25T10:20:00.000Z'), 0);
  assert.equal(remainingExamSeconds(session, '2026-12-25T10:25:00.000Z'), 0);
  assert.equal(examElapsedSeconds(session, '2026-12-25T10:00:00.000Z'), 0);
  assert.equal(examElapsedSeconds(session, '2026-12-25T10:01:30.000Z'), 90);
  assert.equal(examElapsedSeconds(session, '2026-12-25T10:25:00.000Z'), 1200);

  const manual = finishExamSession(session, {
    now: '2026-12-25T10:05:00.000Z',
    reason: 'manual',
  });
  assert.equal(manual.finished, true);
  assert.equal(manual.submitReason, 'manual');
  assert.equal(manual.finishedAt, '2026-12-25T10:05:00.000Z');
  assert.equal(examElapsedSeconds(manual, '2026-12-25T10:15:00.000Z'), 300);

  const atZero = finishExamSession(session, {
    now: '2026-12-25T10:20:00.000Z',
    reason: 'manual',
  });
  assert.equal(atZero.submitReason, 'time', 'Bei 0:00 wird automatisch abgegeben.');
  assert.equal(atZero.finishedAt, '2026-12-25T10:20:00.000Z');

  const afterZero = finishExamSession(session, {
    now: '2026-12-25T10:24:00.000Z',
    reason: 'manual',
  });
  assert.equal(afterZero.submitReason, 'time');
  assert.equal(afterZero.finishedAt, '2026-12-25T10:20:00.000Z');
  assert.equal(examElapsedSeconds(afterZero), 1200);
  assert.strictEqual(finishExamSession(afterZero, { now: '2026-12-25T11:00:00.000Z' }), afterZero);
});

test('R31: Antworten, Markierungen und Blättern bleiben rein und begrenzt', () => {
  const session = createExamSession({
    bank,
    fach: 'Deutsch',
    klasse: 10,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-actions',
  });
  const [first, second, third] = session.taskIds;

  const answerZero = applyExamAnswer(session, first, 0);
  assert.equal(answerZero.answers[first], 0, 'Antwortindex 0 muss gespeichert werden.');
  assert.equal(session.answers[first], undefined, 'Die alte Sitzung darf sich nicht ändern.');
  for (const bad of [-1, 4, 'x', null, Number.NaN]) {
    assert.deepEqual(applyExamAnswer(session, first, bad).answers, {});
  }
  assert.deepEqual(applyExamAnswer(session, 'unbekannt', 1).answers, {});
  const answered = applyExamAnswer(applyExamAnswer(session, first, 2), second, 1);
  assert.deepEqual(answered.answers, { [first]: 2, [second]: 1 });

  const marked = toggleExamMark(toggleExamMark(session, second), third);
  assert.deepEqual(marked.marked, [second, third]);
  assert.deepEqual(toggleExamMark(marked, second).marked, [third]);
  assert.deepEqual(toggleExamMark(session, 'unbekannt').marked, []);

  assert.equal(setExamIndex(session, 4).index, 4);
  assert.equal(setExamIndex(session, -3).index, 0);
  assert.equal(setExamIndex(session, 999).index, session.taskIds.length - 1);
  assert.equal(setExamIndex(session, 1.5).index, 0);
  assert.equal(setExamIndex(session, '2').index, 2);

  const finished = finishExamSession(session, { now: '2026-12-25T10:03:00.000Z' });
  assert.strictEqual(applyExamAnswer(finished, first, 2), finished);
  assert.strictEqual(toggleExamMark(finished, first), finished);
});

test('R31: Laufende Simulation übersteht Neuladen mitten in der Aufgabe', () => {
  const storage = memoryStorage();
  const session = createExamSession({
    bank,
    fach: 'Englisch',
    klasse: 10,
    minutes: 45,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-reload',
  });
  const [first, second, third] = session.taskIds;
  let active = applyExamAnswer(session, first, 2);
  active = applyExamAnswer(active, third, 0);
  active = toggleExamMark(active, second);
  active = setExamIndex(active, 5);
  assert.equal(saveExamSession(active, storage), true);
  assert.ok(storage.getItem(EXAM_STORAGE_KEY).includes('exam-reload'));

  // Reload two minutes later: the deadline stays, the timer keeps running.
  const raw = loadExamSession(storage);
  const restored = normalizeExamSession(raw, bank);
  assert.ok(restored);
  assert.equal(restored.id, 'exam-reload');
  assert.equal(restored.deadlineAt, '2026-12-25T10:45:00.000Z');
  assert.deepEqual(restored.answers, { [first]: 2, [third]: 0 });
  assert.deepEqual(restored.marked, [second]);
  assert.equal(restored.index, 5);
  assert.equal(remainingExamSeconds(restored, '2026-12-25T10:02:00.000Z'), 2580);
  assert.equal(formatExamTimer(remainingExamSeconds(restored, '2026-12-25T10:02:00.000Z')), '43:00');
  assert.equal(restored.taskIds.length, 20);

  // Saving again after the reload keeps the same run and answers.
  const more = applyExamAnswer(restored, second, 3);
  assert.equal(saveExamSession(more, storage), true);
  const again = normalizeExamSession(loadExamSession(storage), bank);
  assert.deepEqual(again.answers, { [first]: 2, [third]: 0, [second]: 3 });
  assert.equal(again.index, 5);

  assert.equal(clearExamSession(storage), true);
  assert.equal(loadExamSession(storage), null);
  assert.equal(clearExamSession(null), false);

  // Broken storage data never crashes and never restores a wrong run.
  storage.setItem(EXAM_STORAGE_KEY, '{broken');
  assert.equal(loadExamSession(storage), null);
  const good = normalizeExamSession(session, bank);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, deadlineAt: '2026-12-25T11:00:00.000Z' }));
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, fach: 'Biologie' }));
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, klasse: 8 }));
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  storage.setItem(
    EXAM_STORAGE_KEY,
    JSON.stringify({ ...good, taskIds: [good.taskIds[0], good.taskIds[0]] }),
  );
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, taskIds: ['gibt-es-nicht'] }));
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, taskIds: [bank.find((item) => item.fach === 'Deutsch' && item.klasse === 9).id] }));
  assert.equal(normalizeExamSession(loadExamSession(storage), bank), null);
  assert.equal(normalizeExamSession(null, bank), null);
  assert.equal(normalizeExamSession({ ...good, version: 2 }, bank), null);
  storage.setItem(EXAM_STORAGE_KEY, JSON.stringify({ ...good, index: 999, marked: ['x'], answers: { x: 1 } }));
  const cleaned = normalizeExamSession(loadExamSession(storage), bank);
  assert.equal(cleaned.index, good.taskIds.length - 1);
  assert.deepEqual(cleaned.marked, []);
  assert.deepEqual(cleaned.answers, {});

  const throwing = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(loadExamSession(throwing), null);
  assert.equal(saveExamSession(active, throwing), false);
  assert.equal(clearExamSession(throwing), false);
});

test('R31: Abgelaufene gespeicherte Simulation wird beim Laden automatisch abgegeben', () => {
  const storage = memoryStorage();
  const session = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 10,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-expired',
  });
  const expiredItem = bank.find((item) => item.id === session.taskIds[0]);
  const wrongIndex = (expiredItem.richtig + 1) % 4;
  let active = applyExamAnswer(session, session.taskIds[0], wrongIndex);
  saveExamSession(active, storage);
  const restored = normalizeExamSession(loadExamSession(storage), bank);
  const reloadTime = '2026-12-25T10:20:30.000Z';
  assert.equal(remainingExamSeconds(restored, reloadTime), 0);
  const submitted = finishExamSession(restored, { now: reloadTime, reason: 'manual' });
  assert.equal(submitted.submitReason, 'time');
  assert.equal(submitted.finishedAt, '2026-12-25T10:20:00.000Z');
  assert.equal(submitted.answers[session.taskIds[0]], wrongIndex);
  const outcome = gradeExamSession(submitted, bank, { now: submitted.finishedAt });
  assert.equal(outcome.autoSubmitted, true);
  assert.equal(outcome.timeUsedSeconds, 1200);
  assert.equal(outcome.openCount, 9);
  assert.equal(outcome.wrongAnswered, 1);
  assert.equal(outcome.points, 0);
  assert.equal(outcome.grade, 6);

  saveExamSession(submitted, storage);
  const finishedAgain = normalizeExamSession(loadExamSession(storage), bank);
  assert.equal(finishedAgain.finished, true);
  assert.equal(finishedAgain.submitReason, 'time');
  const regraded = gradeExamSession(finishedAgain, bank, { now: '2026-12-26T09:00:00.000Z' });
  assert.equal(regraded.points, outcome.points);
  assert.equal(regraded.timeUsedSeconds, 1200);
  assert.equal(regraded.autoSubmitted, true);
});

test('R31: Neuladen prüft ehrlich, ob das Ergebnis wirklich gespeichert ist', () => {
  const session = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 9,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-saved-check',
  });
  const active = finishExamSession(
    { ...session, answers: { [session.taskIds[0]]: bank.find((item) => item.id === session.taskIds[0]).richtig } },
    { now: '2026-12-25T10:05:00.000Z' },
  );
  const outcome = gradeExamSession(active, bank, { now: active.finishedAt });
  const storage = memoryStorage();
  assert.equal(outcome.records.length, 10);
  assert.equal(examResultWasSaved(active, storage), false, 'Leerer Speicher ist nicht gespeichert.');
  storage.setItem('dayclear.store.v1', JSON.stringify({ learning: { trainerAttempts: [] } }));
  assert.equal(examResultWasSaved(active, storage), false);
  storage.setItem('dayclear.store.v1', JSON.stringify({ learning: { trainerAttempts: outcome.records.slice(0, 5) } }));
  assert.equal(examResultWasSaved(active, storage), false, 'Unvollständige Versuche zählen nicht als gespeichert.');
  storage.setItem('dayclear.store.v1', JSON.stringify({ learning: { trainerAttempts: outcome.records } }));
  assert.equal(examResultWasSaved(active, storage), true);
  assert.equal(examResultWasSaved(active, memoryStorage()), false);
  assert.equal(examResultWasSaved(active, null), false);
  const otherRun = memoryStorage();
  otherRun.setItem(
    'dayclear.store.v1',
    JSON.stringify({
      learning: {
        trainerAttempts: outcome.records.map((row) => ({ ...row, runId: 'anderer-lauf-mathematik', id: 'x' })),
      },
    }),
  );
  assert.equal(examResultWasSaved(active, otherRun), false);
  storage.setItem('dayclear.store.v1', '{kaputt');
  assert.equal(examResultWasSaved(active, storage), false);
  const throwing = {
    getItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(examResultWasSaved(active, throwing), false);
});

test('R31: Notenschlüssel 1 bis 6 hat genaue Grenzen', () => {
  assert.deepEqual(EXAM_GRADE_RULES.map((entry) => [entry.note, entry.minPercent]), [
    [1, 92],
    [2, 81],
    [3, 67],
    [4, 50],
    [5, 30],
    [6, 0],
  ]);
  assert.equal(examGradeForPercent(100), 1);
  assert.equal(examGradeForPercent(92), 1);
  assert.equal(examGradeForPercent(91.9), 2);
  assert.equal(examGradeForPercent(91), 2);
  assert.equal(examGradeForPercent(81), 2);
  assert.equal(examGradeForPercent(80), 3);
  assert.equal(examGradeForPercent(67), 3);
  assert.equal(examGradeForPercent(66), 4);
  assert.equal(examGradeForPercent(50), 4);
  assert.equal(examGradeForPercent(49), 5);
  assert.equal(examGradeForPercent(30), 5);
  assert.equal(examGradeForPercent(29), 6);
  assert.equal(examGradeForPercent(0), 6);
  assert.equal(examGradeForPercent(-20), 6);
  assert.equal(examGradeForPercent(140), 1);
  assert.equal(examGradeForPercent('80'), 3);
  assert.equal(examGradeKeyText(), '1 ab 92 %, 2 ab 81 %, 3 ab 67 %, 4 ab 50 %, 5 ab 30 %, 6 darunter');
});

test('R31: Auswertung liefert Punkte, Prozent, Note, Zeit und Themen', () => {
  const session = createExamSession({
    bank,
    fach: 'Englisch',
    klasse: 10,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-grade',
  });
  const items = session.taskIds.map((id) => bank.find((entry) => entry.id === id));
  let answerState = { ...session, answers: {} };
  for (const [index, item] of items.entries()) {
    if (index < 6) answerState = applyExamAnswer(answerState, item.id, item.richtig);
    if (index === 6 || index === 7) {
      answerState = applyExamAnswer(answerState, item.id, (item.richtig + 1) % 4);
    }
  }
  let active = { ...session, answers: answerState.answers };
  active = finishExamSession(active, { now: '2026-12-25T10:12:00.000Z', reason: 'manual' });
  const outcome = gradeExamSession(active, bank, { now: active.finishedAt });

  assert.equal(outcome.total, 10);
  assert.equal(outcome.points, 6);
  assert.equal(outcome.maxPoints, 10);
  assert.equal(outcome.percent, 60);
  assert.equal(outcome.grade, 4);
  assert.equal(outcome.gradeLabel, 'Note 4');
  assert.equal(outcome.correct, 6);
  assert.equal(outcome.wrong, 4);
  assert.equal(outcome.wrongAnswered, 2);
  assert.equal(outcome.openCount, 2);
  assert.equal(outcome.timeUsedSeconds, 720);
  assert.equal(outcome.timePerTaskSeconds, 72);
  assert.equal(outcome.autoSubmitted, false);
  assert.equal(outcome.title, 'Prüfungssimulation Englisch · Klasse 10 · 20 Min.');
  assert.equal(outcome.fach, 'Englisch');
  assert.equal(outcome.klasse, 10);
  assert.equal(outcome.durationMinutes, 20);
  assert.equal(outcome.results.length, 10);
  assert.equal(outcome.results.filter((entry) => entry.correct).length, 6);
  assert.equal(outcome.results.filter((entry) => entry.selectedIndex < 0).length, 2);
  assert.ok(outcome.results.every((entry) => entry.correctAnswer === entry.antworten[entry.richtig]));
  assert.ok(outcome.results.every((entry) => entry.selectedIndex < 0 || entry.selectedAnswer === entry.antworten[entry.selectedIndex]));

  const topicExpected = new Map();
  for (const entry of outcome.results) {
    if (!topicExpected.has(entry.thema)) {
      topicExpected.set(entry.thema, { thema: entry.thema, total: 0, correct: 0 });
    }
    const stat = topicExpected.get(entry.thema);
    stat.total += 1;
    if (entry.correct) stat.correct += 1;
  }
  assert.equal(outcome.topicStats.length, topicExpected.size);
  assert.equal(
    outcome.topicStats.reduce((sum, entry) => sum + entry.total, 0),
    10,
  );
  assert.equal(
    outcome.topicStats.reduce((sum, entry) => sum + entry.correct, 0),
    6,
  );
  for (const stat of outcome.topicStats) {
    const expected = topicExpected.get(stat.thema);
    assert.equal(stat.total, expected.total);
    assert.equal(stat.correct, expected.correct);
    assert.equal(stat.pct, Math.round((expected.correct / expected.total) * 100));
    assert.equal(stat.strong, stat.pct >= 67);
    assert.equal(stat.label, stat.pct >= 67 ? 'sitzt' : 'sitzt noch nicht');
  }
  assert.equal(outcome.strongTopics.length + outcome.weakTopics.length, outcome.topicStats.length);
  assert.ok(outcome.strongTopics.every((entry) => entry.pct >= 67));
  assert.ok(outcome.weakTopics.every((entry) => entry.pct < 67));

  assert.equal(outcome.attempts.length, 1);
  const attempt = outcome.attempts[0];
  assert.equal(attempt.subjectId, 'bank-englisch');
  assert.equal(attempt.subjectName, 'Englisch');
  assert.equal(attempt.mode, 'single');
  assert.equal(attempt.durationMinutes, 20);
  assert.equal(attempt.timeUsedSeconds, 720);
  assert.equal(attempt.tasks.length, 10);
  assert.equal(outcome.records.length, 10);
  assert.ok(outcome.records.every((record) => record.subjectId === 'bank-englisch'));
  assert.ok(outcome.records.every((record) => record.mode === 'single'));
  assert.ok(outcome.records.every((record) => record.type === 'mc' && record.options.length === 4));
  for (const [index, record] of outcome.records.entries()) {
    const source = items[index];
    assert.equal(record.prompt, source.frage);
    assert.equal(record.explanation, source.erklaerung);
    assert.equal(record.correctIndex, source.richtig);
    assert.deepEqual(record.options, source.antworten);
  }
  assert.equal(outcome.reviewEntries.length, outcome.topicStats.length);
  assert.ok(outcome.reviewEntries.every((entry) => entry.subjectId === 'bank-englisch' && entry.topic));

  const reviews = updateTrainerReviews([], outcome.reviewEntries, {
    today: '2026-12-25',
    at: outcome.completedAt,
  });
  assert.equal(reviews.length, outcome.topicStats.length);
  assert.ok(reviews.every((review) => review.step === 1 && review.nextDueDate === '2026-12-26'));
  assert.equal(nextExerciseReviewDate(reviews, outcome.reviewEntries), '2026-12-26');
});

test('R31: Falsche Antworten landen mit Erklärung im Fehlerheft, offene nicht', () => {
  const session = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 9,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-mistakes',
  });
  const items = session.taskIds.map((id) => bank.find((entry) => entry.id === id));
  let answers = {};
  for (const [index, item] of items.entries()) {
    if (index < 6) answers[item.id] = item.richtig;
    if (index === 6 || index === 7) answers[item.id] = (item.richtig + 1) % 4;
    // index 8 and 9 stay unanswered.
  }
  let active = { ...session, answers };
  active = finishExamSession(active, { now: '2026-12-25T10:10:00.000Z' });
  const outcome = gradeExamSession(active, bank, { now: active.finishedAt });
  assert.equal(outcome.points, 6);
  assert.equal(outcome.wrong, 4);
  assert.equal(outcome.wrongAnswered, 2);
  assert.equal(outcome.openCount, 2);

  const storage = memoryStorage();
  for (const attempt of outcome.attempts) {
    recordTrainerInStorage(attempt, { subjectName: attempt.subjectName, storage });
  }
  const book = loadMistakeBook(storage);
  assert.equal(book.entries.length, 2, 'Nur falsch beantwortete Aufgaben kommen ins Fehlerheft.');
  const wrongItems = [items[6], items[7]];
  for (const source of wrongItems) {
    const entry = book.entries.find((item) => item.prompt === source.frage);
    assert.ok(entry, `${source.id}: fehlt im Fehlerheft.`);
    assert.equal(entry.subjectId, 'bank-mathematik');
    assert.equal(entry.subjectName, 'Mathematik');
    assert.equal(entry.type, 'mc');
    assert.equal(entry.topic, source.thema);
    assert.deepEqual(entry.options, source.antworten);
    assert.equal(entry.correctIndex, source.richtig);
    assert.equal(entry.answer, `${String.fromCharCode(65 + source.richtig)}) ${source.antworten[source.richtig]}`);
    assert.equal(entry.explanation, source.erklaerung);
    assert.ok(entry.explanation.length > 20);
    assert.equal(entry.source, 'trainer');
  }
  const open = [items[8], items[9]];
  for (const source of open) {
    assert.equal(book.entries.some((item) => item.prompt === source.frage), false);
  }
});

test('R31: Note 1 bis 6 entsteht aus der Punktzahl ganzer Simulationen', () => {
  const session = createExamSession({
    bank,
    fach: 'Deutsch',
    klasse: 9,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-key',
  });
  const items = session.taskIds.map((id) => bank.find((entry) => entry.id === id));
  for (const count of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) {
    const answers = Object.fromEntries(
      items.slice(0, count).map((item) => [item.id, item.richtig]),
    );
    const finished = finishExamSession(
      { ...session, answers },
      { now: '2026-12-25T10:05:00.000Z' },
    );
    const outcome = gradeExamSession(finished, bank, { now: finished.finishedAt });
    assert.equal(outcome.points, count);
    assert.equal(outcome.percent, count * 10);
    assert.equal(outcome.grade, examGradeForPercent(count * 10));
  }

  const allCorrectAnswers = Object.fromEntries(items.map((item) => [item.id, item.richtig]));
  const allFinished = finishExamSession(
    { ...session, answers: allCorrectAnswers },
    { now: '2026-12-25T10:05:00.000Z' },
  );
  const allCorrect = gradeExamSession(allFinished, bank, { now: allFinished.finishedAt });
  assert.equal(allCorrect.points, 10);
  assert.equal(allCorrect.percent, 100);
  assert.equal(allCorrect.grade, 1);
  assert.equal(allCorrect.wrong, 0);
  assert.equal(allCorrect.wrongAnswered, 0);
  assert.equal(allCorrect.openCount, 0);
  assert.ok(allCorrect.topicStats.every((entry) => entry.strong && entry.label === 'sitzt'));

  const emptyFinished = finishExamSession(
    { ...session, answers: {} },
    { now: '2026-12-25T10:05:00.000Z' },
  );
  const empty = gradeExamSession(emptyFinished, bank, { now: emptyFinished.finishedAt });
  assert.equal(empty.points, 0);
  assert.equal(empty.percent, 0);
  assert.equal(empty.grade, 6);
  assert.equal(empty.wrongAnswered, 0);
  assert.equal(empty.openCount, 10);
  assert.ok(empty.topicStats.every((entry) => !entry.strong && entry.label === 'sitzt noch nicht'));
  const storage = memoryStorage();
  for (const attempt of empty.attempts) {
    recordTrainerInStorage(attempt, { subjectName: attempt.subjectName, storage });
  }
  assert.equal(loadMistakeBook(storage).entries.length, 0);
});

test('R31: Lauf-ID, ungültige Starts und Speicherschutz', () => {
  const id = createExamRunId('2026-12-25T10:00:00.000Z');
  assert.match(id, /^exam-[a-z0-9]+-[a-z0-9]+$/);
  for (const bad of [
    { fach: 'Biologie', klasse: 10, minutes: 20 },
    { fach: 'Mathematik', klasse: 8, minutes: 20 },
    { fach: 'Mathematik', klasse: 10, minutes: 30 },
    { fach: 'Mathematik', klasse: 'zehn', minutes: 45 },
  ]) {
    assert.equal(createExamSession({ bank, ...bad }), null, JSON.stringify(bad));
  }
  const session = createExamSession({
    bank,
    fach: 'deutsch',
    klasse: '10',
    minutes: '45',
    now: '2026-12-25T10:00:00.000Z',
  });
  assert.ok(session);
  assert.equal(session.fach, 'Deutsch');
  assert.equal(session.klasse, 10);
  assert.equal(session.minutes, 45);
  assert.equal(session.taskIds.length, 20);
  assert.equal(createExamSession({ bank: [], fach: 'Mathematik', klasse: 10, minutes: 20 }), null);
});

test('R31: Simulation ist im Prüfungstrainer eingebunden, ohne neuen Reiter und ohne KI', () => {
  const patch = readSource('app/publicViewPatch.js');
  assert.ok(patch.includes("import PublicExamSim from '../../../app/src/PublicExamSim.jsx';"));
  assert.ok(patch.includes('<PublicExamSim'));
  assert.equal((patch.match(/<PublicExamSim/g) || []).length, 2, 'Leerzustand und Normalfall einbinden.');
  assert.ok(patch.includes("has('PublicExamSim')(code)"));
  assert.ok(patch.includes("has('PublicExerciseBank')(code)"));

  const component = readSource('app/src/PublicExamSim.jsx');
  for (const marker of [
    'data-exam-sim',
    'data-exam-form',
    'data-exam-fach',
    'data-exam-klasse',
    'data-exam-zeit',
    'data-exam-start',
    'data-exam-run',
    'data-exam-timer',
    'data-exam-prev',
    'data-exam-next',
    'data-exam-mark',
    'data-exam-option',
    'data-exam-submit',
    'data-exam-result',
    'data-exam-grade',
    'data-exam-time-per-task',
    'data-exam-topics',
    'data-exam-wrong',
    'data-exam-to-mistakes',
    'data-exam-finish',
    'data-exam-resume',
    'data-exam-auto-note',
    'data-exam-honesty',
    'data-exam-result-note',
    'ConfirmDialog',
    'examResultWasSaved',
    'recordTrainerInStorage',
    'updateTrainerReviews',
    "onNavigate?.('mistakes')",
  ]) {
    assert.ok(component.includes(marker), `${marker} fehlt in PublicExamSim.jsx.`);
  }
  assert.ok(component.includes('Übungsnote'));
  assert.ok(component.includes('keine Vorhersage'));
  assert.ok(component.includes('stage?.honesty'));
  const stageSource = readSource('app/src/uebungen.js');
  assert.ok(stageSource.includes('deine Abschlussprüfung'));
  assert.ok(stageSource.includes('deine Prüfungen in der Oberstufe'));
  for (const banned of [/garantiert/i, /bestehen/i, /Traumnote/i, /schaffst du/i, /100\s*%/i]) {
    assert.equal(banned.test(component), false, `Werbeversprechen ${banned} in PublicExamSim.jsx.`);
  }
  assert.equal(component.includes('learnApi'), false, 'Die Simulation darf keine KI aufrufen.');
  assert.equal(component.includes('fetch('), false, 'Die Simulation braucht kein Netz.');
  assert.equal(component.includes('style={{'), false, 'Keine Inline-Styles.');
  const logic = readSource('app/src/pruefung.js');
  assert.equal(logic.includes('learnApi'), false);
  assert.equal(logic.includes('fetch('), false);
  assert.equal(/garantiert|bestehen|Traumnote/i.test(logic), false);
  assert.equal(logic.includes('style={{'), false);

  const modules = readSource('app/src/modules.js');
  assert.equal(modules.includes('PublicExamSim'), false);
  assert.equal(modules.includes('examSim'), false);
  assert.equal(modules.includes('exam-sim'), false);
  assert.equal(/id:\s*'exam/i.test(modules), false, 'Kein neuer Reiter für die Simulation.');

  const polish = readSource('app/src/publicPolish.css');
  for (const marker of [
    '.dc-exam',
    '.dc-exam-timer',
    '.dc-exam-option.is-selected',
    '.dc-exam-palette__btn.is-marked',
    '.dc-exam-result__ring',
    '.modal:has(.dc-exam-result)',
    '@media (max-width: 420px)',
    'prefers-reduced-motion',
    "data-dc-motion='reduce'",
  ]) {
    assert.ok(polish.includes(marker), `${marker} fehlt im R31-CSS.`);
  }
  const app = readSource('app/src/App.jsx');
  assert.ok(app.split('\n').length < 1200, 'App.jsx muss unter 1200 Zeilen bleiben.');
});
