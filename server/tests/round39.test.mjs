import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

import {
  BANK_CLASSES,
  EXERCISE_CLASSES,
  EXERCISE_STAGES,
  EXERCISE_SUBJECTS,
  buildExerciseBank,
  buildExerciseRound,
  exerciseStageForClass,
  exerciseStats,
  exerciseTopics,
  filterExercises,
  gradeExerciseRound,
  normalizeKey,
  validateExerciseBank,
  validateExerciseItem,
} from '../../app/src/uebungen.js';
import {
  EXAM_SUBJECTS,
  buildExamTasks,
  createExamSession,
  examPool,
  examStageForClass,
  finishExamSession,
  gradeExamSession,
  normalizeExamSession,
} from '../../app/src/pruefung.js';
import { buildDailyPlan } from '../../app/src/lernplan.js';

const { buildProgressReport, PROGRESS_READINESS_LABELS } = await import(
  '../../app/src/fortschritt.js'
);

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const readJson = (relative) => JSON.parse(read(relative));

const files = ['mathematik.json', 'deutsch.json', 'englisch.json', 'physik.json', 'biologie.json', 'geschichte.json'];
const rawByFile = Object.fromEntries(files.map((file) => [file, readJson(`src/data/uebungen/${file}`)]));
const rawBank = files.flatMap((file) => rawByFile[file]);
const bank = buildExerciseBank(rawBank);
const byId = new Map(bank.map((item) => [item.id, item]));

const PREFIX = {
  Mathematik: 'ma',
  Deutsch: 'de',
  Englisch: 'en',
  Physik: 'ph',
  Biologie: 'bi',
  Geschichte: 'ge',
};

const isUpperTask = (item) => Number(item.klasse) >= 11 && Number(item.klasse) <= 13;
const isLowerNewTask = (item) =>
  ['Physik', 'Biologie', 'Geschichte'].includes(item.fach) && [5, 6, 7, 8].includes(item.klasse);
const isNewTask = (item) => isUpperTask(item) || isLowerNewTask(item);
const newTasks = rawBank.filter(isNewTask);

function normalize(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function countBy(list, pick) {
  const out = {};
  for (const item of list) {
    const key = pick(item);
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

test('R39: Bestand hat 704 gültige Aufgaben; jede Klasse 5 bis 13 hat Aufgaben in allen sechs Fächern', () => {
  assert.deepEqual(files.map((file) => rawByFile[file].length), [176, 158, 154, 72, 72, 72]);
  assert.equal(rawBank.length, 704);
  assert.equal(newTasks.length, 192);
  assert.deepEqual(BANK_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.deepEqual(EXERCISE_CLASSES, [5, 6, 7, 8, 9, 10, 11, 12, 13]);

  const validation = validateExerciseBank(rawBank);
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.ok, true);
  assert.deepEqual(
    readdirSync(path.join(root, 'src/data/uebungen')).filter((file) => file.endsWith('.json')).sort(),
    files.slice().sort(),
  );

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
  assert.equal(
    stats.byDifficulty.reduce((sum, entry) => sum + entry.count, 0),
    stats.total,
  );

  const matrix = {};
  for (const subject of EXERCISE_SUBJECTS) {
    matrix[subject.fach] = {};
    for (const klasse of EXERCISE_CLASSES) {
      const items = filterExercises(bank, { fach: subject.fach, klasse });
      matrix[subject.fach][klasse] = items.length;
      assert.ok(items.length > 0, `${subject.fach} in Klasse ${klasse} hat keine Aufgaben.`);
      assert.ok(items.every((item) => item.fach === subject.fach && item.klasse === klasse));
    }
  }
  assert.deepEqual(matrix, {
    Mathematik: { 5: 20, 6: 20, 7: 20, 8: 20, 9: 36, 10: 36, 11: 8, 12: 8, 13: 8 },
    Deutsch: { 5: 16, 6: 20, 7: 16, 8: 16, 9: 32, 10: 34, 11: 8, 12: 8, 13: 8 },
    Englisch: { 5: 16, 6: 16, 7: 16, 8: 16, 9: 28, 10: 38, 11: 8, 12: 8, 13: 8 },
    Physik: { 5: 4, 6: 4, 7: 4, 8: 4, 9: 16, 10: 16, 11: 8, 12: 8, 13: 8 },
    Biologie: { 5: 4, 6: 4, 7: 4, 8: 4, 9: 16, 10: 16, 11: 8, 12: 8, 13: 8 },
    Geschichte: { 5: 4, 6: 4, 7: 4, 8: 4, 9: 16, 10: 16, 11: 8, 12: 8, 13: 8 },
  });

  for (const klasse of [11, 12, 13]) {
    for (const subject of EXERCISE_SUBJECTS) {
      const items = filterExercises(bank, { fach: subject.fach, klasse });
      assert.equal(items.length, 8, `${subject.fach} ${klasse}: acht Aufgaben erwartet.`);
      const byTopic = countBy(items, (item) => item.thema);
      assert.equal(Object.keys(byTopic).length, 2, `${subject.fach} ${klasse}: zwei Themen erwartet.`);
      assert.ok(Object.values(byTopic).every((count) => count === 4));
      assert.equal(new Set(items.map((item) => item.id)).size, 8);
    }
  }
  for (const klasse of [5, 6, 7, 8]) {
    for (const fach of ['Physik', 'Biologie', 'Geschichte']) {
      const items = filterExercises(bank, { fach, klasse });
      assert.equal(items.length, 4, `${fach} ${klasse}: vier Aufgaben erwartet.`);
      assert.equal(new Set(items.map((item) => item.thema)).size, 1);
    }
  }
});

test('R39: Jede neue Aufgabe hat vier eindeutige Antworten, eine richtige Lösung und eine Erklärung', () => {
  const ids = rawBank.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'Doppelte IDs im Bestand.');
  const questions = rawBank.map((item) => normalize(item.frage));
  assert.equal(new Set(questions).size, questions.length, 'Doppelte Fragen im Bestand.');

  const difficulties = new Set();
  for (const item of newTasks) {
    assert.deepEqual(validateExerciseItem(item), [], `${item.id} ist ungültig.`);
    assert.equal(item.antworten.length, 4, `${item.id}: vier Antworten erwartet.`);
    assert.equal(new Set(item.antworten.map((answer) => answer.trim())).size, 4, `${item.id}: Antworten nicht eindeutig.`);
    assert.ok(Number.isInteger(item.richtig) && item.richtig >= 0 && item.richtig <= 3);
    assert.ok(item.antworten[item.richtig].trim().length > 0, `${item.id}: richtige Antwort fehlt.`);
    assert.ok(item.frage.trim().length >= 8, `${item.id}: Aufgabenstellung fehlt.`);
    assert.ok(item.erklaerung.trim().length >= 20, `${item.id}: Erklärung fehlt.`);
    assert.ok(item.thema.trim().length > 0, `${item.id}: Thema fehlt.`);
    assert.ok(['leicht', 'mittel', 'schwer'].includes(item.schwierigkeit), `${item.id}: Schwierigkeit fehlt.`);
    difficulties.add(item.schwierigkeit);
    assert.equal(EXERCISE_SUBJECTS.some((subject) => subject.fach === item.fach), true);
    assert.match(item.id, new RegExp(`^${PREFIX[item.fach]}${item.klasse}-`), `${item.id}: ID passt nicht zu Fach und Klasse.`);
    const isPhysicsCalculation = item.fach === 'Physik' && item.erklaerung.startsWith('Rechenweg:');
    if (item.fach === 'Mathematik' || isPhysicsCalculation) {
      assert.ok(item.erklaerung.startsWith('Rechenweg:'), `${item.id}: Rechenweg fehlt.`);
      assert.ok(item.erklaerung.includes('→'), `${item.id}: Rechenschritte fehlen.`);
      assert.ok(item.erklaerung.includes('Probe:'), `${item.id}: Probe fehlt.`);
      if (item.fach === 'Physik') {
        assert.ok(item.erklaerung.includes('Einheit:'), `${item.id}: Einheit fehlt.`);
      }
    }
    if (item.fach === 'Physik' && !isPhysicsCalculation) {
      assert.equal(/(Rechenweg:|Probe:|Einheit:)/.test(item.erklaerung), false, `${item.id}: Konzeptaufgabe braucht keinen Rechenweg-/Einheit-Schritt.`);
    }
  }
  assert.deepEqual([...difficulties].sort(), ['leicht', 'mittel', 'schwer']);
  assert.equal(newTasks.filter((item) => item.klasse >= 11).length, 144);
  assert.equal(newTasks.filter((item) => item.klasse <= 8).length, 48);
  assert.equal(newTasks.filter((item) => item.fach === 'Physik' && !item.erklaerung.startsWith('Rechenweg:')).length, 8);
  assert.equal(new Set(newTasks.map((item) => item.id)).size, 192);
  assert.equal(new Set(newTasks.map((item) => normalize(item.frage))).size, 192);

  // Die richtige Antwort muss gleichmäßig über A, B, C und D verteilt sein.
  assert.deepEqual(
    [0, 1, 2, 3].map((index) => newTasks.filter((item) => item.richtig === index).length),
    [48, 48, 48, 48],
    'Neue Aufgaben müssen die richtige Antwort gleichmäßig auf A–D verteilen.',
  );
  for (const klasse of [11, 12, 13]) {
    for (const fach of ['Mathematik', 'Deutsch', 'Englisch', 'Physik', 'Biologie', 'Geschichte']) {
      const items = newTasks.filter((item) => item.klasse === klasse && item.fach === fach);
      assert.deepEqual(
        [0, 1, 2, 3].map((index) => items.filter((item) => item.richtig === index).length),
        [2, 2, 2, 2],
        `${fach} Klasse ${klasse}: Antwortpositionen unausgewogen.`,
      );
    }
  }
  for (const klasse of [5, 6, 7, 8]) {
    for (const fach of ['Physik', 'Biologie', 'Geschichte']) {
      const items = newTasks.filter((item) => item.klasse === klasse && item.fach === fach);
      assert.deepEqual(
        [0, 1, 2, 3].map((index) => items.filter((item) => item.richtig === index).length),
        [1, 1, 1, 1],
        `${fach} Klasse ${klasse}: Antwortpositionen unausgewogen.`,
      );
    }
  }
});

test('R39: Oberstufen-Themen sind in Klasse 11 bis 13 vollständig abgedeckt', () => {
  const expected = {
    Mathematik: ['Ableitungen', 'Integralrechnung', 'Vektoren', 'Stochastik', 'Analysis'],
    Deutsch: ['Erörterung', 'Analyse von Sachtexten', 'Analyse von Literatur', 'Sprachwandel'],
    Englisch: ['Reading (B2)', 'Mediation (B2)', 'Textproduktion (B2)'],
    Physik: ['Mechanik', 'Elektrizität', 'Felder'],
    Biologie: ['Genetik', 'Evolution', 'Zellbiologie', 'Neurobiologie'],
    Geschichte: ['Weimarer Republik', 'Nationalsozialismus', 'Kalter Krieg', 'Deutsche Teilung'],
  };
  for (const [fach, topics] of Object.entries(expected)) {
    const upperTopics = new Set(
      filterExercises(bank, { fach })
        .filter((item) => item.klasse >= 11)
        .map((item) => item.thema),
    );
    for (const topic of topics) {
      const found = [...upperTopics].some(
        (entry) => entry === topic || entry.startsWith(`${topic}:`) || entry.startsWith(`${topic} (`),
      );
      assert.ok(found, `${fach}: Oberstufen-Thema ${topic} fehlt.`);
    }
    for (const klasse of [11, 12, 13]) {
      const topicsForClass = exerciseTopics(bank, fach, String(klasse));
      assert.equal(topicsForClass.length, 2, `${fach} ${klasse}: zwei Themen erwartet.`);
      assert.ok(
        filterExercises(bank, { fach, klasse }).every((item) => item.klasse === klasse && item.fach === fach),
      );
    }
  }
});

test('R39: Stufen helfen bei der Unterscheidung von Abschlussprüfung und Oberstufe', () => {
  assert.equal(EXERCISE_STAGES.abschluss.label, 'Abschlussprüfung (Klasse 10)');
  assert.equal(EXERCISE_STAGES.abschluss.honesty, 'deine Abschlussprüfung');
  assert.equal(EXERCISE_STAGES.abschluss.result, 'Abschlussprüfung.');
  assert.equal(EXERCISE_STAGES.oberstufe.label, 'Oberstufe (Klassen 11–13)');
  assert.equal(EXERCISE_STAGES.oberstufe.honesty, 'deine Prüfungen in der Oberstufe');
  assert.equal(EXERCISE_STAGES.oberstufe.result, 'Prüfungen in der Oberstufe.');
  for (const klasse of [11, 12, 13]) {
    const stage = exerciseStageForClass(klasse);
    assert.equal(stage.key, 'oberstufe');
    assert.equal(stage.label, 'Oberstufe (Klassen 11–13)');
    assert.deepEqual(stage.classes, [11, 12, 13]);
    assert.equal(stage.honesty, 'deine Prüfungen in der Oberstufe');
    assert.equal(stage.result, 'Prüfungen in der Oberstufe.');
    assert.deepEqual(examStageForClass(klasse), stage);
    assert.equal(examStageForClass(klasse).key, 'oberstufe');
  }
  const abschluss = exerciseStageForClass(10);
  assert.equal(abschluss.key, 'abschluss');
  assert.equal(abschluss.label, 'Abschlussprüfung (Klasse 10)');
  assert.deepEqual(abschluss.classes, [10]);
  assert.deepEqual(examStageForClass(10), abschluss);
  for (const klasse of [5, 6, 7, 8, 9]) {
    assert.equal(exerciseStageForClass(klasse).key, `klasse-${klasse}`);
    assert.equal(exerciseStageForClass(klasse).label, `Klasse ${klasse}`);
    assert.equal(exerciseStageForClass(klasse).honesty, 'deine nächste Prüfung');
    assert.equal(exerciseStageForClass(klasse).result, 'nächste Prüfung.');
    assert.deepEqual(exerciseStageForClass(klasse).classes, [klasse]);
    assert.deepEqual(examStageForClass(klasse).classes, [klasse]);
    assert.equal(examStageForClass(klasse).key, `klasse-${klasse}`);
  }
  assert.deepEqual(exerciseStageForClass(14).classes, []);
  assert.equal(exerciseStageForClass(14).label, '');
  assert.equal(examStageForClass(14), null);
  assert.equal(examStageForClass('zehn'), null);
});

test('R39: Prüfungstrainer zieht für Klasse 10 nur Klasse-10-Aufgaben und für die Oberstufe nur Oberstufen-Aufgaben', () => {
  assert.deepEqual(
    EXAM_SUBJECTS.map((entry) => entry.fach),
    EXERCISE_SUBJECTS.map((entry) => entry.fach),
  );
  const expectedClass10 = {
    Mathematik: 36,
    Deutsch: 34,
    Englisch: 38,
    Physik: 16,
    Biologie: 16,
    Geschichte: 16,
  };
  const limits = { 20: 10, 45: 20, 90: 40 };

  for (const subject of EXERCISE_SUBJECTS) {
    const fach = subject.fach;
    for (const klasse of [5, 6, 7, 8, 9, 10]) {
      const pool = examPool(bank, { fach, klasse });
      assert.ok(pool.length > 0, `${fach} ${klasse}: leerer Pool.`);
      assert.ok(pool.every((item) => item.fach === fach && item.klasse === klasse), `${fach} ${klasse}: fremde Aufgabe.`);
      const availableIds = new Set(pool.map((item) => item.id));
      for (const minutes of [20, 45, 90]) {
        const tasks = buildExamTasks(bank, { fach, klasse, minutes });
        assert.equal(tasks.length, Math.min(limits[minutes], pool.length));
        assert.ok(tasks.every((item) => item.fach === fach && item.klasse === klasse));
        assert.ok(tasks.every((item) => availableIds.has(item.id)));
        assert.equal(new Set(tasks.map((item) => item.id)).size, tasks.length);
      }
    }
    const class10Pool = examPool(bank, { fach, klasse: 10 });
    assert.equal(class10Pool.length, expectedClass10[fach], `${fach}: Klasse-10-Pool verändert.`);
    assert.equal(class10Pool.length, filterExercises(bank, { fach, klasse: 10 }).length);

    const upperPools = [11, 12, 13].map((klasse) => examPool(bank, { fach, klasse }));
    for (const pool of upperPools) {
      assert.equal(pool.length, 24, `${fach}: Oberstufen-Pool braucht 24 Aufgaben.`);
      assert.ok(pool.every((item) => item.fach === fach && [11, 12, 13].includes(item.klasse)));
      assert.ok(pool.every((item) => item.klasse !== 10));
    }
    assert.deepEqual(
      upperPools[0].map((item) => item.id),
      upperPools[1].map((item) => item.id),
      'Klassen 11 bis 13 teilen sich denselben Oberstufen-Pool.',
    );
    assert.deepEqual(upperPools[1].map((item) => item.id), upperPools[2].map((item) => item.id));
    assert.deepEqual(
      countBy(upperPools[0], (item) => item.klasse),
      { 11: 8, 12: 8, 13: 8 },
      `${fach}: Oberstufen-Pool muss alle drei Oberstufenklassen enthalten.`,
    );
    const class10Ids = new Set(class10Pool.map((item) => item.id));
    assert.equal(upperPools[0].some((item) => class10Ids.has(item.id)), false, `${fach}: Klasse 10 darf nicht in Oberstufe rutschen.`);

    for (const minutes of [20, 45, 90]) {
      const expectedLength = Math.min(limits[minutes], 24);
      for (const klasse of [11, 12, 13]) {
        const tasks = buildExamTasks(bank, { fach, klasse, minutes });
        const again = buildExamTasks(bank, { fach, klasse, minutes });
        assert.equal(tasks.length, expectedLength, `${fach} ${klasse} ${minutes}: falsche Anzahl.`);
        assert.ok(tasks.every((item) => item.fach === fach && [11, 12, 13].includes(item.klasse)));
        assert.equal(new Set(tasks.map((item) => item.id)).size, tasks.length);
        assert.deepEqual(tasks.map((item) => item.id), again.map((item) => item.id));
      }
    }
    const shortUpper = buildExamTasks(bank, { fach, klasse: 11, minutes: 20 });
    assert.ok(shortUpper.some((item) => item.klasse === 11));
    assert.ok(shortUpper.some((item) => item.klasse === 12 || item.klasse === 13));
    const longUpper = buildExamTasks(bank, { fach, klasse: 13, minutes: 90 });
    assert.equal(longUpper.length, 24);
    assert.deepEqual(
      new Set(longUpper.map((item) => item.klasse)),
      new Set([11, 12, 13]),
    );
  }

  for (const fach of Object.keys(expectedClass10)) {
    const session10 = createExamSession({
      bank,
      fach,
      klasse: 10,
      minutes: 45,
      now: '2026-12-25T10:00:00.000Z',
      id: `r39-c10-${fach}`,
    });
    assert.ok(session10, `${fach}: Klasse-10-Sitzung fehlt.`);
    assert.equal(session10.klasse, 10);
    assert.equal(session10.taskIds.length, Math.min(20, expectedClass10[fach]));
    assert.ok(session10.taskIds.every((id) => byId.get(id).klasse === 10 && byId.get(id).fach === fach));
    const restored10 = normalizeExamSession(JSON.parse(JSON.stringify(session10)), bank);
    assert.ok(restored10, `${fach}: gespeicherte Klasse-10-Sitzung muss wiederherstellbar sein.`);
    assert.deepEqual(restored10.taskIds, session10.taskIds);
    const upperPool = examPool(bank, { fach, klasse: 11 });
    assert.equal(normalizeExamSession({ ...session10, taskIds: [...session10.taskIds.slice(1), upperPool[0].id] }, bank), null, `${fach}: Oberstufen-Aufgabe darf nicht in Klasse 10.`);
  }

  const session11 = createExamSession({
    bank,
    fach: 'Mathematik',
    klasse: 11,
    minutes: 20,
    now: '2026-12-25T10:00:00.000Z',
    id: 'r39-oberstufe',
  });
  assert.ok(session11);
  assert.equal(session11.klasse, 11);
  assert.equal(session11.taskIds.length, 10);
  assert.ok(session11.taskIds.every((id) => byId.get(id).fach === 'Mathematik' && [11, 12, 13].includes(byId.get(id).klasse)));
  const restored11 = normalizeExamSession(JSON.parse(JSON.stringify(session11)), bank);
  assert.ok(restored11);
  assert.equal(restored11.klasse, 11);
  assert.deepEqual(restored11.taskIds, session11.taskIds);
  const class10Math = examPool(bank, { fach: 'Mathematik', klasse: 10 })[0];
  assert.equal(
    normalizeExamSession({ ...session11, taskIds: [...session11.taskIds.slice(1), class10Math.id] }, bank),
    null,
    'Klasse-10-Aufgabe darf nicht in die Oberstufe rutschen.',
  );
  for (const badKlasse of [4, 14, 'zehn']) {
    assert.equal(createExamSession({ bank, fach: 'Mathematik', klasse: badKlasse, minutes: 20 }), null);
  }

  const answers = Object.fromEntries(session11.taskIds.map((id) => [id, byId.get(id).richtig]));
  const finished = finishExamSession(
    { ...session11, answers },
    { now: '2026-12-25T10:15:00.000Z', reason: 'manual' },
  );
  assert.equal(finished.finished, true);
  const outcome = gradeExamSession(finished, bank, { now: finished.finishedAt });
  assert.equal(outcome.maxPoints, 10);
  assert.equal(outcome.points, 10);
  assert.equal(outcome.percent, 100);
  assert.ok(outcome.attempts.length > 0);
  assert.ok(outcome.records.every((record) => [11, 12, 13].includes(record.klasse)));
});

test('R39: Klasse 10 bleibt unverändert: 156 Aufgaben, gleiche Fachpools, keine Oberstufen-Aufgaben', () => {
  const class10 = rawBank.filter((item) => item.klasse === 10);
  assert.equal(class10.length, 156);
  assert.deepEqual(countBy(class10, (item) => item.fach), {
    Mathematik: 36,
    Deutsch: 34,
    Englisch: 38,
    Physik: 16,
    Biologie: 16,
    Geschichte: 16,
  });
  assert.ok(class10.every((item) => new RegExp(`^${PREFIX[item.fach]}10-`).test(item.id)));
  assert.equal(class10.filter(isNewTask).length, 0);
  assert.equal(filterExercises(bank, { klasse: 10 }).length, 156);
  assert.equal(exerciseStats(bank).byKlasse.find((entry) => entry.klasse === 10).count, 156);
  assert.deepEqual(exerciseTopics(bank, 'Mathematik', '10'), [
    'Lineare Gleichungen',
    'Quadratische Funktionen',
    'Satz des Pythagoras',
    'Prozent- und Zinsrechnung',
    'Wahrscheinlichkeit',
    'Trigonometrie',
  ]);
  assert.equal(exerciseTopics(bank, 'Mathematik', '10').includes('Ableitungen'), false);
  assert.equal(exerciseTopics(bank, 'Mathematik', '10').includes('Vektoren'), false);
  assert.equal(exerciseTopics(bank, 'Deutsch', '10').includes('Erörterung'), false);
  assert.equal(exerciseTopics(bank, 'Englisch', '10').includes('Mediation (B2)'), false);
  assert.equal(exerciseTopics(bank, 'Physik', '10').includes('Felder'), false);
  assert.equal(exerciseTopics(bank, 'Biologie', '10').includes('Neurobiologie'), false);
  assert.equal(exerciseTopics(bank, 'Geschichte', '10').includes('Weimarer Republik'), false);

  for (const fach of EXERCISE_SUBJECTS.map((entry) => entry.fach)) {
    const pool = examPool(bank, { fach, klasse: 10 });
    assert.ok(pool.every((item) => item.fach === fach && item.klasse === 10));
    for (const minutes of [20, 45, 90]) {
      const tasks = buildExamTasks(bank, { fach, klasse: 10, minutes });
      assert.ok(tasks.every((item) => item.fach === fach && item.klasse === 10));
      assert.equal(new Set(tasks.map((item) => item.id)).size, tasks.length);
    }
  }
});

test('R39: Filter, Runden, Zähler und Lernplan nehmen die neuen Aufgaben mit', () => {
  for (const klasse of [11, 12, 13]) {
    for (const subject of EXERCISE_SUBJECTS) {
      const items = filterExercises(bank, { fach: subject.fach, klasse });
      const round = buildExerciseRound(bank, { fach: subject.fach, klasse: String(klasse), limit: 10 });
      assert.equal(round.length, items.length, `${subject.fach} ${klasse}: Runde muss alle 8 Aufgaben enthalten.`);
      assert.ok(round.every((item) => item.fach === subject.fach && item.klasse === klasse));
      assert.equal(new Set(round.map((item) => item.id)).size, round.length);
      assert.ok(exerciseTopics(bank, subject.fach, String(klasse)).length === 2);
    }
  }

  const mathRound = buildExerciseRound(bank, { klasse: '11', fach: 'Mathematik', limit: 10 });
  assert.equal(mathRound.length, 8);
  assert.ok(mathRound.every((item) => item.klasse === 11 && item.fach === 'Mathematik'));
  const physicsRound = buildExerciseRound(bank, { klasse: '13', fach: 'Physik', limit: 10 });
  assert.equal(physicsRound.length, 8);
  assert.ok(physicsRound.every((item) => item.klasse === 13 && item.fach === 'Physik'));
  assert.ok(physicsRound.every((item) => ['Elektrizität', 'Felder'].includes(item.thema)));

  const graded = gradeExerciseRound({
    items: mathRound.slice(0, 2),
    answers: { [mathRound[0].id]: mathRound[0].richtig, [mathRound[1].id]: mathRound[1].richtig },
    runId: 'r39-round',
    now: '2026-12-21T10:00:00.000Z',
    today: '2026-12-21',
  });
  assert.equal(graded.total, 2);
  assert.equal(graded.correct, 2);
  assert.equal(graded.records.length, 2);
  assert.ok(graded.records.every((record) => record.subjectId === 'bank-mathematik' && record.klasse === 11));
  assert.equal(graded.attempts.length, 1);
  assert.equal(graded.attempts[0].subjectId, 'bank-mathematik');

  for (const [fach, klasse, subjectKey] of [
    ['Mathematik', 11, 'mathematik'],
    ['Deutsch', 12, 'deutsch'],
    ['Biologie', 13, 'biologie'],
  ]) {
    const plan = buildDailyPlan({
      bank,
      today: '2026-12-25',
      settings: { examDate: '2027-01-04', examId: '', examLabel: '', subjects: [subjectKey], klasse, done: {} },
    });
    assert.equal(plan.status, 'ok', `${fach} ${klasse}: Lernplan braucht Aufgaben.`);
    const allowed = new Set(filterExercises(bank, { fach, klasse }).map((item) => item.id));
    const taskIds = plan.days.flatMap((day) => day.taskIds);
    assert.ok(taskIds.length > 0);
    assert.ok(taskIds.every((id) => allowed.has(id)), `${fach} ${klasse}: Lernplan nutzt fremde Aufgaben.`);
  }
});

test('R39: Fortschritt zählt neue Aufgaben, Fachsumme und „sitzt / fast / noch üben“ mit', () => {
  assert.deepEqual(PROGRESS_READINESS_LABELS, {
    sitzt: 'sitzt',
    fast: 'fast',
    noch_ueben: 'noch üben',
    too_little: 'noch zu wenige Aufgaben für eine Aussage',
  });

  let sequence = 0;
  const record = (taskId, correct, suffix) => {
    const item = byId.get(taskId);
    assert.ok(item, `${taskId} fehlt.`);
    const answers = {
      [item.id]: correct ? item.richtig : (item.richtig + 1) % 4,
    };
    sequence += 1;
    const outcome = gradeExerciseRound({
      items: [item],
      answers,
      runId: `r39-progress-${taskId}-${suffix}`,
      now: new Date(Date.UTC(2026, 11, 21, 9, sequence, 0)).toISOString(),
      today: '2026-12-21',
    });
    return outcome.records[0];
  };

  const attempts = [];
  // Mathematik: drei neue Themen, alle Schwellen von „sitzt / fast / noch üben“.
  for (let i = 1; i <= 3; i += 1) attempts.push(record('ma11-abl-01', true, `s${i}`));
  for (const [i, correct] of [[1, true], [2, true], [3, false]]) {
    attempts.push(record('ma11-analysis-01', correct, `f${i}`));
  }
  for (const [i, correct] of [[1, true], [2, false], [3, false]]) {
    attempts.push(record('ma12-int-01', correct, `n${i}`));
  }
  // Weitere neue Aufgaben aus allen anderen Fächern und Klassen 11–13.
  const others = [
    ['de11-eroe-01'],
    ['en12-read-01'],
    ['ph13-feld-01'],
    ['bi12-evo-01'],
    ['ge13-teilung-01'],
    ['ma13-vek-01'],
  ];
  for (const [taskId] of others) {
    for (let i = 1; i <= 3; i += 1) attempts.push(record(taskId, true, `x${i}`));
  }
  assert.equal(attempts.length, 27);
  assert.ok(attempts.every((entry) => entry && entry.id && entry.points === 1));

  const learning = {
    subjects: EXERCISE_SUBJECTS.map((subject) => ({ id: `own-${subject.key}`, name: subject.fach })),
    trainerAttempts: attempts,
    trainerReviews: [],
  };
  const report = buildProgressReport({ learning, today: '2026-12-21' });
  assert.equal(report.unmapped.length, 0);
  assert.equal(report.subjects.length, 6);
  assert.equal(report.totals.attempts, 27);
  assert.equal(report.totals.correct, 24);
  assert.equal(report.totals.subjectsWithData, 6);
  assert.equal(report.week.tasks, 27);
  assert.equal(report.week.correct, 24);
  assert.equal(report.week.minutes, 27 * 5);

  const math = report.subjects.find((subject) => subject.id === 'own-mathematik');
  assert.ok(math);
  assert.equal(math.attempts, 12, 'Fachsumme Mathematik zählt alle neuen Aufgaben.');
  assert.equal(math.correct, 9);
  assert.equal(math.correctPct, 75);
  assert.deepEqual(math.topics.map((topic) => topic.title), [
    'Ableitungen',
    'Analysis: Kurven und Extremstellen',
    'Integralrechnung',
    'Vektoren',
  ]);
  const readiness = Object.fromEntries(
    math.topics.map((topic) => [topic.title, [topic.readiness, topic.readinessLabel, topic.attempts, topic.correct]]),
  );
  assert.deepEqual(readiness['Ableitungen'], ['sitzt', 'sitzt', 3, 3]);
  assert.deepEqual(readiness['Analysis: Kurven und Extremstellen'], ['fast', 'fast', 3, 2]);
  assert.deepEqual(readiness['Integralrechnung'], ['noch_ueben', 'noch üben', 3, 1]);
  assert.deepEqual(readiness.Vektoren, ['sitzt', 'sitzt', 3, 3]);

  const subjectCounts = Object.fromEntries(report.subjects.map((subject) => [subject.name, [subject.attempts, subject.correct]]));
  assert.deepEqual(subjectCounts, {
    Mathematik: [12, 9],
    Deutsch: [3, 3],
    Englisch: [3, 3],
    Physik: [3, 3],
    Biologie: [3, 3],
    Geschichte: [3, 3],
  });

  const progressSource = read('src/components/learn/LearnProgress.jsx');
  for (const marker of [
    'data-fortschritt-ready',
    'data-fortschritt-subject-summary',
    'data-fortschritt-topic={topic.title}',
    'owner.attempts',
    'PROGRESS_TOO_LITTLE',
    'topic.readinessLabel',
  ]) {
    assert.ok(progressSource.includes(marker), `LearnProgress.jsx: ${marker} fehlt.`);
  }
});

test('R39: Oberfläche zeigt Stufe im Prüfungstrainer, Klassen 5 bis 13 ohne leere Seite und alle Fächer', () => {
  const examView = read('app/src/PublicExamSim.jsx');
  for (const marker of [
    'examStageForClass',
    'data-exam-stage',
    'data-exam-honesty',
    'data-exam-result-note',
    'Prüfungsniveau:',
    'stage?.honesty',
    'resultStage?.result',
    'EXERCISE_CLASSES.map',
    'uebungen/physik.json',
    'uebungen/biologie.json',
    'uebungen/geschichte.json',
  ]) {
    assert.ok(examView.includes(marker), `PublicExamSim.jsx: ${marker} fehlt.`);
  }
  assert.equal(examView.includes('Abschlussprüfung'), false, 'Die Stufentexte gehören in EXERCISE_STAGES, nicht fest in PublicExamSim.');
  assert.equal(examView.includes("resultStage?.key === 'oberstufe'"), false);
  assert.equal(examView.includes('fetch('), false);
  assert.equal(examView.includes('learnApi'), false);

  const bankView = read('app/src/PublicExerciseBank.jsx');
  for (const marker of [
    'EXERCISE_CLASSES.map',
    'uebungen/mathematik.json',
    'uebungen/deutsch.json',
    'uebungen/englisch.json',
    'uebungen/physik.json',
    'uebungen/biologie.json',
    'uebungen/geschichte.json',
    'data-bank-filter="klasse"',
    '{BANK_STATS.total} Aufgaben in {EXERCISE_SUBJECTS_TEXT}',
  ]) {
    assert.ok(bankView.includes(marker), `PublicExerciseBank.jsx: ${marker} fehlt.`);
  }
  assert.equal(bankView.includes('fetch('), false);
  assert.equal(bankView.includes('learnApi'), false);

  const uebungenSource = read('app/src/uebungen.js');
  assert.ok(uebungenSource.includes('export const BANK_CLASSES = [5, 6, 7, 8, 9, 10, 11, 12, 13]'));
  assert.ok(uebungenSource.includes('export function exerciseStageForClass'));
  assert.ok(uebungenSource.includes('Abschlussprüfung (Klasse 10)'));
  assert.ok(uebungenSource.includes('Oberstufe (Klassen 11–13)'));
  assert.ok(uebungenSource.includes('klasse muss zwischen 5 und 13 liegen'));

  const publicTexts = [bankView, examView, read('app/src/PublicDailyPlan.jsx'), read('src/components/learn/LearnProgress.jsx')];
  for (const source of publicTexts) {
    assert.equal(/\bTagesklar\b/.test(source), false, 'Falscher Produktname.');
    assert.equal(/noch keine Aufgaben in Klasse 11|Klasse 11 bis 13 folgen|kommen bald/i.test(source), false);
  }
});
