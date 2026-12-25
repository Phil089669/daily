/**
 * R30: pure helpers for the built-in exercise bank.
 * No React, no DOM, so the app and the Node tests share the same logic.
 */

export const MAX_ROUND_ITEMS = 10;

// All classes the public app is built for. Bank tasks exist for 5 to 13.
export const EXERCISE_CLASSES = [5, 6, 7, 8, 9, 10, 11, 12, 13];
export const BANK_CLASSES = [5, 6, 7, 8, 9, 10, 11, 12, 13];

// Default class from the saved profile grade, so younger pupils do not land
// in higher-grade tasks by accident. Without a valid grade, fall back to 10.
export function defaultExerciseClass(state) {
  const grade = Number(state?.meta?.grade);
  return EXERCISE_CLASSES.includes(grade) ? grade : 10;
}

export const EXERCISE_SUBJECTS = [
  { key: 'mathematik', fach: 'Mathematik', subjectId: 'bank-mathematik', tone: 'blue' },
  { key: 'deutsch', fach: 'Deutsch', subjectId: 'bank-deutsch', tone: 'amber' },
  { key: 'englisch', fach: 'Englisch', subjectId: 'bank-englisch', tone: 'teal' },
  { key: 'physik', fach: 'Physik', subjectId: 'bank-physik', tone: 'violet' },
  { key: 'biologie', fach: 'Biologie', subjectId: 'bank-biologie', tone: 'sky' },
  { key: 'geschichte', fach: 'Geschichte', subjectId: 'bank-geschichte', tone: 'indigo' },
];

export const BANK_SUBJECT_IDS = EXERCISE_SUBJECTS.map((entry) => entry.subjectId);
export const EXERCISE_SUBJECTS_TEXT = (() => {
  const names = EXERCISE_SUBJECTS.map((entry) => entry.fach);
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;
})();
export const EXERCISE_CLASS_RANGE_TEXT = `Klasse ${EXERCISE_CLASSES[0]} bis ${EXERCISE_CLASSES[EXERCISE_CLASSES.length - 1]}`;

// Stage labels used by the exam trainer. Class 10 is the final exam year;
// classes 11 to 13 form the Oberstufe and share one exam pool per subject.
export const EXERCISE_STAGES = {
  abschluss: {
    key: 'abschluss',
    label: 'Abschlussprüfung (Klasse 10)',
    classes: [10],
    honesty: 'deine Abschlussprüfung',
    result: 'Abschlussprüfung.',
  },
  oberstufe: {
    key: 'oberstufe',
    label: 'Oberstufe (Klassen 11–13)',
    classes: [11, 12, 13],
    honesty: 'deine Prüfungen in der Oberstufe',
    result: 'Prüfungen in der Oberstufe.',
  },
};

export function exerciseStageForClass(klasse) {
  const value = Number(klasse);
  if (!EXERCISE_CLASSES.includes(value)) return { key: '', label: '', classes: [], honesty: '', result: '' };
  if (value === 10) return EXERCISE_STAGES.abschluss;
  if (value >= 11) return EXERCISE_STAGES.oberstufe;
  return {
    key: `klasse-${value}`,
    label: `Klasse ${value}`,
    classes: [value],
    honesty: 'deine nächste Prüfung',
    result: 'nächste Prüfung.',
  };
}

export const EXERCISE_DIFFICULTIES = [
  { id: 'leicht', label: 'Leicht' },
  { id: 'mittel', label: 'Mittel' },
  { id: 'schwer', label: 'Schwer' },
];

const SUBJECT_BY_KEY = new Map(EXERCISE_SUBJECTS.map((entry) => [entry.key, entry]));
const SUBJECT_BY_ID = new Map(EXERCISE_SUBJECTS.map((entry) => [entry.subjectId, entry]));
const DIFFICULTY_IDS = new Set(EXERCISE_DIFFICULTIES.map((entry) => entry.id));

export function normalizeKey(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function questionKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function cleanText(value, max = 2000) {
  return String(value ?? '').trim().slice(0, max);
}

export function exerciseSubjectForId(subjectId) {
  return SUBJECT_BY_ID.get(subjectId) || null;
}

export function exerciseSubjectNameForId(subjectId) {
  return SUBJECT_BY_ID.get(subjectId)?.fach || '';
}

export function difficultyLabel(id) {
  return EXERCISE_DIFFICULTIES.find((entry) => entry.id === normalizeKey(id))?.label || id;
}

export function exerciseSubjectTone(fachKey) {
  return SUBJECT_BY_KEY.get(fachKey)?.tone || 'blue';
}

/** Validation used by the data tests. Returns a list of plain-language errors. */
export function validateExerciseItem(item) {
  const errors = [];
  if (!item || typeof item !== 'object' || Array.isArray(item)) return ['Aufgabe ist kein Objekt'];
  const id = typeof item.id === 'string' ? item.id.trim() : '';
  if (!id) errors.push('id fehlt');
  if (!Number.isInteger(item.klasse) || !BANK_CLASSES.includes(item.klasse)) {
    errors.push('klasse muss zwischen 5 und 13 liegen');
  }
  const subject = SUBJECT_BY_KEY.get(normalizeKey(item.fach));
  if (!subject) errors.push('fach muss Mathematik, Deutsch, Englisch, Physik, Biologie oder Geschichte sein');
  if (!cleanText(item.thema, 200)) errors.push('thema fehlt');
  if (!DIFFICULTY_IDS.has(normalizeKey(item.schwierigkeit))) {
    errors.push('schwierigkeit muss leicht, mittel oder schwer sein');
  }
  const frage = cleanText(item.frage, 4000);
  if (frage.length < 8) errors.push('frage fehlt oder ist zu kurz');
  if (!Array.isArray(item.antworten) || item.antworten.length !== 4) {
    errors.push('antworten braucht genau vier Einträge');
  } else {
    const answers = item.antworten.map((answer) => cleanText(answer, 2000));
    if (answers.some((answer) => !answer)) errors.push('antworten dürfen nicht leer sein');
    // Case matters here: Rechtschreib-Aufgaben testen exactly that difference.
    if (new Set(answers).size !== 4) {
      errors.push('antworten müssen eindeutig sein');
    }
  }
  if (!Number.isInteger(item.richtig) || item.richtig < 0 || item.richtig > 3) {
    errors.push('richtig muss ein Index von 0 bis 3 sein');
  }
  const erklaerung = cleanText(item.erklaerung, 4000);
  if (erklaerung.length < 20) errors.push('erklaerung fehlt oder ist zu kurz');
  const physicsCalculation = subject?.key === 'physik' && erklaerung.startsWith('Rechenweg:');
  if (subject?.key === 'mathematik' || physicsCalculation) {
    const label = subject.key === 'mathematik' ? 'Mathe' : 'Physik';
    if (!erklaerung.startsWith('Rechenweg:')) {
      errors.push(`${label}-Erklärung muss mit "Rechenweg:" beginnen`);
    }
    if (!erklaerung.includes('→')) {
      errors.push(`${label}-Erklärung braucht Rechenweg-Schritte mit →`);
    }
    if (!erklaerung.includes('Probe:')) {
      errors.push(`${label}-Erklärung braucht eine Probe`);
    }
  }
  if (subject?.key === 'physik') {
    if (physicsCalculation && !erklaerung.includes('Einheit:')) {
      errors.push('Physik-Erklärung braucht einen Einheit-Schritt');
    }
    if (!physicsCalculation && /(Rechenweg:|Probe:|Einheit:)/.test(erklaerung)) {
      errors.push('Physik-Erklärung ohne Rechenweg braucht keinen Rechenweg-, Probe- oder Einheit-Schritt');
    }
  }
  return errors;
}

export function isValidExerciseItem(item) {
  return validateExerciseItem(item).length === 0;
}

/**
 * Turns raw JSON lists into a flat, validated exercise list. Invalid entries
 * are dropped; the Node tests check the raw files so nothing slips through.
 */
export function buildExerciseBank(input) {
  const rawList = Array.isArray(input) ? input.flat(4) : [];
  const items = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const subject = SUBJECT_BY_KEY.get(normalizeKey(raw.fach));
    if (!subject) continue;
    const answers = Array.isArray(raw.antworten)
      ? raw.antworten.map((answer) => cleanText(answer, 500))
      : [];
    const item = {
      id: cleanText(raw.id, 80),
      klasse: Number(raw.klasse),
      fach: subject.fach,
      fachKey: subject.key,
      subjectId: subject.subjectId,
      thema: cleanText(raw.thema, 120),
      schwierigkeit: normalizeKey(raw.schwierigkeit),
      frage: cleanText(raw.frage, 1200),
      antworten: answers,
      richtig: Number(raw.richtig),
      erklaerung: cleanText(raw.erklaerung, 1200),
    };
    if (isValidExerciseItem(item)) items.push(item);
  }
  return items;
}

/** Checks the whole bank: item errors, duplicate ids and duplicate questions. */
export function validateExerciseBank(bank) {
  const list = Array.isArray(bank) ? bank : [];
  const errors = [];
  const ids = new Map();
  const questions = new Map();
  list.forEach((item, index) => {
    const label = cleanText(item?.id, 80) || `#${index + 1}`;
    for (const error of validateExerciseItem(item)) errors.push(`${label}: ${error}`);
    const id = cleanText(item?.id, 80);
    if (id) {
      if (ids.has(id)) errors.push(`${label}: doppelte id (auch ${ids.get(id)})`);
      else ids.set(id, label);
    }
    const qKey = questionKey(item?.frage);
    if (qKey) {
      if (questions.has(qKey)) errors.push(`${label}: doppelte Frage (auch ${questions.get(qKey)})`);
      else questions.set(qKey, label);
    }
  });
  return { ok: errors.length === 0, errors, count: list.length };
}

export function exerciseStats(bank) {
  const list = Array.isArray(bank) ? bank : [];
  const bySubject = EXERCISE_SUBJECTS.map((subject) => {
    const items = list.filter((item) => item.fachKey === subject.key);
    const topics = [];
    const topicIndex = new Map();
    for (const item of items) {
      const key = normalizeKey(item.thema);
      if (!topicIndex.has(key)) {
        topicIndex.set(key, topics.length);
        topics.push({ thema: item.thema, count: 0 });
      }
      topics[topicIndex.get(key)].count += 1;
    }
    return {
      key: subject.key,
      fach: subject.fach,
      subjectId: subject.subjectId,
      count: items.length,
      topics,
    };
  }).filter((entry) => entry.count > 0);
  return {
    total: list.length,
    bySubject,
    byDifficulty: EXERCISE_DIFFICULTIES.map((entry) => ({
      id: entry.id,
      label: entry.label,
      count: list.filter((item) => item.schwierigkeit === entry.id).length,
    })),
    byKlasse: EXERCISE_CLASSES.map((klasse) => ({
      klasse,
      count: list.filter((item) => item.klasse === klasse).length,
    })),
  };
}

export function filterExercises(bank, { fach = '', thema = '', schwierigkeit = '', klasse = '' } = {}) {
  const list = Array.isArray(bank) ? bank : [];
  const fachKey = normalizeKey(fach);
  const themaKey = normalizeKey(thema);
  const levelKey = normalizeKey(schwierigkeit);
  const wantedClass = klasse === '' || klasse === null || klasse === undefined ? 0 : Number(klasse);
  return list.filter((item) => {
    if (fachKey && normalizeKey(item.fach) !== fachKey && item.fachKey !== fachKey) return false;
    if (themaKey && normalizeKey(item.thema) !== themaKey) return false;
    if (levelKey && item.schwierigkeit !== levelKey) return false;
    if (wantedClass && item.klasse !== wantedClass) return false;
    return true;
  });
}

/** Topics for the filter dropdown. Empty subject/class list all topics once. */
export function exerciseTopics(bank, fach = '', klasse = '') {
  const list = filterExercises(bank, { fach, klasse });
  const seen = new Set();
  const topics = [];
  for (const item of list) {
    const key = normalizeKey(item.thema);
    if (seen.has(key)) continue;
    seen.add(key);
    topics.push(item.thema);
  }
  return topics;
}

/** Topics whose review is due today or earlier, matched to the current bank. */
export function dueExerciseTopics(bank, reviews, today) {
  const list = Array.isArray(bank) ? bank : [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) return [];
  const dueKeys = new Set();
  for (const review of Array.isArray(reviews) ? reviews : []) {
    if (!review || !SUBJECT_BY_ID.has(review.subjectId)) continue;
    const dueDate = cleanText(review.nextDueDate, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate > today) continue;
    dueKeys.add(`${review.subjectId}|${normalizeKey(review.topic)}`);
  }
  if (dueKeys.size === 0) return [];
  return list.filter((item) =>
    dueKeys.has(`${item.subjectId}|${normalizeKey(item.thema)}`),
  );
}

export function dueExercises(bank, reviews, today) {
  return dueExerciseTopics(bank, reviews, today);
}

function interleaveBySubject(list) {
  const buckets = new Map(EXERCISE_SUBJECTS.map((subject) => [subject.key, []]));
  for (const item of list) {
    if (!buckets.has(item.fachKey)) buckets.set(item.fachKey, []);
    buckets.get(item.fachKey).push(item);
  }
  const out = [];
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets.values()) {
      if (bucket.length === 0) continue;
      out.push(bucket.shift());
      added = true;
    }
  }
  return out;
}

/**
 * Builds one round from the bank. A round never has more than ten items.
 * Without a subject or topic filter, subjects take turns so a mixed round
 * really mixes Mathematik, Deutsch and Englisch.
 */
export function buildExerciseRound(
  bank,
  {
    fach = '',
    klasse = '',
    thema = '',
    schwierigkeit = '',
    dueOnly = false,
    reviews = [],
    today = '',
    limit = MAX_ROUND_ITEMS,
  } = {},
) {
  const max = Math.min(MAX_ROUND_ITEMS, Math.max(1, Math.round(Number(limit) || MAX_ROUND_ITEMS)));
  const pool = dueOnly
    ? filterExercises(dueExercises(bank, reviews, today), { fach, thema, schwierigkeit, klasse })
    : filterExercises(bank, { fach, thema, schwierigkeit, klasse });
  const ordered = !normalizeKey(fach) && !normalizeKey(thema) ? interleaveBySubject(pool) : pool;
  return ordered.slice(0, max);
}

export function createExerciseRunId(prefix = 'bank', now = Date.now()) {
  const date = new Date(now);
  const stamp = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  return `${prefix}-${stamp.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readSelected(answers, id) {
  if (!answers) return -1;
  let raw;
  if (typeof answers.get === 'function') raw = answers.get(id);
  else if (Object.prototype.hasOwnProperty.call(answers, id)) raw = answers[id];
  else return -1;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 && value <= 3 ? value : -1;
}

function letterFor(index) {
  return String.fromCharCode(65 + index);
}

function validIso(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

/**
 * Grades a completed round, builds flat trainer records (for storage and
 * history) and one attempt per subject (for the mistake book and reviews).
 */
export function gradeExerciseRound({
  items = [],
  answers = {},
  runId = '',
  now = new Date().toISOString(),
  today = '',
} = {}) {
  const list = (Array.isArray(items) ? items : []).filter(Boolean);
  const completedAt = validIso(now) || new Date().toISOString();
  const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(today || '')
    ? today
    : completedAt.slice(0, 10);
  const baseRunId = cleanText(runId, 80) || createExerciseRunId('bank', completedAt);

  const results = list.map((item) => {
    const selected = readSelected(answers, item.id);
    const answered = selected >= 0;
    return {
      ...item,
      selectedIndex: answered ? selected : -1,
      selectedAnswer: answered ? item.antworten[selected] : '',
      correctAnswer: item.antworten[item.richtig],
      correct: answered && selected === item.richtig,
    };
  });

  const groups = new Map();
  for (const result of results) {
    const key = result.fachKey;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(result);
  }

  const attempts = [];
  const records = [];
  for (const [fachKey, group] of groups.entries()) {
    const subject = SUBJECT_BY_KEY.get(fachKey);
    if (!subject) continue;
    const attemptId = `${baseRunId}-${subject.key}`;
    const title = `Übungsbestand ${subject.fach}`;
    const topicMap = new Map();
    const tasks = group.map((result) => {
      const answerText = `${letterFor(result.richtig)}) ${result.antworten[result.richtig]}`;
      const userAnswer = result.selectedIndex >= 0 ? result.antworten[result.selectedIndex] : '';
      const task = {
        id: result.id,
        prompt: result.frage,
        topic: result.thema,
        type: 'mc',
        options: [...result.antworten],
        correctIndex: result.richtig,
        answer: answerText,
        explanation: result.erklaerung,
        points: 1,
        earnedPoints: result.correct ? 1 : 0,
        userAnswer,
        empty: result.selectedIndex < 0,
        feedback: result.correct
          ? 'Richtig.'
          : result.selectedIndex < 0
            ? 'Nicht beantwortet.'
            : 'Noch nicht richtig.',
        missing: result.correct ? '' : result.erklaerung,
        repeat: result.correct ? '' : 'Diese Aufgabe kommt in deiner Wiederholung wieder.',
        criteria: [],
        grade: null,
        percent: null,
        verdict: '',
        reason: '',
        strengths: [],
        improvements: [],
        example: '',
        sourceIds: [],
        sourceQuote: '',
        sources: [],
        durationMinutes: 5,
        timeUsedSeconds: 0,
        createdAt: completedAt,
        completedAt,
      };
      const reviewKey = normalizeKey(result.thema);
      if (!topicMap.has(reviewKey)) {
        topicMap.set(reviewKey, { topic: result.thema, total: 0, correct: 0 });
      }
      const topicStat = topicMap.get(reviewKey);
      topicStat.total += 1;
      if (result.correct) topicStat.correct += 1;
      records.push({
        id: `${attemptId}-${result.id}`.slice(0, 100),
        runId: attemptId,
        subjectId: subject.subjectId,
        mode: 'single',
        title,
        topic: result.thema,
        prompt: result.frage,
        points: 1,
        answer: answerText,
        explanation: result.erklaerung,
        sourceIds: [],
        sourceQuote: '',
        sources: [],
        userAnswer,
        earnedPoints: result.correct ? 1 : 0,
        feedback: task.feedback,
        missing: task.missing,
        repeat: task.repeat,
        criteria: [],
        grade: null,
        percent: null,
        verdict: '',
        reason: '',
        strengths: [],
        improvements: [],
        example: '',
        empty: result.selectedIndex < 0,
        durationMinutes: 5,
        timeUsedSeconds: 0,
        createdAt: completedAt,
        completedAt,
        type: 'mc',
        options: [...result.antworten],
        correctIndex: result.richtig,
        selectedIndex: result.selectedIndex,
        fachKey: subject.key,
        klasse: result.klasse,
        schwierigkeit: result.schwierigkeit,
      });
      return task;
    });
    const reviewEntries = [...topicMap.values()].map((stat) => ({
      subjectId: subject.subjectId,
      topic: stat.topic,
      pct: Math.round((stat.correct / Math.max(1, stat.total)) * 100),
    }));
    attempts.push({
      id: attemptId,
      runId: attemptId,
      subjectId: subject.subjectId,
      subjectName: subject.fach,
      mode: 'single',
      title,
      focusTopic: '',
      libraryId: null,
      examId: null,
      sources: [],
      tasks,
      reviewEntries,
      durationMinutes: 5,
      timeUsedSeconds: 0,
      createdAt: completedAt,
      completedAt,
    });
  }

  const correct = results.filter((result) => result.correct).length;
  return {
    runId: baseRunId,
    completedAt,
    dayKey,
    total: results.length,
    correct,
    wrong: results.length - correct,
    results,
    attempts,
    records,
    reviewEntries: attempts.flatMap((attempt) => attempt.reviewEntries),
  };
}

/** Earliest planned review date for the topics of a finished round. */
export function nextExerciseReviewDate(reviews, reviewEntries) {
  const list = Array.isArray(reviews) ? reviews : [];
  let earliest = '';
  for (const entry of Array.isArray(reviewEntries) ? reviewEntries : []) {
    const review = list.find(
      (item) =>
        item &&
        item.subjectId === entry.subjectId &&
        normalizeKey(item.topic) === normalizeKey(entry.topic),
    );
    const date = cleanText(review?.nextDueDate, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!earliest || date < earliest) earliest = date;
  }
  return earliest;
}

export function formatExerciseDate(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey || '');
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
}
