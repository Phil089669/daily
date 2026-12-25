/**
 * R31: pure helpers for the exam simulation inside the Prüfungstrainer.
 * No React, no DOM. Timer, grading, grade key and saved runs are tested in Node.
 */
import {
  EXERCISE_CLASSES,
  EXERCISE_SUBJECTS,
  exerciseStageForClass,
  gradeExerciseRound,
} from './uebungen.js';

export const EXAM_STORAGE_KEY = 'dayclear.examSim.v1';
export const EXAM_DURATIONS = [20, 45, 90];
export const EXAM_TASK_LIMITS = { 20: 10, 45: 20, 90: 40 };
export const EXAM_STRONG_PCT = 67;

/**
 * Common German percentage key: 1 is the best grade, 6 the weakest.
 * The result screen names every threshold, so the practice grade is clear.
 */
export const EXAM_GRADE_RULES = [
  { note: 1, minPercent: 92 },
  { note: 2, minPercent: 81 },
  { note: 3, minPercent: 67 },
  { note: 4, minPercent: 50 },
  { note: 5, minPercent: 30 },
  { note: 6, minPercent: 0 },
];

export const EXAM_SUBJECTS = EXERCISE_SUBJECTS.map(({ key, fach, subjectId }) => ({
  key,
  fach,
  subjectId,
}));

const DIFFICULTY_ORDER = { leicht: 0, mittel: 1, schwer: 2 };

function cleanLine(value, max = 200) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normalizeKey(value) {
  return cleanLine(value).toLowerCase();
}

function toMs(value, fallback = NaN) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function isoOrEmpty(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

function subjectFor(fach) {
  const key = normalizeKey(fach);
  return (
    EXAM_SUBJECTS.find((entry) => entry.key === key || normalizeKey(entry.fach) === key) || null
  );
}

function readOptionIndex(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 && value <= 3 ? value : -1;
  }
  if (typeof value === 'string' && /^[0-3]$/.test(value.trim())) {
    return Number(value.trim());
  }
  return -1;
}

function cleanAnswers(rawAnswers, taskIds) {
  const answers = {};
  if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) return answers;
  for (const id of taskIds) {
    if (!Object.prototype.hasOwnProperty.call(rawAnswers, id)) continue;
    const value = readOptionIndex(rawAnswers[id]);
    if (value >= 0) answers[id] = value;
  }
  return answers;
}

function cleanMarked(rawMarked, taskIds) {
  const allowed = new Set(taskIds);
  const out = [];
  for (const value of Array.isArray(rawMarked) ? rawMarked : []) {
    const id = cleanLine(value, 100);
    if (allowed.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Returns 1 (best) to 6 (weakest) for a rounded percentage. */
export function examGradeForPercent(percent) {
  const value = Math.min(100, Math.max(0, Number(percent) || 0));
  const rule = EXAM_GRADE_RULES.find((entry) => value >= entry.minPercent);
  return rule ? rule.note : 6;
}

export function examGradeKeyText() {
  return '1 ab 92 %, 2 ab 81 %, 3 ab 67 %, 4 ab 50 %, 5 ab 30 %, 6 darunter';
}

export function formatExamTimer(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

export function examTaskLimit(minutes) {
  return EXAM_TASK_LIMITS[Number(minutes)] || 0;
}

/** Stage for the exam pool: class 10 is the final exam, 11–13 are Oberstufe. */
export function examStageForClass(klasse) {
  const stage = exerciseStageForClass(klasse);
  if (!stage || !stage.classes.length) return null;
  return { key: stage.key, label: stage.label, classes: [...stage.classes] };
}

/** All bank tasks for one subject and exam stage. Classes 5–10 stay exact. */
export function examPool(bank, { fach = '', klasse = 0 } = {}) {
  const subject = subjectFor(fach);
  const stage = examStageForClass(klasse);
  if (!subject || !stage) return [];
  const allowed = new Set(stage.classes);
  return (Array.isArray(bank) ? bank : []).filter(
    (item) => item && item.fachKey === subject.key && allowed.has(item.klasse),
  );
}

/**
 * Fixed, deterministic selection: topics take turns, each topic starts with
 * its easier tasks. 20 minutes = 10 tasks, 45 minutes = 20, 90 minutes = all
 * available tasks up to 40. No task appears twice.
 */
export function buildExamTasks(bank, { fach = '', klasse = 0, minutes = 0 } = {}) {
  const limit = examTaskLimit(minutes);
  if (!limit) return [];
  const pool = examPool(bank, { fach, klasse });
  if (!pool.length) return [];
  const topics = new Map();
  for (const item of pool) {
    const key = item.thema;
    if (!topics.has(key)) topics.set(key, []);
    topics.get(key).push(item);
  }
  const buckets = [...topics.values()].map((items) =>
    [...items].sort((a, b) => {
      const diff = (DIFFICULTY_ORDER[a.schwierigkeit] ?? 9) - (DIFFICULTY_ORDER[b.schwierigkeit] ?? 9);
      if (diff !== 0) return diff;
      return String(a.id).localeCompare(String(b.id));
    }),
  );
  const out = [];
  let round = 0;
  let added = true;
  while (added && out.length < limit) {
    added = false;
    for (const bucket of buckets) {
      if (out.length >= limit) break;
      if (round < bucket.length) {
        out.push(bucket[round]);
        added = true;
      }
    }
    round += 1;
  }
  return out;
}

export function createExamRunId(now = Date.now()) {
  const ms = toMs(now, Date.now());
  return `exam-${Math.max(0, Math.floor(ms)).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createExamSession({
  bank,
  fach = 'Mathematik',
  klasse = 10,
  minutes = 45,
  now = Date.now(),
  id = '',
} = {}) {
  const subject = subjectFor(fach);
  const wantedClass = Number(klasse);
  const wantedMinutes = Number(minutes);
  if (!subject || !EXERCISE_CLASSES.includes(wantedClass) || !EXAM_DURATIONS.includes(wantedMinutes)) {
    return null;
  }
  const items = buildExamTasks(bank, { fach: subject.fach, klasse: wantedClass, minutes: wantedMinutes });
  if (!items.length) return null;
  const nowMs = toMs(now, Date.now());
  const durationMs = wantedMinutes * 60 * 1000;
  return {
    version: 1,
    id: cleanLine(id, 80) || createExamRunId(nowMs),
    fach: subject.fach,
    fachKey: subject.key,
    subjectId: subject.subjectId,
    klasse: wantedClass,
    minutes: wantedMinutes,
    taskIds: items.map((item) => item.id),
    answers: {},
    marked: [],
    index: 0,
    startedAt: isoOrEmpty(nowMs),
    deadlineAt: isoOrEmpty(nowMs + durationMs),
    finished: false,
    submitReason: '',
    finishedAt: '',
  };
}

export function remainingExamSeconds(session, now = Date.now()) {
  if (!session || session.finished) return 0;
  const deadlineMs = toMs(session.deadlineAt);
  const startedMs = toMs(session.startedAt);
  const nowMs = toMs(now, Date.now());
  if (!Number.isFinite(deadlineMs) || !Number.isFinite(startedMs)) return 0;
  const durationSeconds = Math.max(0, Math.round((deadlineMs - startedMs) / 1000));
  const raw = Math.ceil((deadlineMs - nowMs) / 1000);
  return Math.min(durationSeconds, Math.max(0, raw));
}

export function examElapsedSeconds(session, now = Date.now()) {
  if (!session) return 0;
  const startedMs = toMs(session.startedAt);
  const deadlineMs = toMs(session.deadlineAt);
  if (!Number.isFinite(startedMs) || !Number.isFinite(deadlineMs)) return 0;
  const durationSeconds = Math.max(0, Math.round((deadlineMs - startedMs) / 1000));
  const endMs = session.finished
    ? toMs(session.finishedAt, deadlineMs)
    : toMs(now, Date.now());
  const boundedEnd = Math.min(deadlineMs, Math.max(startedMs, endMs));
  return Math.min(durationSeconds, Math.max(0, Math.round((boundedEnd - startedMs) / 1000)));
}

export function applyExamAnswer(session, taskId, optionIndex) {
  if (!session || session.finished || !Array.isArray(session.taskIds) || !session.taskIds.includes(taskId)) {
    return session;
  }
  const value = readOptionIndex(optionIndex);
  if (value < 0) return session;
  return { ...session, answers: { ...session.answers, [taskId]: value } };
}

export function toggleExamMark(session, taskId) {
  if (!session || session.finished || !Array.isArray(session.taskIds) || !session.taskIds.includes(taskId)) {
    return session;
  }
  const marked = Array.isArray(session.marked) ? session.marked : [];
  const next = marked.includes(taskId)
    ? marked.filter((id) => id !== taskId)
    : [...marked, taskId];
  return { ...session, marked: next };
}

export function setExamIndex(session, index) {
  if (!session || !Array.isArray(session.taskIds) || !session.taskIds.length) return session;
  const value = Number(index);
  if (!Number.isInteger(value)) return session;
  return { ...session, index: Math.min(session.taskIds.length - 1, Math.max(0, value)) };
}

export function finishExamSession(session, { now = Date.now(), reason = 'manual' } = {}) {
  if (!session || session.finished) return session;
  const startedMs = toMs(session.startedAt);
  const deadlineMs = toMs(session.deadlineAt);
  const nowMs = toMs(now, Date.now());
  if (!Number.isFinite(startedMs) || !Number.isFinite(deadlineMs)) return session;
  const timeUp = remainingExamSeconds({ ...session, finished: false }, nowMs) <= 0;
  const submitReason = reason === 'time' || timeUp ? 'time' : 'manual';
  const finishedMs = Math.min(deadlineMs, Math.max(startedMs, nowMs));
  return {
    ...session,
    finished: true,
    submitReason,
    finishedAt: isoOrEmpty(finishedMs),
    index: Math.min(session.taskIds.length - 1, Math.max(0, Number(session.index) || 0)),
  };
}

/**
 * Grades a session (running or finished) and builds the same trainer records,
 * review entries and mistake-book attempts as the exercise bank.
 */
export function gradeExamSession(session, bank, { now = Date.now() } = {}) {
  const list = Array.isArray(bank) ? bank : [];
  const byId = new Map(list.map((item) => [item.id, item]));
  const taskIds = Array.isArray(session?.taskIds) ? session.taskIds : [];
  const items = taskIds.map((id) => byId.get(id)).filter(Boolean);
  const answers = session?.answers || {};
  const results = items.map((item) => {
    const selectedIndex = readOptionIndex(answers[item.id]);
    return {
      ...item,
      selectedIndex,
      selectedAnswer: selectedIndex >= 0 ? item.antworten[selectedIndex] : '',
      correctAnswer: item.antworten[item.richtig],
      correct: selectedIndex === item.richtig,
    };
  });
  const total = results.length;
  const points = results.filter((item) => item.correct).length;
  const openCount = results.filter((item) => item.selectedIndex < 0).length;
  const wrongAnswered = results.filter((item) => item.selectedIndex >= 0 && !item.correct).length;
  const percent = total ? Math.round((points / total) * 100) : 0;
  const grade = examGradeForPercent(percent);
  const timeUsedSeconds = examElapsedSeconds(session, now);
  const timePerTaskSeconds = total ? Math.round(timeUsedSeconds / total) : 0;
  const endMs = session?.finished
    ? toMs(session.finishedAt, now)
    : Math.min(toMs(session?.deadlineAt, now), toMs(now, Date.now()));
  const completedAt = isoOrEmpty(endMs) || new Date().toISOString();
  const dayKey = completedAt.slice(0, 10);
  const topicMap = new Map();
  for (const result of results) {
    const key = normalizeKey(result.thema);
    if (!topicMap.has(key)) {
      topicMap.set(key, { thema: result.thema, total: 0, correct: 0 });
    }
    const stat = topicMap.get(key);
    stat.total += 1;
    if (result.correct) stat.correct += 1;
  }
  const topicStats = [...topicMap.values()].map((stat) => {
    const pct = Math.round((stat.correct / Math.max(1, stat.total)) * 100);
    return {
      ...stat,
      pct,
      strong: pct >= EXAM_STRONG_PCT,
      label: pct >= EXAM_STRONG_PCT ? 'sitzt' : 'sitzt noch nicht',
    };
  });
  const base = gradeExerciseRound({
    items,
    answers,
    runId: session?.id || 'exam-run',
    now: completedAt,
    today: dayKey,
  });
  const title = `Prüfungssimulation ${session?.fach || ''} · Klasse ${session?.klasse || ''} · ${session?.minutes || 0} Min.`;
  const durationMinutes = Number(session?.minutes) || 45;
  const attempts = base.attempts.map((attempt) => ({
    ...attempt,
    title,
    mode: 'single',
    durationMinutes,
    timeUsedSeconds,
  }));
  const records = base.records.map((record) => ({
    ...record,
    title,
    mode: 'single',
    durationMinutes,
    timeUsedSeconds: 0,
  }));
  const strongTopics = topicStats.filter((entry) => entry.strong);
  const weakTopics = topicStats.filter((entry) => !entry.strong);
  return {
    ...base,
    title,
    fach: session?.fach || '',
    fachKey: session?.fachKey || '',
    subjectId: session?.subjectId || '',
    klasse: Number(session?.klasse) || 0,
    minutes: durationMinutes,
    durationMinutes,
    points,
    maxPoints: total,
    wrongAnswered,
    openCount,
    percent,
    grade,
    gradeLabel: `Note ${grade}`,
    timeUsedSeconds,
    timePerTaskSeconds,
    topicStats,
    strongTopics,
    weakTopics,
    autoSubmitted: Boolean(session?.finished && session?.submitReason === 'time'),
    submittedAt: completedAt,
    attempts,
    records,
  };
}

/** Validates a saved run against the current bank. Returns null when unusable. */
export function normalizeExamSession(raw, bank) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (Number(raw.version) !== 1) return null;
  const subject = subjectFor(raw.fach);
  const klasse = Number(raw.klasse);
  const minutes = Number(raw.minutes);
  const stage = examStageForClass(klasse);
  if (!subject || !EXERCISE_CLASSES.includes(klasse) || !stage || !EXAM_DURATIONS.includes(minutes)) return null;
  const startedMs = toMs(raw.startedAt);
  const deadlineMs = toMs(raw.deadlineAt);
  if (!Number.isFinite(startedMs) || !Number.isFinite(deadlineMs)) return null;
  if (deadlineMs - startedMs !== minutes * 60 * 1000) return null;
  if (!Array.isArray(raw.taskIds) || raw.taskIds.length < 1 || raw.taskIds.length > 40) return null;
  const ids = raw.taskIds.map((id) => cleanLine(id, 100));
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length) return null;
  const bankList = Array.isArray(bank) ? bank : [];
  const byId = new Map(bankList.map((item) => [item.id, item]));
  for (const id of ids) {
    const item = byId.get(id);
    if (!item || item.fachKey !== subject.key || !stage.classes.includes(item.klasse)) return null;
  }
  const finished = raw.finished === true;
  let submitReason = '';
  let finishedAt = '';
  if (finished) {
    if (!['manual', 'time'].includes(raw.submitReason)) return null;
    const finishedMs = toMs(raw.finishedAt);
    if (!Number.isFinite(finishedMs) || finishedMs < startedMs || finishedMs > deadlineMs) return null;
    submitReason = raw.submitReason;
    finishedAt = isoOrEmpty(finishedMs);
  }
  const indexValue = Number(raw.index);
  return {
    version: 1,
    id: cleanLine(raw.id, 80) || createExamRunId(startedMs),
    fach: subject.fach,
    fachKey: subject.key,
    subjectId: subject.subjectId,
    klasse,
    minutes,
    taskIds: ids,
    answers: cleanAnswers(raw.answers, ids),
    marked: cleanMarked(raw.marked, ids),
    index: Number.isInteger(indexValue) ? Math.min(ids.length - 1, Math.max(0, indexValue)) : 0,
    startedAt: isoOrEmpty(startedMs),
    deadlineAt: isoOrEmpty(deadlineMs),
    finished,
    submitReason,
    finishedAt,
  };
}

function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

/** True only when the saved store really holds the attempts of this run. */
export function examResultWasSaved(session, storage) {
  try {
    const store = resolveStorage(storage);
    if (!store || !session || !session.id) return false;
    const raw = store.getItem('dayclear.store.v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const rows = Array.isArray(parsed?.learning?.trainerAttempts)
      ? parsed.learning.trainerAttempts
      : [];
    const prefix = `${session.id}-`;
    const matched = rows.filter(
      (row) =>
        row &&
        (String(row.runId || '').startsWith(prefix) || String(row.id || '').startsWith(prefix)),
    );
    const expected = Math.max(1, Array.isArray(session.taskIds) ? session.taskIds.length : 1);
    return matched.length >= expected;
  } catch {
    return false;
  }
}

export function loadExamSession(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return null;
    const raw = store.getItem(EXAM_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveExamSession(session, storage) {
  try {
    const store = resolveStorage(storage);
    if (!store || !session) return false;
    store.setItem(EXAM_STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearExamSession(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.removeItem(EXAM_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
