/**
 * Runde 20: Fehlerheft.
 *
 * Pure logic for collecting wrong answers from Prüfungstrainer, Probeklausur
 * and Prüfungssimulation, keeping one entry per task, tracking two correct
 * answers in a row, and building the daily practice round. Only real data
 * from the notebook is used; nothing is estimated.
 */
import { addDays, toDateKey } from '../../src/lib/dates.js';
import { demoIsolatedKey } from './demoMode.js';
import { notifyBeforeDataWrite } from '../../src/lib/dataWriteEvent.js';

export const MISTAKE_BOOK_KEY = demoIsolatedKey('dayclear.mistakeBook.v1');
export const MISTAKE_ROUND_SIZE = 3;
export const MISTAKE_MASTERY_STREAK = 2;
/** Runde 28: Wiederholungen kommen nach 1, 3, 7 und 14 Tagen wieder. */
export const MISTAKE_REVIEW_INTERVALS = [1, 3, 7, 14];
export const MISTAKE_REVIEW_LAST_STAGE = MISTAKE_REVIEW_INTERVALS.length;
export const MISTAKE_BOOK_FILE_PREFIX = 'fehlerheft';

const SOURCES = ['trainer', 'mock', 'simulation', 'probelauf', 'manual'];
const SOURCE_LABELS = {
  trainer: 'Prüfungstrainer',
  mock: 'Probeklausur',
  simulation: 'Prüfungssimulation',
  probelauf: 'Probelauf Abschlussprüfung',
  manual: 'Von Hand',
};

function cleanLine(value, max = 200) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanBlock(value, max = 2000) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

function validIso(value, fallback = '') {
  if (!value) return fallback;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return fallback;
  return new Date(time).toISOString();
}

function laterIso(a, b) {
  const left = validIso(a);
  const right = validIso(b);
  if (!left) return right;
  if (!right) return left;
  return Date.parse(right) >= Date.parse(left) ? right : left;
}

function roundPoints(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.round(number * 2) / 2);
}

function isoDayKey(value) {
  const iso = validIso(value);
  return iso ? toDateKey(new Date(iso)) : '';
}

function validDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : '';
}

// Runde 40: Klasse 10 für Probelauf-Fehler; ältere Einträge behalten 0.
function validKlasse(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 5 && number <= 13 ? number : 0;
}

function defaultReviewStage(raw, correctStreak, settled) {
  const explicit = Number(raw?.reviewStage);
  if (Number.isInteger(explicit) && explicit >= 0 && explicit <= MISTAKE_REVIEW_LAST_STAGE) {
    return explicit;
  }
  if (settled || correctStreak >= 2) return 2;
  if (correctStreak === 1) return 1;
  return 0;
}

function spacedFields({ raw, correctStreak, settled, lastWrongAt, lastCorrectAt }) {
  const stage = defaultReviewStage(raw, correctStreak, settled);
  const intervalDays = MISTAKE_REVIEW_INTERVALS[Math.min(stage, MISTAKE_REVIEW_INTERVALS.length - 1)];
  const kept = validDateKey(raw?.nextReviewOn);
  const baseKey = isoDayKey(lastCorrectAt) || isoDayKey(lastWrongAt);
  const nextReviewOn =
    stage >= MISTAKE_REVIEW_LAST_STAGE
      ? ''
      : kept || (baseKey ? addDays(baseKey, intervalDays) : '');
  return {
    reviewStage: stage,
    intervalDays,
    nextReviewOn,
    reviewMastered: stage >= MISTAKE_REVIEW_LAST_STAGE,
  };
}

function advancedReviewFields(existing, when, correct) {
  const dayKey = isoDayKey(when);
  if (!correct) {
    const intervalDays = MISTAKE_REVIEW_INTERVALS[0];
    return {
      reviewStage: 0,
      intervalDays,
      nextReviewOn: dayKey ? addDays(dayKey, intervalDays) : '',
      reviewMastered: false,
    };
  }
  const rawStage = Number(existing?.reviewStage);
  const currentStage = Number.isInteger(rawStage) && rawStage >= 0 ? rawStage : 0;
  const nextStage = Math.min(MISTAKE_REVIEW_LAST_STAGE, currentStage + 1);
  const intervalDays = MISTAKE_REVIEW_INTERVALS[Math.min(nextStage, MISTAKE_REVIEW_INTERVALS.length - 1)];
  return {
    reviewStage: nextStage,
    intervalDays,
    nextReviewOn:
      nextStage >= MISTAKE_REVIEW_LAST_STAGE || !dayKey ? '' : addDays(dayKey, intervalDays),
    reviewMastered: nextStage >= MISTAKE_REVIEW_LAST_STAGE,
  };
}

export function emptyMistakeBook() {
  return { version: 1, entries: [], processed: [] };
}

export function normalizePromptKey(value) {
  return String(value ?? '')
    .toLocaleLowerCase('de-DE')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Same task = same subject plus same prompt, regardless of spacing/case. */
export function mistakeTaskKey({ subjectId = '', subjectName = '', prompt = '' } = {}) {
  // Prefer the visible subject name so a hand-written entry dedupes against a
  // trainer task of the same subject even though it has no subject id.
  const named = subjectName && subjectName !== 'Fach' ? subjectName : '';
  const subject = normalizePromptKey(named || subjectId || subjectName) || 'fach';
  return `${subject}::${normalizePromptKey(prompt)}`;
}

function stableHash(text) {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

export function mistakeIdForKey(key) {
  return `mistake-${stableHash(key)}`;
}

function normalizeOptions(value) {
  return (Array.isArray(value) ? value : [])
    .map((option) => cleanLine(option, 220))
    .filter(Boolean)
    .slice(0, 6);
}

// Runde 40: akzeptierte Schreibweisen einer Probelauf-Kurzantwort.
function normalizeAccepted(value) {
  return (Array.isArray(value) ? value : [])
    .map((entry) => cleanLine(entry, 120))
    .filter(Boolean)
    .slice(0, 16);
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const prompt = cleanBlock(raw.prompt, 1600);
  if (!prompt) return null;
  const subjectId = cleanLine(raw.subjectId, 80);
  const subjectName = cleanLine(raw.subjectName, 80) || 'Fach';
  const topic = cleanLine(raw.topic, 80) || 'Allgemein';
  const klasse = validKlasse(raw.klasse);
  const key = mistakeTaskKey({ subjectId, subjectName, prompt });
  const id = cleanLine(raw.id, 80) || mistakeIdForKey(key);
  const options = normalizeOptions(raw.options);
  const accepted = normalizeAccepted(raw.accepted);
  const rawCorrectIndex = Number(raw.correctIndex);
  const correctIndex =
    Number.isInteger(rawCorrectIndex) && rawCorrectIndex >= 0 && rawCorrectIndex < options.length
      ? rawCorrectIndex
      : -1;
  const type = raw.type === 'mc' && options.length >= 2 && correctIndex >= 0 ? 'mc' : 'open';
  const createdAt = validIso(raw.createdAt) || new Date(0).toISOString();
  const lastWrongAt = validIso(raw.lastWrongAt, createdAt) || createdAt;
  const correctStreak = Math.max(0, Math.min(MISTAKE_MASTERY_STREAK, Math.round(Number(raw.correctStreak) || 0)));
  const settled = raw.settled === true || correctStreak >= MISTAKE_MASTERY_STREAK;
  const lastCorrectAt = validIso(raw.lastCorrectAt);
  const spaced = spacedFields({ raw, correctStreak, settled, lastWrongAt, lastCorrectAt });
  return {
    id,
    key,
    subjectId,
    subjectName,
    topic,
    klasse,
    prompt,
    type,
    options,
    correctIndex,
    answer: cleanBlock(raw.answer, 2500),
    accepted,
    explanation: cleanBlock(raw.explanation, 600),
    points: roundPoints(raw.points),
    source: SOURCES.includes(raw.source) ? raw.source : 'manual',
    createdAt,
    lastWrongAt,
    lastPracticedAt: validIso(raw.lastPracticedAt),
    lastCorrectAt,
    wrongCount: Math.max(1, Math.round(Number(raw.wrongCount) || 1)),
    correctStreak,
    settled,
    settledAt: settled ? validIso(raw.settledAt, lastWrongAt) : '',
    reviewStage: spaced.reviewStage,
    intervalDays: spaced.intervalDays,
    nextReviewOn: spaced.nextReviewOn,
    reviewMastered: spaced.reviewMastered,
  };
}

export function normalizeMistakeBook(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(source.entries) ? source.entries : [];
  const seen = new Set();
  const entries = [];
  for (const item of list) {
    const normalized = normalizeEntry(item);
    if (!normalized || seen.has(normalized.key)) continue;
    seen.add(normalized.key);
    entries.push(normalized);
  }
  const processed = (Array.isArray(source.processed) ? source.processed : [])
    .map((item) => cleanLine(item, 200))
    .filter(Boolean)
    .slice(-800);
  return { version: 1, entries, processed };
}

export function loadMistakeBook(storage) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    const raw = store?.getItem(MISTAKE_BOOK_KEY);
    if (!raw) return emptyMistakeBook();
    return normalizeMistakeBook(JSON.parse(raw));
  } catch {
    return emptyMistakeBook();
  }
}

export function saveMistakeBook(book, storage, { notify = true } = {}) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return false;
    const nextRaw = JSON.stringify(normalizeMistakeBook(book));
    const previousRaw = store.getItem(MISTAKE_BOOK_KEY);
    if (notify && previousRaw && previousRaw !== nextRaw) notifyBeforeDataWrite();
    store.setItem(MISTAKE_BOOK_KEY, nextRaw);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Tasks from attempts
// ---------------------------------------------------------------------------

export function attemptTaskOutcome(task) {
  if (!task || typeof task !== 'object') return { relevant: false, correct: false };
  const prompt = cleanBlock(task.prompt, 1600);
  const points = roundPoints(task.points ?? task.maxPoints);
  if (!prompt || points <= 0) return { relevant: false, correct: false };
  const answerText = cleanBlock(task.userAnswer, 2000);
  const empty = task.empty === true || !answerText;
  if (empty) return { relevant: false, correct: false };
  const earned = roundPoints(task.earnedPoints);
  const correct = earned >= points - 0.001;
  return { relevant: true, correct, earned, points, prompt };
}

/**
 * Counts answered, wrong tasks that the mistake book really records from an
 * attempt. Empty or irrelevant tasks are skipped, so honest summaries never
 * promise more entries than storage gets.
 */
export function countWrongAttemptTasks(tasks) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => {
    const outcome = attemptTaskOutcome(task);
    return outcome.relevant && !outcome.correct;
  }).length;
}

function normalizedAttemptTask(task, fallbackTopic = '') {
  const options = normalizeOptions(task?.options);
  const rawCorrect = Number(task?.correctIndex);
  const correctIndex =
    Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < options.length ? rawCorrect : -1;
  const type = task?.type === 'mc' && options.length >= 2 && correctIndex >= 0 ? 'mc' : 'open';
  return {
    prompt: cleanBlock(task?.prompt, 1600),
    topic: cleanLine(task?.topic, 80) || fallbackTopic || 'Allgemein',
    klasse: validKlasse(task?.klasse),
    type,
    options,
    correctIndex,
    answer: cleanBlock(task?.answer, 2500),
    accepted: normalizeAccepted(task?.akzeptiert ?? task?.accepted),
    explanation: cleanBlock(task?.explanation, 600),
    points: roundPoints(task?.points ?? task?.maxPoints),
    userAnswer: cleanBlock(task?.userAnswer, 2000),
    earnedPoints: roundPoints(task?.earnedPoints),
    empty: task?.empty === true,
  };
}

function withProcessed(book, attemptKey) {
  if (!attemptKey) return book;
  if (book.processed.includes(attemptKey)) return book;
  return { ...book, processed: [...book.processed, attemptKey].slice(-800) };
}

/**
 * Applies one completed attempt (trainer session, mock exam or simulation).
 * Wrong answers create or update an entry; correct answers increase the
 * streak of an existing entry and mark it as settled at two in a row.
 */
export function recordMistakesFromAttemptTasks(bookInput, attempt = {}) {
  let book = normalizeMistakeBook(bookInput);
  const tasks = Array.isArray(attempt.tasks) ? attempt.tasks : [];
  const source = SOURCES.includes(attempt.source) ? attempt.source : 'trainer';
  const subjectId = cleanLine(attempt.subjectId, 80);
  const subjectName = cleanLine(attempt.subjectName, 80) || 'Fach';
  const attemptKlasse = validKlasse(attempt.klasse);
  const completedAt =
    validIso(attempt.completedAt) || validIso(attempt.createdAt) || new Date().toISOString();
  const attemptKey = cleanLine(
    `${source}:${attempt.id || attempt.runId || 'attempt'}:${completedAt}:${tasks.length}`,
    200,
  );
  if (book.processed.includes(attemptKey)) return book;

  const entries = [...book.entries];
  for (const rawTask of tasks) {
    const task = normalizedAttemptTask(rawTask, attempt.focusTopic || '');
    const outcome = attemptTaskOutcome(task);
    if (!outcome.relevant) continue;
    const key = mistakeTaskKey({ subjectId, subjectName, prompt: task.prompt });
    const index = entries.findIndex((entry) => entry.key === key);
    const existing = index >= 0 ? entries[index] : null;

    if (!outcome.correct) {
      if (existing) {
        const latestWrong = laterIso(existing.lastWrongAt, completedAt);
        entries[index] = normalizeEntry({
          ...existing,
          subjectId: subjectId || existing.subjectId,
          subjectName,
          topic: task.topic || existing.topic,
          klasse: attemptKlasse || task.klasse || existing.klasse || 0,
          source: source === 'probelauf' ? 'probelauf' : existing.source,
          prompt: task.prompt,
          type: task.type,
          options: task.options,
          correctIndex: task.correctIndex,
          answer: task.answer || existing.answer,
          accepted: task.accepted.length ? task.accepted : existing.accepted,
          explanation: task.explanation || existing.explanation,
          points: task.points || existing.points,
          lastWrongAt: latestWrong,
          wrongCount: existing.wrongCount + 1,
          correctStreak: 0,
          settled: false,
          settledAt: '',
          nextReviewOn: '',
          ...advancedReviewFields(existing, completedAt, false),
          ...(source === 'probelauf'
            ? { nextReviewOn: isoDayKey(completedAt), reviewMastered: false }
            : {}),
        });
      } else {
        entries.push(
          normalizeEntry({
            id: mistakeIdForKey(key),
            key,
            subjectId,
            subjectName,
            topic: task.topic,
            klasse: attemptKlasse || task.klasse || 0,
            prompt: task.prompt,
            type: task.type,
            options: task.options,
            correctIndex: task.correctIndex,
            answer: task.answer,
            accepted: task.accepted,
            explanation: task.explanation,
            points: task.points,
            source,
            createdAt: completedAt,
            lastWrongAt: completedAt,
            wrongCount: 1,
            correctStreak: 0,
            settled: false,
            nextReviewOn: '',
            ...advancedReviewFields(null, completedAt, false),
            ...(source === 'probelauf'
              ? { nextReviewOn: isoDayKey(completedAt), reviewMastered: false }
              : {}),
          }),
        );
      }
      continue;
    }

    if (!existing) continue;
    // Runde 40: Aufgaben aus einem Probelauf verschwinden nach einer
    // richtigen Lösung ganz aus dem Fehlerheft (nicht nur aus „heute dran“).
    if (existing.source === 'probelauf') {
      entries.splice(index, 1);
      continue;
    }
    const nextStreak = Math.min(MISTAKE_MASTERY_STREAK, existing.correctStreak + 1);
    const settled = nextStreak >= MISTAKE_MASTERY_STREAK;
    const latestCorrect = laterIso(existing.lastCorrectAt, completedAt);
    const settledAt = settled
      ? existing.settled && existing.settledAt
        ? existing.settledAt
        : completedAt
      : '';
    entries[index] = normalizeEntry({
      ...existing,
      subjectId: subjectId || existing.subjectId,
      subjectName,
      topic: task.topic || existing.topic,
      type: task.type || existing.type,
      options: task.options.length ? task.options : existing.options,
      correctIndex: task.correctIndex >= 0 ? task.correctIndex : existing.correctIndex,
      answer: task.answer || existing.answer,
      accepted: task.accepted.length ? task.accepted : existing.accepted,
      explanation: task.explanation || existing.explanation,
      points: task.points || existing.points,
      lastCorrectAt: latestCorrect,
      correctStreak: nextStreak,
      settled,
      settledAt,
      ...advancedReviewFields(existing, completedAt, true),
    });
  }
  book = { ...book, entries };
  return withProcessed(book, attemptKey);
}

export function recordTrainerAttempt(book, attempt = {}, { subjectName = '' } = {}) {
  return recordMistakesFromAttemptTasks(book, {
    id: attempt.runId || attempt.id,
    source: 'trainer',
    subjectId: attempt.subjectId,
    subjectName: subjectName || attempt.subjectName || attempt.subject?.name || '',
    focusTopic: attempt.focusTopic,
    completedAt: attempt.completedAt || attempt.createdAt,
    tasks: attempt.tasks,
  });
}

export function recordMockAttempt(book, attempt = {}) {
  return recordMistakesFromAttemptTasks(book, {
    id: attempt.id,
    source: 'mock',
    subjectId: attempt.subjectId,
    subjectName: attempt.subjectName || attempt.subject?.name || '',
    completedAt: attempt.completedAt || attempt.createdAt,
    tasks: attempt.tasks,
  });
}

export function recordSimulationAttempt(book, attempt = {}) {
  return recordMistakesFromAttemptTasks(book, {
    id: attempt.id,
    source: 'simulation',
    subjectId: attempt.subjectId,
    subjectName: attempt.subjectName,
    completedAt: attempt.completedAt,
    tasks: attempt.tasks,
  });
}

/** Runde 40: falsche Antworten aus einem Probelauf aufnehmen. */
export function recordProbelaufAttempt(book, attempt = {}) {
  return recordMistakesFromAttemptTasks(book, {
    ...attempt,
    id: attempt.id || attempt.runId,
    source: 'probelauf',
    klasse: attempt.klasse || 10,
    subjectName: attempt.subjectName || attempt.subject?.name || '',
    completedAt: attempt.completedAt || attempt.createdAt,
    tasks: attempt.tasks,
  });
}

const BANK_SUBJECT_NAMES = {
  'bank-mathematik': 'Mathematik',
  'bank-deutsch': 'Deutsch',
  'bank-englisch': 'Englisch',
  'bank-physik': 'Physik',
  'bank-biologie': 'Biologie',
  'bank-geschichte': 'Geschichte',
};

function subjectNameFromLearning(learning, subjectId, fallback = '') {
  const subject = (learning?.subjects || []).find((entry) => entry && entry.id === subjectId);
  return cleanLine(subject?.name || fallback || BANK_SUBJECT_NAMES[subjectId] || '', 80) || 'Fach';
}

/**
 * Brings existing trainer and mock-exam history into the notebook once.
 * Processed attempt signatures stay stored, so deleted entries never return.
 */
export function syncMistakeBookWithLearning(bookInput, learning) {
  let book = normalizeMistakeBook(bookInput);
  const raw = learning && typeof learning === 'object' ? learning : {};
  const events = [];

  const trainerRecords = Array.isArray(raw.trainerAttempts) ? raw.trainerAttempts : [];
  const groups = new Map();
  const trainerRunIds = new Set();
  for (const record of trainerRecords) {
    if (!record || typeof record !== 'object') continue;
    // Runde 40: Probelauf-Ergebnisse liegen für den Fortschritt in
    // trainerAttempts, werden im Fehlerheft aber schon mit source
    // 'probelauf' aufgenommen. Der Nachtrag darf sie nicht ein zweites Mal
    // als Trainer-Aufgaben verbuchen (sonst würde „heute dran“ verschwinden).
    const isProbelaufRecord =
      record.source === 'probelauf' ||
      record.origin === 'probelauf' ||
      String(record.runId || '').startsWith('probelauf-') ||
      /^Probelauf\s/.test(String(record.title || ''));
    if (isProbelaufRecord) continue;
    const completedAt = validIso(record.completedAt || record.createdAt);
    const groupId = cleanLine(record.runId || record.id || completedAt, 120);
    trainerRunIds.add(groupId);
    const groupKey = `${groupId}|${completedAt}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(record);
  }
  for (const [groupKey, records] of groups.entries()) {
    const first = records[0];
    const completedAt = validIso(first.completedAt || first.createdAt);
    // The map key uses the first record id; id itself is the run id when present.
    const attemptId = groupKey.split('|').slice(0, -1).join('|');
    events.push({
      time: Date.parse(completedAt) || 0,
      order: 0,
      apply: (current) =>
        recordTrainerAttempt(
          current,
          {
            id: attemptId,
            runId: first.runId,
            subjectId: first.subjectId,
            subjectName: subjectNameFromLearning(raw, first.subjectId, first.subjectName),
            focusTopic: first.mode === 'single' ? first.topic : '',
            completedAt,
            tasks: records,
          },
          { subjectName: subjectNameFromLearning(raw, first.subjectId, first.subjectName) },
        ),
    });
  }

  const mockAttempts = Array.isArray(raw.mockAttempts) ? raw.mockAttempts : [];
  for (const attempt of mockAttempts) {
    if (!attempt || typeof attempt !== 'object') continue;
    // Public trainer runs with a saved library task are also copied into
    // mockAttempts. The trainer group above already processes them, so the
    // copy must not count the same wrong answers a second time.
    const attemptIds = [cleanLine(attempt.id, 120), cleanLine(attempt.runId, 120)];
    if (attemptIds.some((id) => id && trainerRunIds.has(id))) continue;
    const completedAt = validIso(attempt.completedAt || attempt.createdAt);
    events.push({
      time: Date.parse(completedAt) || 0,
      order: 1,
      apply: (current) =>
        recordMockAttempt(current, {
          ...attempt,
          subjectName: subjectNameFromLearning(raw, attempt.subjectId, attempt.subjectName),
          completedAt,
        }),
    });
  }

  events.sort((a, b) => a.time - b.time || a.order - b.order);
  for (const event of events) book = event.apply(book);
  return normalizeMistakeBook(book);
}

// ---------------------------------------------------------------------------
// Manual entries, deletion and practice results
// ---------------------------------------------------------------------------

function dateInputToIso(value, fallbackIso) {
  const text = cleanLine(value, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T12:00:00`);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return fallbackIso;
}

export function addManualMistakeEntry(bookInput, input = {}, { now } = {}) {
  const book = normalizeMistakeBook(bookInput);
  const nowIso = validIso(now) || new Date().toISOString();
  const prompt = cleanBlock(input.prompt, 1600);
  const subjectName = cleanLine(input.subjectName, 80);
  const topic = cleanLine(input.topic, 80) || 'Allgemein';
  const answer = cleanBlock(input.answer, 2500);
  const at = dateInputToIso(input.date, nowIso);
  if (!prompt || !subjectName) return { book, entry: null, updated: false };
  const key = mistakeTaskKey({ subjectName, prompt });
  const index = book.entries.findIndex((entry) => entry.key === key);
  if (index >= 0) {
    const existing = book.entries[index];
    const entry = normalizeEntry({
      ...existing,
      subjectName: existing.subjectName || subjectName,
      topic,
      prompt: existing.prompt,
      answer: answer || existing.answer,
      lastWrongAt: laterIso(existing.lastWrongAt, at),
      wrongCount: existing.wrongCount + 1,
      correctStreak: 0,
      settled: false,
      settledAt: '',
      nextReviewOn: '',
      ...advancedReviewFields(existing, at, false),
    });
    const entries = [...book.entries];
    entries[index] = entry;
    return { book: normalizeMistakeBook({ ...book, entries }), entry, updated: true };
  }
  const entry = normalizeEntry({
    id: mistakeIdForKey(key),
    key,
    subjectId: '',
    subjectName,
    topic,
    prompt,
    answer,
    type: 'open',
    points: 0,
    source: 'manual',
    createdAt: at,
    lastWrongAt: at,
    wrongCount: 1,
    correctStreak: 0,
    settled: false,
    nextReviewOn: '',
    ...advancedReviewFields(null, at, false),
  });
  return {
    book: normalizeMistakeBook({ ...book, entries: [...book.entries, entry] }),
    entry,
    updated: false,
  };
}

export function deleteMistakeEntry(bookInput, id) {
  const book = normalizeMistakeBook(bookInput);
  return { ...book, entries: book.entries.filter((entry) => entry.id !== id) };
}

export function applyMistakePracticeResult(bookInput, id, correct, { at, removeOnCorrect = false } = {}) {
  const book = normalizeMistakeBook(bookInput);
  const when = validIso(at) || new Date().toISOString();
  const index = book.entries.findIndex((entry) => entry.id === id);
  if (index < 0) return book;
  if (correct && removeOnCorrect) {
    return normalizeMistakeBook({ ...book, entries: book.entries.filter((entry) => entry.id !== id) });
  }
  const existing = book.entries[index];
  let next;
  if (correct) {
    const nextStreak = Math.min(MISTAKE_MASTERY_STREAK, existing.correctStreak + 1);
    const settled = nextStreak >= MISTAKE_MASTERY_STREAK;
    next = normalizeEntry({
      ...existing,
      lastPracticedAt: laterIso(existing.lastPracticedAt, when),
      lastCorrectAt: laterIso(existing.lastCorrectAt, when),
      correctStreak: nextStreak,
      settled,
      settledAt: settled
        ? existing.settled && existing.settledAt
          ? existing.settledAt
          : when
        : '',
      ...advancedReviewFields(existing, when, true),
    });
  } else {
    next = normalizeEntry({
      ...existing,
      lastPracticedAt: laterIso(existing.lastPracticedAt, when),
      lastWrongAt: laterIso(existing.lastWrongAt, when),
      wrongCount: existing.wrongCount + 1,
      correctStreak: 0,
      settled: false,
      settledAt: '',
      nextReviewOn: '',
      ...advancedReviewFields(existing, when, false),
    });
  }
  const entries = [...book.entries];
  entries[index] = next;
  return normalizeMistakeBook({ ...book, entries });
}

export function isMistakePracticeCorrect(gradeResult) {
  if (!gradeResult || gradeResult.empty === true) return false;
  const points = roundPoints(gradeResult.points);
  return points > 0 && roundPoints(gradeResult.earnedPoints) >= points - 0.001;
}

// ---------------------------------------------------------------------------
// Today's round, filtering, stats and text export
// ---------------------------------------------------------------------------

function entryActivityMs(entry) {
  const stamps = [entry.lastPracticedAt, entry.lastWrongAt, entry.lastCorrectAt, entry.createdAt]
    .map((value) => Date.parse(value))
    .filter((time) => Number.isFinite(time));
  return stamps.length ? Math.max(...stamps) : 0;
}

export function mistakeTopicStats(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const map = new Map();
  for (const entry of list) {
    if (!entry || entry.settled) continue;
    const key = normalizePromptKey(entry.topic || 'Allgemein');
    if (!map.has(key)) {
      map.set(key, { title: entry.topic || 'Allgemein', openCount: 0, wrongCount: 0 });
    }
    const group = map.get(key);
    group.openCount += 1;
    group.wrongCount += Math.max(1, Number(entry.wrongCount) || 1);
  }
  return [...map.values()].sort(
    (a, b) =>
      b.openCount - a.openCount ||
      b.wrongCount - a.wrongCount ||
      a.title.localeCompare(b.title, 'de'),
  );
}

/**
 * "Schwache Themen zuerst, Aufgaben, die länger nicht dran waren, später."
 * Topic weakness = number of open tasks (then total wrong answers). Inside a
 * topic, the most recently seen task comes first and the longest unseen last.
 */
/** True when the next spaced repetition is due on or before `today`. */
export function isMistakeDue(entry, today) {
  if (!entry || entry.reviewMastered) return false;
  const due = validDateKey(entry.nextReviewOn);
  return Boolean(today && due && due <= today);
}

/**
 * Runde 28: fällige Wiederholungen. Offene Einträge sind fällig, sobald ihr
 * Abstand (1/3/7/14 Tage) erreicht ist. Gesessene Einträge kommen nur noch
 * als seltene Auffrischung, solange sie nicht sicher sitzen.
 */
export function buildDueMistakeQueue(entries, { today = '', limit = Infinity } = {}) {
  const list = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && entry.nextReviewOn && isMistakeDue(entry, today))
    .sort(
      (a, b) =>
        String(a.nextReviewOn).localeCompare(String(b.nextReviewOn)) ||
        (a.settled === b.settled ? 0 : a.settled ? 1 : -1) ||
        String(a.subjectName).localeCompare(String(b.subjectName), 'de') ||
        String(a.topic).localeCompare(String(b.topic), 'de') ||
        String(a.prompt).localeCompare(String(b.prompt), 'de'),
    );
  const max = Number.isFinite(Number(limit)) ? Math.max(0, Math.round(Number(limit))) : list.length;
  return list.slice(0, max);
}

export function mistakeScheduleStats(entries, today = '') {
  const list = (Array.isArray(entries) ? entries : []).filter(Boolean);
  const settled = list.filter((entry) => entry.settled).length;
  const mastered = list.filter((entry) => entry.reviewMastered).length;
  const due = list.filter((entry) => isMistakeDue(entry, today));
  const upcoming = list
    .filter((entry) => entry.nextReviewOn && entry.nextReviewOn > today && !entry.reviewMastered)
    .map((entry) => entry.nextReviewOn)
    .sort();
  return {
    total: list.length,
    open: list.length - settled,
    settled,
    mastered,
    dueToday: due.length,
    dueOpen: due.filter((entry) => !entry.settled).length,
    dueRefresh: due.filter((entry) => entry.settled).length,
    nextReviewOn: upcoming[0] || '',
  };
}

export function mistakeReviewLabel(entry, today = '') {
  if (!entry) return '';
  if (entry.reviewMastered) return 'Sitzt sicher · keine Wiederholung mehr nötig';
  const days = Math.max(1, Math.round(Number(entry.intervalDays) || 1));
  if (isMistakeDue(entry, today)) {
    return entry.settled
      ? `Auffrischung fällig · Abstand ${days} Tage`
      : `Heute fällig · Abstand ${days} Tage`;
  }
  const when = validDateKey(entry.nextReviewOn);
  const label = when ? `am ${formatMistakeDate(when)}` : 'bald';
  return `Nächste Wiederholung ${label} · Abstand ${days} Tage`;
}

/**
 * "Schwache Themen zuerst, Aufgaben, die länger nicht dran waren, später."
 * Mit `today` kommen nur heute fällige Aufgaben und fällige Auffrischungen
 * in die Tagesrunde (Abstände 1/3/7/14 Tage werden eingehalten); ohne `today`
 * bleibt die bisherige Runde aus allen offenen Aufgaben erhalten.
 */
export function buildTodayRound(entries, { limit = MISTAKE_ROUND_SIZE, today = '' } = {}) {
  const list = (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry) return false;
    if (today) return isMistakeDue(entry, today);
    return !entry.settled;
  });
  const stats = mistakeTopicStats(list.filter((entry) => !entry.settled));
  const rank = new Map(stats.map((item, index) => [normalizePromptKey(item.title), index]));
  const sorted = [...list].sort((a, b) => {
    if (today) {
      const dueA = isMistakeDue(a, today) ? 0 : 1;
      const dueB = isMistakeDue(b, today) ? 0 : 1;
      if (dueA !== dueB) return dueA - dueB;
      if (dueA === 0) {
        const dateOrder = String(a.nextReviewOn).localeCompare(String(b.nextReviewOn));
        if (dateOrder !== 0) return dateOrder;
      }
    }
    const rankA = rank.get(normalizePromptKey(a.topic)) ?? 999;
    const rankB = rank.get(normalizePromptKey(b.topic)) ?? 999;
    if (rankA !== rankB) return rankA - rankB;
    const activity = entryActivityMs(b) - entryActivityMs(a);
    if (activity !== 0) return activity;
    const created = Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    if (Number.isFinite(created) && created !== 0) return created;
    return String(a.prompt).localeCompare(String(b.prompt), 'de');
  });
  const max = Math.max(0, Math.round(Number(limit) || MISTAKE_ROUND_SIZE));
  return sorted.slice(0, max);
}

/**
 * Runde 40: Übungsrunde ausschließlich aus offenen Probelauf-Aufgaben.
 * Alle offenen Probelauf-Fehler kommen mit, auch wenn das normale „Heute dran“
 * auf drei Aufgaben begrenzt ist. Andere Quellen werden nie gemischt.
 */
export function buildProbelaufRound(entries, { limit } = {}) {
  const open = (Array.isArray(entries) ? entries : []).filter(
    (entry) =>
      entry &&
      entry.source === 'probelauf' &&
      !entry.settled &&
      !entry.reviewMastered,
  );
  const max = Number.isFinite(Number(limit))
    ? Math.max(0, Math.round(Number(limit)))
    : open.length;
  return buildTodayRound(open, { limit: max, today: '' });
}

export function sortMistakeEntriesForList(entries) {
  return [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    if (a.settled !== b.settled) return a.settled ? 1 : -1;
    const wrong = Date.parse(b.lastWrongAt || '') - Date.parse(a.lastWrongAt || '');
    if (Number.isFinite(wrong) && wrong !== 0) return wrong;
    const created = Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    if (Number.isFinite(created) && created !== 0) return created;
    return String(a.prompt).localeCompare(String(b.prompt), 'de');
  });
}

export function mistakeBookSubjects(entries) {
  const names = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (entry?.subjectName) names.add(entry.subjectName);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'de'));
}

export function mistakeBookTopics(entries, subject = '') {
  const names = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (subject && entry.subjectName !== subject) continue;
    if (entry?.topic) names.add(entry.topic);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'de'));
}

export function filterMistakeEntries(entries, { query = '', subject = '', topic = '' } = {}) {
  const needle = normalizePromptKey(query);
  const filtered = (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry) return false;
    if (subject && entry.subjectName !== subject) return false;
    if (topic && entry.topic !== topic) return false;
    if (!needle) return true;
    return normalizePromptKey(
      `${entry.prompt} ${entry.topic} ${entry.subjectName} ${entry.answer}`,
    ).includes(needle);
  });
  return sortMistakeEntriesForList(filtered);
}

export function mistakeBookStats(entries) {
  const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
  const settled = list.filter((entry) => entry.settled).length;
  return {
    total: list.length,
    open: list.length - settled,
    settled,
  };
}

export function formatMistakeDate(value) {
  if (!value) return '';
  const text = String(value);
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) return `${dateOnly[3]}.${dateOnly[2]}.${dateOnly[1]}`;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function mistakeProgressLabel(entry) {
  if (!entry) return '';
  if (entry.settled) return '2 von 2 richtigen Antworten in Folge';
  const streak = Math.max(0, Math.min(MISTAKE_MASTERY_STREAK, entry.correctStreak || 0));
  return `${streak} von 2 richtigen Antworten in Folge`;
}

export function mistakeSourceLabel(source) {
  return SOURCE_LABELS[source] || SOURCE_LABELS.manual;
}

export function mistakeBookToText(bookInput, { today = '' } = {}) {
  const book = normalizeMistakeBook(bookInput);
  const stats = mistakeBookStats(book.entries);
  const lines = [
    'Fehlerheft',
    today ? `Stand: ${formatMistakeDate(today) || today}` : 'Stand: ohne Datum',
    `Einträge: ${stats.total} · Offen: ${stats.open} · Gesessen: ${stats.settled}`,
  ];
  if (!book.entries.length) {
    lines.push('', 'Keine Einträge im Fehlerheft.');
    return `${lines.join('\n')}\n`;
  }
  lines.push('');
  sortMistakeEntriesForList(book.entries).forEach((entry, index) => {
    lines.push(`${index + 1}. ${entry.subjectName} · ${entry.topic}`);
    lines.push(`   Aufgabe: ${entry.prompt.replace(/\n/g, '\n   ')}`);
    lines.push(`   Zuletzt falsch am: ${formatMistakeDate(entry.lastWrongAt) || entry.lastWrongAt}`);
    lines.push(`   Datum im Heft: ${formatMistakeDate(entry.createdAt) || entry.createdAt}`);
    lines.push(
      `   Status: ${entry.settled ? 'gesessen' : 'offen'} (${mistakeProgressLabel(entry)}; ${entry.wrongCount}× falsch beantwortet)`,
    );
    lines.push(`   Quelle: ${mistakeSourceLabel(entry.source)}`);
    if (entry.answer) lines.push(`   Musterlösung: ${entry.answer.replace(/\n/g, '\n   ')}`);
    lines.push('');
  });
  return `${lines.join('\n').trimEnd()}\n`;
}

function recordInStorage(attempt, apply, { storage } = {}) {
  if (!attempt) return null;
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return null;
    const current = loadMistakeBook(store);
    const next = apply(current, attempt);
    if (JSON.stringify(next) !== JSON.stringify(current)) saveMistakeBook(next, store);
    return next;
  } catch {
    return null;
  }
}

/** Records a finished simulation directly in the browser storage. */
export function recordSimulationInStorage(attempt, options = {}) {
  return recordInStorage(attempt, recordSimulationAttempt, options);
}

/** Runde 40: speichert die falschen Aufgaben eines Probelaufs im Fehlerheft. */
export function recordProbelaufInStorage(attempt, options = {}) {
  return recordInStorage(attempt, recordProbelaufAttempt, options);
}

/** Records a finished Prüfungstrainer session directly in the browser storage. */
export function recordTrainerInStorage(attempt, { subjectName = '', subjects = [], storage } = {}) {
  const resolved =
    subjectName ||
    attempt?.subjectName ||
    attempt?.subject?.name ||
    (Array.isArray(subjects)
      ? subjects.find((entry) => entry && entry.id === attempt?.subjectId)?.name || ''
      : '');
  return recordInStorage(
    attempt,
    (current, value) => recordTrainerAttempt(current, value, { subjectName: resolved }),
    { storage },
  );
}

/** Records a finished Probeklausur directly in the browser storage. */
export function recordMockInStorage(attempt, options = {}) {
  return recordInStorage(attempt, recordMockAttempt, options);
}
