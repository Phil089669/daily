import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

import {
  BANK_CLASSES,
  EXERCISE_CLASSES,
  EXERCISE_SUBJECTS,
  buildExerciseBank,
  buildExerciseRound,
  defaultExerciseClass,
  exerciseStats,
  exerciseTopics,
  filterExercises,
  validateExerciseBank,
  validateExerciseItem,
} from '../../app/src/uebungen.js';
import {
  EXAM_SUBJECTS,
  buildExamTasks,
  createExamSession,
  examPool,
  normalizeExamSession,
} from '../../app/src/pruefung.js';
import { buildDailyPlan, normalizeDailyPlanSettings } from '../../app/src/lernplan.js';
const { buildProgressReport } = await import('../../app/src/fortschritt.js');

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(readSource(file));

const files = ['mathematik.json', 'deutsch.json', 'englisch.json', 'physik.json', 'biologie.json', 'geschichte.json'];
const rawByFile = Object.fromEntries(files.map((file) => [file, readJson(`src/data/uebungen/${file}`)]));
const rawBank = files.flatMap((file) => rawByFile[file]);
const bank = buildExerciseBank(rawBank);
const byId = new Map(bank.map((item) => [item.id, item]));

const isNewTask = (item) =>
  ['Physik', 'Biologie', 'Geschichte'].includes(item.fach) || [5, 6, 7, 8].includes(item.klasse);
const newTasks = rawBank.filter(isNewTask);
const lowTasks = rawBank.filter((item) => [5, 6, 7].includes(item.klasse));
const newTopicCount = new Set(newTasks.map((item) => `${item.fach}|${item.klasse}|${item.thema}`));

function countBy(list, pick) {
  const out = {};
  for (const item of list) {
    const key = pick(item);
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

function normalize(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Unabhängig geführte Lösungen: alle 112 neuen Rechenaufgaben (Mathe 5–8, Physik 9–10)
// und die 36 Mathe-Aufgaben aus Runde 30. Die 36 Mathe-Aufgaben aus Runde 31 stehen
// in round31.test.mjs (NEW_MATH_ANSWERS); damit sind alle 152 Mathe- und 32 Physik-Lösungen
// durch unabhängige Wertetabellen abgedeckt.
const NUMERIC_ANSWERS = {
  'ma5-grund-01': '633', 'ma5-grund-02': '336', 'ma5-grund-03': '104', 'ma5-grund-04': '800',
  'ma5-brueche-01': '3/4', 'ma5-brueche-02': '3/4', 'ma5-brueche-03': '12', 'ma5-brueche-04': '3,75',
  'ma5-groessen-01': '2350 m', 'ma5-groessen-02': '3250 g', 'ma5-groessen-03': '105 min', 'ma5-groessen-04': '4,5 m',
  'ma5-flaechen-01': '40 cm²', 'ma5-flaechen-02': '26 cm', 'ma5-flaechen-03': '36 cm²', 'ma5-flaechen-04': '6 m',
  'ma5-text-01': '24 Stifte', 'ma5-text-02': '12 Bonbons', 'ma5-text-03': '96 Seiten', 'ma5-text-04': '10:25 Uhr',
  'ma6-brueche-01': '7/8', 'ma6-brueche-02': '1/2', 'ma6-brueche-03': '1', 'ma6-brueche-04': '2',
  'ma6-prozent-01': '20', 'ma6-prozent-02': '23', 'ma6-prozent-03': '12 Plätzchen', 'ma6-prozent-04': '20 %',
  'ma6-ganze-01': '5', 'ma6-ganze-02': '−4', 'ma6-ganze-03': '12', 'ma6-ganze-04': '(2|−3)',
  'ma6-winkel-01': '115°', 'ma6-winkel-02': '70°', 'ma6-winkel-03': '36 cm²', 'ma6-winkel-04': '30 cm²',
  'ma6-text-01': '9 Liter', 'ma6-text-02': '7,20 €', 'ma6-text-03': '204 €', 'ma6-text-04': '375 km',
  'ma7-rational-01': '−13', 'ma7-rational-02': '28', 'ma7-rational-03': '1', 'ma7-rational-04': '3,8',
  'ma7-terme-01': 'x = 6', 'ma7-terme-02': 'x = 7', 'ma7-terme-03': 'x = 5', 'ma7-terme-04': '6a',
  'ma7-proportional-01': '19,20 €', 'ma7-proportional-02': '75 %', 'ma7-proportional-03': '35 €', 'ma7-proportional-04': '6 €',
  'ma7-dreiecke-01': '40°', 'ma7-dreiecke-02': '3 cm, 4 cm, 5 cm', 'ma7-dreiecke-03': '120°', 'ma7-dreiecke-04': '85°',
  'ma7-text-01': '3 Stunden', 'ma7-text-02': '6 cm', 'ma7-text-03': '36 €', 'ma7-text-04': '30 Flaschen',
  'ma8-terme-01': 'x² + 6x + 9', 'ma8-terme-02': 'x² − 25', 'ma8-terme-03': '4x² + 4x + 1', 'ma8-terme-04': '2x + 6',
  'ma8-funktionen-01': '11', 'ma8-funktionen-02': '2', 'ma8-funktionen-03': 'x = 4', 'ma8-funktionen-04': 'x = 9',
  'ma8-wahr-01': '1/3', 'ma8-wahr-02': '1/3', 'ma8-wahr-03': '2/5', 'ma8-wahr-04': '3/4',
  'ma8-koerper-01': '96 cm²', 'ma8-koerper-02': '64 cm³', 'ma8-koerper-03': '30 cm³', 'ma8-koerper-04': '78,5 cm²',
  'ma8-text-01': '272 €', 'ma8-text-02': '20 €', 'ma8-text-03': '4 m', 'ma8-text-04': '45 km',
  'ph9-geschw-01': '5 m/s', 'ph9-geschw-02': '60 m', 'ph9-geschw-03': '30 s', 'ph9-geschw-04': '12 km/h',
  'ph9-kraft-01': '40 N', 'ph9-kraft-02': '25 N', 'ph9-kraft-03': '35 kg', 'ph9-kraft-04': '12 N',
  'ph9-arbeit-01': '200 J', 'ph9-arbeit-02': '600 J', 'ph9-arbeit-03': '60 J', 'ph9-arbeit-04': '9 J',
  'ph9-strom-01': '60 C', 'ph9-strom-02': '1,5 A', 'ph9-strom-03': '40 s', 'ph9-strom-04': '120 C',
  'ph10-ohm-01': '10 V', 'ph10-ohm-02': '30 Ω', 'ph10-ohm-03': '0,5 A', 'ph10-ohm-04': '0,2 A',
  'ph10-energie-01': '115 W', 'ph10-energie-02': '0,5 kWh', 'ph10-energie-03': '0,60 €', 'ph10-energie-04': '30 W',
  'ph10-druck-01': '200 Pa', 'ph10-druck-02': '2000 Pa', 'ph10-druck-03': '20 000 Pa', 'ph10-druck-04': '20 N',
  'ph10-waerme-01': '84 kJ', 'ph10-waerme-02': '42 kJ', 'ph10-waerme-03': '210 kJ', 'ph10-waerme-04': '280 W',
  // Mathe-Aufgaben aus Runde 30 (alle 36 unabhängig nachgerechnet).
  'ma9-lin-01': '5', 'ma9-lin-02': '8', 'ma9-lin-03': '5', 'ma10-lin-04': '7', 'ma10-lin-05': '5', 'ma9-lin-06': '14',
  'ma9-quad-01': '−1', 'ma9-quad-02': 'x = 3 oder x = −3', 'ma9-quad-03': 'x = 2 oder x = −5',
  'ma10-quad-04': 'S(−2|−4)', 'ma10-quad-05': 'x = 2 oder x = 3', 'ma10-quad-06': 'keine reelle Lösung',
  'ma10-quad-07': 'S(3|2)', 'ma10-quad-08': '3 m und 7 m',
  'ma9-pyth-01': '5 cm', 'ma9-pyth-02': '12 cm', 'ma9-pyth-03': '24 cm²', 'ma9-pyth-04': '4 m',
  'ma10-pyth-05': '7,1 cm', 'ma10-pyth-06': '60 cm²',
  'ma9-proz-01': '50 €', 'ma9-proz-02': '60 €', 'ma9-proz-03': '45', 'ma10-proz-04': '124,80 €',
  'ma10-proz-05': '80 €', 'ma10-proz-06': '12,80 €',
  'ma9-wahr-01': '1/2', 'ma9-wahr-02': '1/4', 'ma10-wahr-03': '2/5', 'ma10-wahr-04': '1/6',
  'ma10-trig-01': '5 cm', 'ma10-trig-02': '0,75', 'ma10-trig-03': '60°', 'ma10-trig-04': '12 m',
  'ma9-funk-01': '7', 'ma9-funk-02': '2',
};

test('Runde 36: Bestand hat 704 gültige Aufgaben in sechs Fächern und allen Stufen 5 bis 13', () => {
  assert.deepEqual(files.map((file) => rawByFile[file].length), [176, 158, 154, 72, 72, 72]);
  assert.equal(rawBank.length, 704);
  assert.equal(bank.length, rawBank.length, 'Der Bestand enthält ungültige Aufgaben.');
  const validation = validateExerciseBank(rawBank);
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.ok, true);
  assert.ok(readdirSync(path.join(root, 'src/data/uebungen')).includes('physik.json'));
  assert.ok(readdirSync(path.join(root, 'src/data/uebungen')).includes('biologie.json'));
  assert.ok(readdirSync(path.join(root, 'src/data/uebungen')).includes('geschichte.json'));

  const stats = exerciseStats(bank);
  assert.equal(stats.total, 704);
  assert.deepEqual(
    stats.bySubject.map((entry) => [entry.fach, entry.count]),
    [
      ['Mathematik', 176],
      ['Deutsch', 158],
      ['Englisch', 154],
      ['Physik', 72],
      ['Biologie', 72],
      ['Geschichte', 72],
    ],
  );
  assert.deepEqual(
    stats.byKlasse.map((entry) => [entry.klasse, entry.count]),
    [
      [5, 64],
      [6, 68],
      [7, 64],
      [8, 64],
      [9, 144],
      [10, 156],
      [11, 48],
      [12, 48],
      [13, 48],
    ],
  );
  assert.deepEqual(countBy(rawBank, (item) => `${item.fach}|${item.klasse}`), {
    'Mathematik|5': 20, 'Mathematik|6': 20, 'Mathematik|7': 20, 'Mathematik|8': 20,
    'Mathematik|9': 36, 'Mathematik|10': 36, 'Mathematik|11': 8, 'Mathematik|12': 8, 'Mathematik|13': 8,
    'Deutsch|5': 16, 'Deutsch|6': 20, 'Deutsch|7': 16, 'Deutsch|8': 16,
    'Deutsch|9': 32, 'Deutsch|10': 34, 'Deutsch|11': 8, 'Deutsch|12': 8, 'Deutsch|13': 8,
    'Englisch|5': 16, 'Englisch|6': 16, 'Englisch|7': 16, 'Englisch|8': 16,
    'Englisch|9': 28, 'Englisch|10': 38, 'Englisch|11': 8, 'Englisch|12': 8, 'Englisch|13': 8,
    'Physik|5': 4, 'Physik|6': 4, 'Physik|7': 4, 'Physik|8': 4,
    'Physik|9': 16, 'Physik|10': 16, 'Physik|11': 8, 'Physik|12': 8, 'Physik|13': 8,
    'Biologie|5': 4, 'Biologie|6': 4, 'Biologie|7': 4, 'Biologie|8': 4,
    'Biologie|9': 16, 'Biologie|10': 16, 'Biologie|11': 8, 'Biologie|12': 8, 'Biologie|13': 8,
    'Geschichte|5': 4, 'Geschichte|6': 4, 'Geschichte|7': 4, 'Geschichte|8': 4,
    'Geschichte|9': 16, 'Geschichte|10': 16, 'Geschichte|11': 8, 'Geschichte|12': 8, 'Geschichte|13': 8,
  });

  for (const [file, fach] of [
    ['mathematik.json', 'Mathematik'],
    ['deutsch.json', 'Deutsch'],
    ['englisch.json', 'Englisch'],
    ['physik.json', 'Physik'],
    ['biologie.json', 'Biologie'],
    ['geschichte.json', 'Geschichte'],
  ]) {
    assert.ok(rawByFile[file].every((item) => item.fach === fach), `${file} gehört zu ${fach}.`);
  }
  for (const item of rawBank) {
    assert.ok(EXERCISE_SUBJECTS.some((subject) => subject.fach === item.fach), `${item.id}: unbekanntes Fach.`);
  }
  for (const klasse of [5, 6, 7, 8, 9, 10, 11, 12, 13]) {
    for (const subject of EXERCISE_SUBJECTS) {
      assert.ok(
        rawBank.some((item) => item.klasse === klasse && item.fach === subject.fach),
        `Klasse ${klasse} braucht Aufgaben in ${subject.fach}.`,
      );
    }
  }
  assert.equal(newTasks.length, 428);
  assert.equal(newTopicCount.size, 107);
  assert.ok(newTasks.every((item) => countBy(newTasks, (entry) => `${entry.fach}|${entry.klasse}|${entry.thema}`)[`${item.fach}|${item.klasse}|${item.thema}`] === 4));
  assert.ok(EXERCISE_SUBJECTS.every((subject) => subject.fach && subject.subjectId && subject.tone));
  assert.deepEqual(BANK_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);
});

test('Runde 36: Jede Aufgabe hat die gleiche Struktur, vier eindeutige Antworten und genau eine richtige Antwort', () => {
  for (const raw of rawBank) {
    const label = raw.id || raw.frage;
    assert.deepEqual(validateExerciseItem(raw), [], `${label} ist ungültig.`);
    assert.ok(Number.isInteger(raw.klasse) && BANK_CLASSES.includes(raw.klasse), `${label}: Klasse.`);
    assert.ok(EXERCISE_SUBJECTS.some((subject) => subject.fach === raw.fach), `${label}: Fach.`);
    assert.ok(['leicht', 'mittel', 'schwer'].includes(raw.schwierigkeit), `${label}: Schwierigkeit.`);
    assert.equal(raw.antworten.length, 4, `${label}: vier Antworten erwartet.`);
    assert.equal(new Set(raw.antworten).size, 4, `${label}: Antworten sind nicht eindeutig.`);
    assert.ok(Number.isInteger(raw.richtig) && raw.richtig >= 0 && raw.richtig <= 3);
    assert.ok(raw.antworten[raw.richtig].trim().length > 0, `${label}: richtige Antwort fehlt.`);
    assert.ok(raw.frage.trim().length >= 8, `${label}: Frage fehlt.`);
    assert.ok(raw.erklaerung.trim().length >= 20, `${label}: Erklärung fehlt.`);
  }
  const withoutClass = validateExerciseItem({ ...bank[0], klasse: 14 });
  assert.ok(withoutClass.some((error) => error.includes('klasse')));
});

test('Runde 36: Keine doppelten IDs und keine doppelten Fragen', () => {
  const ids = rawBank.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  const questions = rawBank.map((item) => normalize(item.frage));
  assert.equal(new Set(questions).size, questions.length);
  for (const item of rawBank) {
    const match = /^(ma|de|en|ph|bi|ge)(1[0-3]|[5-9])-/.exec(item.id);
    assert.ok(match, `${item.id}: ID passt nicht zum Schema.`);
    assert.equal(Number(match[2]), item.klasse, `${item.id}: ID und Klasse widersprechen sich.`);
  }
});

test('Runde 36: Mathe und Physik-Rechenaufgaben haben Rechenweg, Probe, Einheiten und nachgerechnete Lösungen', () => {
  assert.equal(Object.keys(NUMERIC_ANSWERS).length, 148);
  for (const item of rawBank.filter((entry) => entry.fach === 'Mathematik')) {
    assert.ok(item.erklaerung.startsWith('Rechenweg:'), `${item.id}: Rechenweg fehlt.`);
    assert.ok(item.erklaerung.includes('→'), `${item.id}: Schritte fehlen.`);
    assert.ok(item.erklaerung.includes('Probe:'), `${item.id}: Probe fehlt.`);
  }
  let physicsCalculations = 0;
  let physicsConcept = 0;
  for (const item of rawBank.filter((entry) => entry.fach === 'Physik')) {
    if (item.erklaerung.startsWith('Rechenweg:')) {
      physicsCalculations += 1;
      assert.ok(item.erklaerung.includes('→'), `${item.id}: Schritte fehlen.`);
      assert.ok(item.erklaerung.includes('Probe:'), `${item.id}: Probe fehlt.`);
      assert.ok(item.erklaerung.includes('Einheit:'), `${item.id}: Einheitenprüfung fehlt.`);
    } else {
      physicsConcept += 1;
      assert.equal(/(Rechenweg:|Probe:|Einheit:)/.test(item.erklaerung), false, `${item.id}: Konzeptaufgabe braucht keinen Rechenweg-/Einheit-Schritt.`);
      assert.ok(item.erklaerung.length >= 20, `${item.id}: Erklärung zu kurz.`);
    }
  }
  assert.equal(physicsConcept, 8, 'Acht Physik-Konzeptaufgaben in Klasse 5/6 erwartet.');
  assert.equal(physicsCalculations, 64, 'Alle übrigen Physik-Aufgaben rechnen.');
  for (const [id, expected] of Object.entries(NUMERIC_ANSWERS)) {
    const item = byId.get(id);
    assert.ok(item, `${id} fehlt im Bestand.`);
    assert.equal(item.antworten[item.richtig], expected, `${id}: falsche Lösung markiert.`);
  }
  const noProbe = validateExerciseItem({
    ...rawBank.find((item) => item.fach === 'Mathematik'),
    erklaerung: 'Rechenweg: 3 + 4 = 7 → richtig.',
  });
  assert.ok(noProbe.some((error) => error.includes('Probe')));
  const physicsItem = rawBank.find((item) => item.fach === 'Physik');
  const withoutUnit = physicsItem.erklaerung.replace(/Einheit:[^P]*/, '');
  assert.equal(withoutUnit.includes('Einheit:'), false);
  assert.ok(
    validateExerciseItem({ ...physicsItem, erklaerung: withoutUnit }).some((error) => error.includes('Einheit')),
    'Der Validator verlangt bei Physik einen Einheit-Schritt.',
  );
});

test('Runde 36: Standardklasse folgt dem Profil, damit jüngere Stufen nicht in höhere Aufgaben rutschen', () => {
  assert.equal(defaultExerciseClass({ meta: { grade: 5 } }), 5);
  assert.equal(defaultExerciseClass({ meta: { grade: 6 } }), 6);
  assert.equal(defaultExerciseClass({ meta: { grade: '7' } }), 7);
  assert.equal(defaultExerciseClass({ meta: { grade: 13 } }), 13);
  assert.equal(defaultExerciseClass({ meta: { grade: 4 } }), 10);
  assert.equal(defaultExerciseClass({}), 10);
  assert.equal(defaultExerciseClass(null), 10);
});

test('Runde 36: Filter nach Klasse liefert nur passende Aufgaben; alle Klassen 5 bis 13 sind wählbar', () => {
  assert.deepEqual(EXERCISE_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);
  for (const klasse of EXERCISE_CLASSES) {
    const items = filterExercises(bank, { klasse });
    assert.ok(items.every((item) => item.klasse === klasse), `Klasse ${klasse}: fremde Aufgabe im Filter.`);
    assert.ok(items.length > 0, `Klasse ${klasse}: keine Aufgaben.`);
    for (const subject of EXERCISE_SUBJECTS) {
      const pair = filterExercises(bank, { klasse, fach: subject.fach });
      assert.ok(pair.length > 0, `Klasse ${klasse} braucht Aufgaben in ${subject.fach}.`);
      assert.ok(pair.every((item) => item.klasse === klasse && item.fach === subject.fach));
    }
  }
  const math5 = filterExercises(bank, { fach: 'Mathematik', klasse: 5 });
  assert.equal(math5.length, 20);
  assert.ok(math5.every((item) => item.klasse === 5 && item.fach === 'Mathematik'));
  const topics5 = exerciseTopics(bank, 'Mathematik', '5');
  assert.deepEqual(topics5, [
    'Grundrechenarten',
    'Brüche und Dezimalzahlen',
    'Größen und Einheiten',
    'Rechtecke und Flächen',
    'Textaufgaben',
  ]);
  for (const oldTopic of ['Lineare Gleichungen', 'Quadratische Funktionen', 'Satz des Pythagoras', 'Trigonometrie']) {
    assert.equal(topics5.includes(oldTopic), false, `Klasse 5 enthält keine höhere Aufgabe ${oldTopic}.`);
  }
  for (const klasse of [5, 6, 7, 8]) {
    const round = buildExerciseRound(bank, { klasse: String(klasse), limit: 10 });
    assert.equal(round.length, 10);
    assert.ok(round.every((item) => item.klasse === klasse));
    assert.ok(round.every((item) => EXERCISE_SUBJECTS.some((subject) => subject.fach === item.fach)));
  }
  assert.equal(filterExercises(bank, { fach: 'Physik', klasse: 8 }).length, 4);
  assert.equal(filterExercises(bank, { klasse: 11 }).length, 48);
  assert.deepEqual(exerciseTopics(bank, 'Mathematik', '11'), ['Ableitungen', 'Analysis: Kurven und Extremstellen']);
  assert.equal(filterExercises(bank, { fach: 'Deutsch', klasse: 6 }).length, 20);
});

test('Runde 36: Simulation filtert Fach und Klasse passend und kennt alle Fächer und Klassen', () => {
  assert.deepEqual(
    EXAM_SUBJECTS.map((entry) => entry.fach),
    ['Mathematik', 'Deutsch', 'Englisch', 'Physik', 'Biologie', 'Geschichte'],
  );
  for (const subject of EXAM_SUBJECTS) {
    for (const klasse of [5, 6, 7, 8, 9, 10]) {
      const pool = examPool(bank, { fach: subject.fach, klasse });
      assert.ok(pool.every((item) => item.fach === subject.fach && item.klasse === klasse));
      if (!pool.length) continue;
      for (const minutes of [20, 45, 90]) {
        const tasks = buildExamTasks(bank, { fach: subject.fach, klasse, minutes });
        assert.equal(tasks.length, Math.min({ 20: 10, 45: 20, 90: 40 }[minutes], pool.length));
        assert.ok(tasks.every((item) => item.fach === subject.fach && item.klasse === klasse));
        assert.equal(new Set(tasks.map((item) => item.id)).size, tasks.length);
      }
    }
  }
  assert.equal(examPool(bank, { fach: 'Mathematik', klasse: 5 }).length, 20);
  assert.equal(examPool(bank, { fach: 'Physik', klasse: 10 }).length, 16);
  assert.equal(examPool(bank, { fach: 'Biologie', klasse: 9 }).length, 16);
  assert.equal(examPool(bank, { fach: 'Geschichte', klasse: 10 }).length, 16);
  const bio8 = buildExamTasks(bank, { fach: 'Biologie', klasse: 8, minutes: 20 });
  assert.equal(bio8.length, 4);
  assert.ok(bio8.every((item) => item.fach === 'Biologie' && item.klasse === 8));
  const mathOberstufe = buildExamTasks(bank, { fach: 'Mathematik', klasse: 11, minutes: 20 });
  assert.equal(mathOberstufe.length, 10);
  assert.ok(mathOberstufe.every((item) => item.fach === 'Mathematik' && [11, 12, 13].includes(item.klasse)));

  const session = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 5,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-r36-klasse5',
  });
  assert.ok(session);
  assert.equal(session.fach, 'Mathematik');
  assert.equal(session.klasse, 5);
  assert.equal(session.taskIds.length, 10);
  assert.ok(session.taskIds.every((id) => byId.get(id).klasse === 5));
  const restored = normalizeExamSession(JSON.parse(JSON.stringify(session)), bank);
  assert.ok(restored);
  assert.equal(restored.klasse, 5);
  assert.deepEqual(restored.taskIds, session.taskIds);

  const physics = createExamSession({
    bank,
    fach: 'Physik',
    klasse: 10,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'exam-r36-physik10',
  });
  assert.ok(physics);
  assert.equal(physics.taskIds.length, 10);
  assert.ok(physics.taskIds.every((id) => byId.get(id).fach === 'Physik' && byId.get(id).klasse === 10));

  for (const klasse of [11, 12, 13]) {
    const upper = createExamSession({ bank, fach: 'Mathematik', klasse, minutes: 20 });
    assert.ok(upper);
    assert.equal(upper.taskIds.length, 10);
    assert.ok(
      upper.taskIds.every((id) => byId.get(id).fach === 'Mathematik' && [11, 12, 13].includes(byId.get(id).klasse)),
    );
  }
  const bio8Session = createExamSession({ bank, fach: 'Biologie', klasse: 8, minutes: 20 });
  assert.ok(bio8Session);
  assert.equal(bio8Session.taskIds.length, 4);
  assert.equal(createExamSession({ bank, fach: 'Mathematik', klasse: 14, minutes: 20 }), null);
  assert.equal(normalizeExamSession({ ...session, klasse: 8 }, bank), null);
});

test('Runde 36: Neue Fächer und Klassen wirken im Lernplan und im Fortschritt', () => {
  assert.equal(normalizeDailyPlanSettings({ klasse: 5, examDate: '2027-01-04', subjects: ['mathematik'] }).klasse, 5);
  assert.equal(normalizeDailyPlanSettings({ klasse: 13, examDate: '2027-01-04', subjects: ['mathematik'] }).klasse, 13);
  assert.equal(normalizeDailyPlanSettings({ klasse: 14, examDate: '2027-01-04', subjects: ['mathematik'] }).klasse, 10);

  const plan5 = buildDailyPlan({
    bank,
    today: '2026-12-25',
    settings: { examDate: '2027-01-04', examId: '', examLabel: '', subjects: ['mathematik'], klasse: 5, done: {} },
  });
  assert.equal(plan5.status, 'ok');
  const math5Ids = new Set(filterExercises(bank, { fach: 'Mathematik', klasse: 5 }).map((item) => item.id));
  assert.ok(plan5.days.flatMap((day) => day.taskIds).every((id) => math5Ids.has(id)));
  assert.ok(plan5.topics.every((topic) => topic.thema !== 'Lineare Gleichungen'));

  const planPhysics = buildDailyPlan({
    bank,
    today: '2026-12-25',
    settings: { examDate: '2027-01-04', examId: '', examLabel: '', subjects: ['physik'], klasse: 10, done: {} },
  });
  assert.equal(planPhysics.status, 'ok');
  assert.ok(planPhysics.topics.every((topic) => topic.fach === 'Physik' && topic.subjectKey === 'physik'));

  const plan11 = buildDailyPlan({
    bank,
    today: '2026-12-25',
    settings: { examDate: '2027-01-04', examId: '', examLabel: '', subjects: ['mathematik'], klasse: 11, done: {} },
  });
  assert.equal(plan11.status, 'ok');
  assert.equal(plan11.message, '');
  const math11Ids = new Set(filterExercises(bank, { fach: 'Mathematik', klasse: 11 }).map((item) => item.id));
  assert.ok(plan11.days.flatMap((day) => day.taskIds).every((id) => math11Ids.has(id)));

  const record = (subjectId, topic, id) => ({
    id,
    runId: `bank-${id}`,
    subjectId,
    title: 'Übungsbestand',
    topic,
    prompt: `Frage ${id}`,
    points: 1,
    earnedPoints: 1,
    completedAt: '2026-12-21T10:00:00.000Z',
    durationMinutes: 5,
    timeUsedSeconds: 0,
    empty: false,
  });
  const learning = {
    subjects: [
      { id: 'own-physik', name: 'Physik' },
      { id: 'own-biologie', name: 'Biologie' },
      { id: 'own-geschichte', name: 'Geschichte' },
    ],
    trainerAttempts: [
      record('bank-physik', 'Kraft und Masse', 'r36-p1'),
      record('bank-biologie', 'Genetik und DNA', 'r36-b1'),
      record('bank-geschichte', 'Weimarer Republik', 'r36-g1'),
    ],
    trainerReviews: [],
  };
  const report = buildProgressReport({ learning, today: '2026-12-25' });
  assert.equal(report.unmapped.length, 0, 'Neue Bank-Fächer landen im eigenen Fach.');
  assert.deepEqual(
    report.subjects.map((subject) => [subject.id, subject.attempts, subject.topics[0]?.title]),
    [
      ['own-physik', 1, 'Kraft und Masse'],
      ['own-biologie', 1, 'Genetik und DNA'],
      ['own-geschichte', 1, 'Weimarer Republik'],
    ],
  );
});

test('Runde 36: Neue Aufgaben sind einfach geschrieben, ohne Floskeln und ohne KI-Klang', () => {
  const banned = [/revolutionär/i, /ganz einfach/i, /mühelos/i, /blitzschnell/i, /Traumnote/i, /KI-generiert/i, /garantiert/i, /adaptiv/i, /Algorithmus/i, /bahnbrechend/i];
  for (const item of rawBank) {
    for (const pattern of banned) {
      assert.equal(pattern.test(`${item.frage} ${item.erklaerung}`), false, `${item.id}: Floskel ${pattern}.`);
    }
  }
  const sentenceLengths = [];
  for (const item of lowTasks) {
    for (const sentence of item.erklaerung.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean)) {
      sentenceLengths.push(sentence.split(/\s+/).length);
    }
  }
  const average = sentenceLengths.reduce((sum, value) => sum + value, 0) / sentenceLengths.length;
  assert.ok(average <= 14, `Klasse 5–7: Sätze im Schnitt zu lang (${average.toFixed(1)} Wörter).`);
  assert.ok(Math.max(...sentenceLengths) <= 45, 'Klasse 5–7: ein Satz ist zu lang.');
  assert.ok(lowTasks.every((item) => item.erklaerung.length >= 20));
});

test('Runde 36: Oberfläche zeigt Klasse 5 bis 13 und alle sechs Fächer, ohne Netz und ohne KI', () => {
  const bankView = readSource('app/src/PublicExerciseBank.jsx');
  for (const marker of [
    'data-bank-filter="klasse"',
    'EXERCISE_CLASSES.map',
    'Übungsbestand · {EXERCISE_CLASS_RANGE_TEXT}',
    '{BANK_STATS.total} Aufgaben in {EXERCISE_SUBJECTS_TEXT}',
    "uebungen/physik.json",
    "uebungen/biologie.json",
    "uebungen/geschichte.json",
  ]) {
    assert.ok(bankView.includes(marker), `PublicExerciseBank.jsx: ${marker} fehlt.`);
  }
  assert.ok(bankView.includes('tabIndex={0} aria-label="Aufgaben in der Vorschau"'), 'Die scrollbare Vorschau ist per Tastatur erreichbar.');
  assert.equal(bankView.includes('fetch('), false);
  assert.equal(bankView.includes('learnApi'), false);

  const examView = readSource('app/src/PublicExamSim.jsx');
  for (const marker of [
    'EXERCISE_CLASSES.map',
    'Prüfungs-Simulation · {EXERCISE_CLASS_RANGE_TEXT}',
    "uebungen/physik.json",
    "uebungen/biologie.json",
    "uebungen/geschichte.json",
  ]) {
    assert.ok(examView.includes(marker), `PublicExamSim.jsx: ${marker} fehlt.`);
  }
  assert.equal(examView.includes('fetch('), false);

  const planView = readSource('app/src/PublicDailyPlan.jsx');
  assert.ok(planView.includes('EXERCISE_CLASSES.map'));
  assert.ok(planView.includes("uebungen/physik.json"));
  assert.ok(planView.includes('Die App verteilt {EXERCISE_SUBJECTS_TEXT} auf die'));
  assert.ok(bankView.includes('useState(() => String(defaultExerciseClass(state)))'), 'Übungsbestand startet in der Profilklasse.');
  assert.ok(examView.includes('klasse: String(defaultExerciseClass(state))'), 'Simulation startet in der Profilklasse.');

  const patch = readSource('app/publicViewPatch.js');
  const patchLf = patch.replace(/\r\n/g, '\n');
  assert.ok(patch.includes("'bank-physik', 'bank-biologie', 'bank-geschichte'"));
  assert.ok(patch.includes('Mathematik, Deutsch, Englisch, Physik, Biologie und Geschichte'));
  assert.ok(patchLf.includes('<PublicExamSim\n          state={state}'), 'Simulation bekommt den Profilstand.');
  assert.ok(patchLf.includes('<PublicExerciseBank\n          state={state}'), 'Übungsbestand bekommt den Profilstand.');
  assert.ok(patchLf.includes('<PublicExamSim\n        state={state}'));
  assert.ok(patchLf.includes('<PublicExerciseBank\n        state={state}'));
  const polish = readSource('app/src/publicPolish.css');
  assert.ok(polish.includes('grid-template-columns: repeat(4, minmax(0, 1fr))'));
  const polishLf = polish.replace(/\r\n/g, '\n');
  assert.ok(polishLf.includes('max-height: none !important;'), 'Die Aufgabenvorschau wird im Druck vollständig ausgegeben.');
  assert.ok(polishLf.includes('overflow: visible !important;'));
});
