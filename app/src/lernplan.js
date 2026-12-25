/**
 * Runde 32: Tages-Lernplan bis zur Prüfung.
 *
 * Pure helpers only: no React, no DOM, no AI, no network. The plan is built
 * from the built-in exercise bank, saved trainer attempts, trainer reviews,
 * the mistake book and self-set or existing exam dates. Completed days live
 * in their own small local storage key so the plan survives reloads.
 */
import { addDays, dayDiff } from '../../src/lib/dates.js';
import { getAllExams } from './app/learningLite.js';
import { EXERCISE_CLASSES, EXERCISE_SUBJECTS, normalizeKey } from './uebungen.js';
import { EXAM_STRONG_PCT, examGradeForPercent } from './pruefung.js';
import { normalizeMistakeBook } from './mistakeBook.js';
import { notifyBeforeDataWrite } from '../../src/lib/dataWriteEvent.js';

export const DAILY_PLAN_STORAGE_KEY = 'dayclear.dailyPlan.v1';
export const DAILY_PLAN_MAX_MINUTES = 30;
export const DAILY_PLAN_MINUTES_PER_TASK = 5;
export const DAILY_PLAN_MAX_TASKS = 6;
export const DAILY_PLAN_WEAK_BASE_SESSIONS = 2;
export const DAILY_PLAN_WEAK_MAX_SESSIONS = 3;
export const DAILY_PLAN_SESSION_TASKS = { weak: 3, new: 3, review: 2 };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DIFFICULTY_ORDER = { leicht: 0, mittel: 1, schwer: 2 };
const SUBJECT_BY_KEY = new Map(EXERCISE_SUBJECTS.map((entry) => [entry.key, entry]));
const SUBJECT_BY_ID = new Map(EXERCISE_SUBJECTS.map((entry) => [entry.subjectId, entry]));
const BANK_SUBJECT_IDS = new Set(EXERCISE_SUBJECTS.map((entry) => entry.subjectId));

function cleanLine(value, max = 120) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function validDateKey(value) {
  return DATE_RE.test(String(value || '')) ? String(value) : '';
}

function validIso(value, fallback = '') {
  if (!value) return fallback;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : fallback;
}

function promptKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pointsCorrect(attempt) {
  const points = Number(attempt?.points);
  const earned = Number(attempt?.earnedPoints);
  if (!Number.isFinite(points) || points <= 0) return false;
  return Number.isFinite(earned) && earned >= points - 0.001;
}

export function dailyPlanSubjectName(key) {
  return SUBJECT_BY_KEY.get(key)?.fach || '';
}

function normalizeSubjects(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const wanted = new Set(list.map((value) => normalizeKey(value)).filter(Boolean));
  return EXERCISE_SUBJECTS.filter(
    (entry) => wanted.has(entry.key) || wanted.has(normalizeKey(entry.fach)),
  ).map((entry) => entry.key);
}

function normalizeDoneEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = (Array.isArray(raw.entries) ? raw.entries : [])
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const subjectKey = SUBJECT_BY_KEY.has(item.subjectKey) ? item.subjectKey : '';
      const thema = cleanLine(item.thema, 90);
      const count = Math.round(Number(item.count) || 0);
      const minutes = Math.round(Number(item.minutes) || 0);
      const kind = ['weak', 'new', 'review'].includes(item.kind) ? item.kind : 'review';
      if (!subjectKey || !thema || count < 1 || count > DAILY_PLAN_MAX_TASKS) return null;
      return {
        subjectKey,
        fach: SUBJECT_BY_KEY.get(subjectKey).fach,
        thema,
        count,
        minutes: Math.min(DAILY_PLAN_MAX_MINUTES, Math.max(1, minutes || count * DAILY_PLAN_MINUTES_PER_TASK)),
        kind,
        due: item.due === true,
      };
    })
    .filter(Boolean)
    .slice(0, 8);
  return {
    completedAt: validIso(raw.completedAt, new Date(0).toISOString()),
    correct: Math.max(0, Math.round(Number(raw.correct) || 0)),
    total: Math.max(0, Math.round(Number(raw.total) || 0)),
    entries,
  };
}

function normalizeDone(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const keys = Object.keys(raw)
    .filter((key) => DATE_RE.test(key))
    .sort()
    .slice(-400);
  for (const key of keys) {
    const entry = normalizeDoneEntry(raw[key]);
    if (entry) out[key] = entry;
  }
  return out;
}

export function emptyDailyPlanSettings() {
  return {
    version: 1,
    examDate: '',
    examId: '',
    examLabel: '',
    subjects: [],
    klasse: 10,
    done: {},
  };
}

export function normalizeDailyPlanSettings(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const klasse = EXERCISE_CLASSES.includes(Number(source.klasse)) ? Number(source.klasse) : 10;
  return {
    version: 1,
    examDate: validDateKey(source.examDate),
    examId: cleanLine(source.examId, 100),
    examLabel: cleanLine(source.examLabel, 140),
    subjects: normalizeSubjects(source.subjects),
    klasse,
    done: normalizeDone(source.done),
  };
}

export function loadDailyPlan(storage) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    const raw = store?.getItem(DAILY_PLAN_STORAGE_KEY);
    if (!raw) return emptyDailyPlanSettings();
    return normalizeDailyPlanSettings(JSON.parse(raw));
  } catch {
    return emptyDailyPlanSettings();
  }
}

export function saveDailyPlan(settings, storage, { notify = true } = {}) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return false;
    const nextRaw = JSON.stringify(normalizeDailyPlanSettings(settings));
    const previousRaw = store.getItem(DAILY_PLAN_STORAGE_KEY);
    if (notify && previousRaw && previousRaw !== nextRaw) notifyBeforeDataWrite();
    store.setItem(DAILY_PLAN_STORAGE_KEY, nextRaw);
    return true;
  } catch {
    return false;
  }
}

export function clearDailyPlan(storage) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return false;
    store.removeItem(DAILY_PLAN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves new exam date/subjects. Completed days stay only while the exam and
 * the selected subjects stay the same; a real plan change starts fresh.
 */
export function saveDailyPlanSettings(existing, draft, today = '') {
  const base = normalizeDailyPlanSettings(existing);
  const next = normalizeDailyPlanSettings({ ...base, ...(draft || {}), done: {} });
  if (validDateKey(today) && next.examDate && next.examDate <= today) {
    return base;
  }
  const samePlan =
    base.examDate === next.examDate &&
    base.examId === next.examId &&
    base.klasse === next.klasse &&
    base.subjects.join(',') === next.subjects.join(',');
  next.done = samePlan ? base.done : {};
  return next;
}

export function markDailyPlanDayDone(settings, date, info = {}) {
  const base = normalizeDailyPlanSettings(settings);
  const key = validDateKey(date);
  if (!key) return base;
  const entry = normalizeDoneEntry({ ...info, completedAt: info.completedAt || new Date().toISOString() });
  if (!entry) return base;
  const done = { ...base.done, [key]: entry };
  const limited = {};
  for (const dateKey of Object.keys(done).sort().slice(-400)) limited[dateKey] = done[dateKey];
  return { ...base, done: limited };
}

/**
 * Upcoming exams from the normal learning store or WebUntis import that match
 * one of the three exercise-bank subjects. No new data source is added.
 */
export function dailyPlanExamOptions(state, today = '') {
  const exams = getAllExams(state);
  const subjects = Array.isArray(state?.learning?.subjects) ? state.learning.subjects : [];
  const out = [];
  const seen = new Set();
  for (const exam of exams) {
    const date = validDateKey(exam?.date);
    if (!date || (validDateKey(today) && date <= today)) continue;
    const ownSubject = subjects.find((entry) => entry && entry.id === exam.subjectId);
    const haystack = normalizeKey(`${ownSubject?.name || ''} ${exam.title || ''} ${exam.note || ''}`);
    let subjectKey = '';
    if (/mathematik|\bmathe\b/.test(haystack)) subjectKey = 'mathematik';
    else if (/deutsch/.test(haystack)) subjectKey = 'deutsch';
    else if (/englisch|english/.test(haystack)) subjectKey = 'englisch';
    else if (/physik|physics/.test(haystack)) subjectKey = 'physik';
    else if (/biologie|biology/.test(haystack)) subjectKey = 'biologie';
    else if (/geschichte|history/.test(haystack)) subjectKey = 'geschichte';
    if (!subjectKey) continue;
    const subject = SUBJECT_BY_KEY.get(subjectKey);
    const title = cleanLine(exam.title || 'Klausur', 90);
    const id = cleanLine(exam.id || exam.refId || `${subjectKey}-${date}-${title}`, 100);
    const dedupe = `${id}|${date}|${title}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    out.push({
      id,
      date,
      subjectKey,
      fach: subject.fach,
      title,
      label: `${subject.fach} · ${title}`,
      imported: Boolean(exam.imported),
    });
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.fach.localeCompare(b.fach, 'de') ||
      a.title.localeCompare(b.title, 'de'),
  );
}

function lastSimulationForSubject(attempts, subjectId) {
  const runs = new Map();
  for (const attempt of attempts) {
    if (!attempt || attempt.subjectId !== subjectId) continue;
    if (!/^Prüfungssimulation\b/.test(String(attempt.title || ''))) continue;
    const runId = cleanLine(attempt.runId || attempt.id || 'simulation', 100);
    if (!runs.has(runId)) {
      runs.set(runId, {
        runId,
        completedAt: '',
        total: 0,
        correct: 0,
      });
    }
    const run = runs.get(runId);
    const stamp = validIso(attempt.completedAt || attempt.createdAt);
    if (stamp && stamp > run.completedAt) run.completedAt = stamp;
    run.total += 1;
    if (pointsCorrect(attempt)) run.correct += 1;
  }
  const list = [...runs.values()]
    .filter((run) => run.total > 0)
    .sort(
      (a, b) =>
        String(b.completedAt).localeCompare(String(a.completedAt)) ||
        b.runId.localeCompare(a.runId),
    );
  const latest = list[0];
  if (!latest) return null;
  const percent = Math.round((latest.correct / latest.total) * 100);
  return {
    runId: latest.runId,
    completedAt: latest.completedAt,
    date: latest.completedAt.slice(0, 10),
    total: latest.total,
    correct: latest.correct,
    percent,
    grade: examGradeForPercent(percent),
  };
}

function latestTopicAccuracy(attempts) {
  if (!attempts.length) return null;
  const sorted = [...attempts].sort(
    (a, b) =>
      String(b.completedAt || b.createdAt || '').localeCompare(
        String(a.completedAt || a.createdAt || ''),
      ) || String(b.id || '').localeCompare(String(a.id || '')),
  );
  const latest = sorted[0];
  const runKey = latest.runId || latest.completedAt || 'single';
  const inRun = sorted.filter(
    (attempt) => (attempt.runId || attempt.completedAt || 'single') === runKey,
  );
  const total = inRun.length;
  const correct = inRun.filter(pointsCorrect).length;
  return {
    pct: total ? Math.round((correct / total) * 100) : 0,
    total,
    correct,
    at: latest.completedAt || latest.createdAt || '',
  };
}

function subjectForMistake(entry, subject) {
  return (
    entry.subjectId === subject.subjectId ||
    normalizeKey(entry.subjectName) === normalizeKey(subject.fach)
  );
}

function orderedItemsForTopic(topic, topicAttempts, topicMistakes, openMistakes) {
  const openOrder = new Map();
  [...openMistakes]
    .sort(
      (a, b) =>
        String(b.lastWrongAt || '').localeCompare(String(a.lastWrongAt || '')) ||
        (Number(b.wrongCount) || 0) - (Number(a.wrongCount) || 0),
    )
    .forEach((entry, index) => {
      const key = promptKey(entry.prompt);
      if (key && !openOrder.has(key)) openOrder.set(key, index);
    });
  const failedOrder = new Map();
  topicAttempts
    .filter((attempt) => !pointsCorrect(attempt))
    .sort((a, b) =>
      String(b.completedAt || b.createdAt || '').localeCompare(
        String(a.completedAt || a.createdAt || ''),
      ),
    )
    .forEach((attempt) => {
      const key = promptKey(attempt.prompt);
      if (key && !failedOrder.has(key)) failedOrder.set(key, failedOrder.size);
    });
  const stats = new Map();
  for (const attempt of topicAttempts) {
    const key = promptKey(attempt.prompt);
    if (!key) continue;
    if (!stats.has(key)) stats.set(key, { count: 0, lastAt: '', lastCorrect: false });
    const stat = stats.get(key);
    stat.count += 1;
    const at = String(attempt.completedAt || attempt.createdAt || '');
    if (at >= stat.lastAt) {
      stat.lastAt = at;
      stat.lastCorrect = pointsCorrect(attempt);
    }
  }
  const rank = (item) => {
    const key = promptKey(item.frage);
    const mistakeRank = openOrder.has(key) ? openOrder.get(key) : 999;
    const failedRank = failedOrder.has(key) ? failedOrder.get(key) : 999;
    const stat = stats.get(key);
    const bucket = openOrder.has(key) ? 0 : failedRank < 999 ? 1 : !stat ? 2 : 3;
    return {
      bucket,
      mistakeRank,
      failedRank,
      lastAt: stat?.lastAt || '',
      difficulty: DIFFICULTY_ORDER[item.schwierigkeit] ?? 9,
      id: String(item.id),
    };
  };
  return [...topic.items]
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => {
      if (a.rank.bucket !== b.rank.bucket) return a.rank.bucket - b.rank.bucket;
      if (a.rank.mistakeRank !== b.rank.mistakeRank) return a.rank.mistakeRank - b.rank.mistakeRank;
      if (a.rank.failedRank !== b.rank.failedRank) return a.rank.failedRank - b.rank.failedRank;
      if (a.rank.bucket === 2 || a.rank.bucket === 3) {
        if (a.rank.lastAt !== b.rank.lastAt) return a.rank.lastAt.localeCompare(b.rank.lastAt);
        if (a.rank.difficulty !== b.rank.difficulty) return a.rank.difficulty - b.rank.difficulty;
      }
      return a.rank.id.localeCompare(b.rank.id);
    })
    .map((entry) => entry.item);
}

function pickTasks(topic, desired, sessionIndex) {
  const ordered = topic.orderedItems;
  if (!ordered.length) return [];
  const count = Math.min(desired, ordered.length);
  const wrongItems = ordered.filter((item) => {
    const key = promptKey(item.frage);
    return topic.wrongPromptKeys.has(key);
  });
  const wrongSet = new Set(wrongItems.map((item) => item.id));
  const rest = ordered.filter((item) => !wrongSet.has(item.id));
  const out = [];
  if (wrongItems.length) {
    const start = wrongItems.length > count ? (sessionIndex * count) % wrongItems.length : 0;
    for (let i = 0; i < Math.min(count, wrongItems.length); i += 1) {
      out.push(wrongItems[(start + i) % wrongItems.length]);
    }
  }
  let cursor = rest.length ? (sessionIndex * count) % rest.length : 0;
  let guard = 0;
  while (out.length < count && rest.length && guard < rest.length * 2) {
    const item = rest[cursor % rest.length];
    if (!out.includes(item)) out.push(item);
    cursor += 1;
    guard += 1;
  }
  return out;
}

function makeUnit(topic, kind, sessionIndex, due = false) {
  const desired = DAILY_PLAN_SESSION_TASKS[kind] || 2;
  const items = pickTasks(topic, desired, sessionIndex);
  if (!items.length) return null;
  const minutes = items.length * DAILY_PLAN_MINUTES_PER_TASK;
  return {
    topicKey: topic.key,
    subjectKey: topic.subjectKey,
    fach: topic.fach,
    thema: topic.thema,
    kind,
    due: Boolean(due),
    sessionIndex,
    count: items.length,
    minutes,
    items,
    taskIds: items.map((item) => item.id),
  };
}

function entryForUnit(unit) {
  return {
    topicKey: unit.topicKey,
    subjectKey: unit.subjectKey,
    fach: unit.fach,
    thema: unit.thema,
    kind: unit.kind,
    due: unit.due,
    count: unit.count,
    minutes: unit.minutes,
    taskIds: [...unit.taskIds],
  };
}

function sortTopics(list) {
  return [...list].sort(
    (a, b) =>
      b.severity - a.severity ||
      (a.pct ?? 101) - (b.pct ?? 101) ||
      a.order - b.order ||
      a.thema.localeCompare(b.thema, 'de'),
  );
}

/**
 * Builds the complete day-by-day plan. It is deterministic for the same
 * inputs and today key. Nothing is written here; storage helpers live above.
 */
export function buildDailyPlan({
  bank = [],
  today = '',
  settings: rawSettings = null,
  learning = {},
  mistakeBook = null,
} = {}) {
  const todayKey = validDateKey(today);
  const settings = normalizeDailyPlanSettings(rawSettings);
  const base = {
    status: 'setup',
    message: '',
    settings,
    daysLeft: 0,
    examDate: settings.examDate,
    days: [],
    topics: [],
    weakTopics: [],
    strongTopics: [],
    newTopics: [],
    subjectSummaries: [],
    totalTasks: 0,
    totalMinutes: 0,
    dueCount: 0,
    pauseCount: 0,
    nothingLeft: false,
  };
  if (!todayKey) {
    return { ...base, status: 'no-data', message: 'Das heutige Datum fehlt.' };
  }
  if (!settings.examDate) {
    return {
      ...base,
      status: 'setup',
      message: 'Wähle Prüfungsdatum und Fächer. Dann teilt die App deine Themen auf die Tage bis zur Prüfung auf.',
    };
  }
  if (!settings.subjects.length) {
    return { ...base, status: 'incomplete', message: 'Wähle mindestens ein Fach.' };
  }
  if (settings.examDate <= todayKey) {
    return {
      ...base,
      status: 'past',
      message: 'Das Prüfungsdatum muss nach heute liegen. Wähle ein neues Datum.',
    };
  }

  const selectedKeySet = new Set(settings.subjects);
  const selectedSubjects = EXERCISE_SUBJECTS.filter((entry) => selectedKeySet.has(entry.key));
  const allBank = Array.isArray(bank) ? bank : [];
  const pool = allBank.filter(
    (item) =>
      item &&
      selectedKeySet.has(item.fachKey) &&
      item.klasse === settings.klasse,
  );
  if (!pool.length) {
    return {
      ...base,
      status: 'no-data',
      message: 'Für diese Auswahl gibt es keine Aufgaben. Wähle ein anderes Fach oder eine andere Klasse.',
    };
  }

  const learningSafe = learning && typeof learning === 'object' ? learning : {};
  const attempts = (Array.isArray(learningSafe.trainerAttempts)
    ? learningSafe.trainerAttempts
    : []
  ).filter((attempt) => attempt && BANK_SUBJECT_IDS.has(attempt.subjectId));
  const reviews = (Array.isArray(learningSafe.trainerReviews)
    ? learningSafe.trainerReviews
    : []
  ).filter((review) => review && BANK_SUBJECT_IDS.has(review.subjectId));
  const book = normalizeMistakeBook(mistakeBook);
  const mistakeEntries = book.entries.filter((entry) => entry && entry.subjectId !== undefined);

  const lastSimBySubject = new Map();
  const subjectSummaries = selectedSubjects.map((subject) => {
    const lastSim = lastSimulationForSubject(attempts, subject.subjectId);
    if (lastSim) lastSimBySubject.set(subject.key, lastSim);
    return {
      key: subject.key,
      fach: subject.fach,
      subjectId: subject.subjectId,
      lastSim,
      weak: 0,
      strong: 0,
      new: 0,
      due: 0,
    };
  });
  const summaryByKey = new Map(subjectSummaries.map((entry) => [entry.key, entry]));

  const doneCountsByTopic = new Map();
  for (const doneEntry of Object.values(settings.done)) {
    for (const entry of doneEntry.entries || []) {
      if (!entry?.subjectKey || !entry?.thema) continue;
      const key = `${entry.subjectKey}|${normalizeKey(entry.thema)}`;
      if (!doneCountsByTopic.has(key)) {
        doneCountsByTopic.set(key, { weak: 0, new: 0, review: 0 });
      }
      const counts = doneCountsByTopic.get(key);
      const kind = ['weak', 'new', 'review'].includes(entry.kind) ? entry.kind : 'review';
      counts[kind] += 1;
    }
  }

  const topicMap = new Map();
  for (const item of pool) {
    const topicKey = normalizeKey(item.thema);
    const key = `${item.fachKey}|${topicKey}`;
    if (!topicMap.has(key)) {
      const subject = SUBJECT_BY_KEY.get(item.fachKey);
      topicMap.set(key, {
        key,
        topicKey,
        subjectKey: item.fachKey,
        subjectId: subject.subjectId,
        fach: subject.fach,
        thema: item.thema,
        items: [],
        order: topicMap.size,
      });
    }
    topicMap.get(key).items.push(item);
  }

  const topics = [...topicMap.values()].map((topic) => {
    const topicAttempts = attempts.filter(
      (attempt) =>
        attempt.subjectId === topic.subjectId &&
        normalizeKey(attempt.topic) === topic.topicKey,
    );
    const review = reviews.find(
      (entry) =>
        entry.subjectId === topic.subjectId &&
        normalizeKey(entry.topic) === topic.topicKey,
    );
    const accuracy = latestTopicAccuracy(topicAttempts);
    const reviewPct =
      review && Number.isFinite(Number(review.lastPct)) ? Number(review.lastPct) : null;
    const pct = accuracy ? accuracy.pct : reviewPct;
    const topicMistakes = mistakeEntries.filter(
      (entry) =>
        subjectForMistake(entry, SUBJECT_BY_KEY.get(topic.subjectKey)) &&
        normalizeKey(entry.topic) === topic.topicKey,
    );
    const openMistakes = topicMistakes.filter(
      (entry) => !entry.settled && (Number(entry.correctStreak) || 0) < 2,
    );
    const dueMistakes = topicMistakes.filter(
      (entry) =>
        entry.nextReviewOn &&
        entry.nextReviewOn <= todayKey &&
        !entry.reviewMastered,
    );
    const dueReview = Boolean(
      review?.nextDueDate && review.nextDueDate <= todayKey,
    );
    const weak = Boolean(
      (pct !== null && pct < EXAM_STRONG_PCT) ||
        openMistakes.length > 0 ||
        (reviewPct !== null && reviewPct < EXAM_STRONG_PCT),
    );
    const isNew = Boolean(
      !weak &&
        accuracy === null &&
        reviewPct === null &&
        topicAttempts.length === 0 &&
        topicMistakes.length === 0 &&
        !review,
    );
    const status = weak ? 'weak' : isNew ? 'new' : 'strong';
    const due = dueReview || dueMistakes.length > 0;
    const lastSim = lastSimBySubject.get(topic.subjectKey) || null;
    const simGrade = lastSim?.grade || 0;
    let severity = 0;
    if (status === 'weak') {
      severity = 100 - (pct ?? 50);
      if (dueReview) severity += 25;
      if (dueMistakes.length) severity += 15;
      severity += Math.min(3, openMistakes.length) * 12;
      severity += Math.min(5, topicAttempts.filter((attempt) => !pointsCorrect(attempt)).length) * 4;
      if (simGrade >= 4) severity += 10;
      if (simGrade >= 5) severity += 15;
    } else if (status === 'new') {
      severity = 40 + (simGrade >= 4 ? 10 : 0) + (simGrade >= 5 ? 10 : 0);
    } else {
      severity = (due ? 70 : 0) + (simGrade >= 5 ? 10 : 0);
    }
    let sessions = 1;
    if (status === 'weak') {
      sessions = DAILY_PLAN_WEAK_BASE_SESSIONS;
      if ((pct !== null && pct < 50) || due || openMistakes.length > 0 || simGrade >= 5) {
        sessions = DAILY_PLAN_WEAK_MAX_SESSIONS;
      }
    }
    const doneCounts = doneCountsByTopic.get(topic.key) || { weak: 0, new: 0, review: 0 };
    const wrongPromptKeys = new Set();
    for (const entry of openMistakes) {
      const key = promptKey(entry.prompt);
      if (key) wrongPromptKeys.add(key);
    }
    for (const entry of topicMistakes) {
      const key = promptKey(entry.prompt);
      if (key) wrongPromptKeys.add(key);
    }
    for (const attempt of topicAttempts) {
      if (pointsCorrect(attempt)) continue;
      const key = promptKey(attempt.prompt);
      if (key) wrongPromptKeys.add(key);
    }
    const enriched = {
      ...topic,
      attempts: topicAttempts,
      review,
      accuracy,
      pct,
      openMistakes,
      dueMistakes,
      dueReview,
      due,
      weak,
      status,
      count: 0,
      sessions,
      doneWeak: doneCounts.weak,
      doneNew: doneCounts.new,
      doneReview: doneCounts.review,
      severity,
      wrongPromptKeys,
      orderedItems: [],
    };
    enriched.orderedItems = orderedItemsForTopic(
      enriched,
      topicAttempts,
      topicMistakes,
      openMistakes,
    );
    const summary = summaryByKey.get(enriched.subjectKey);
    if (summary) {
      summary[enriched.status === 'weak' ? 'weak' : enriched.status === 'strong' ? 'strong' : 'new'] += 1;
      if (enriched.due) summary.due += 1;
    }
    return enriched;
  });

  const weakTopics = sortTopics(topics.filter((topic) => topic.status === 'weak'));
  const newTopics = sortTopics(topics.filter((topic) => topic.status === 'new'));
  const strongTopics = sortTopics(topics.filter((topic) => topic.status === 'strong'));
  const dueStrong = strongTopics.filter((topic) => topic.due);
  const laterStrong = strongTopics.filter((topic) => !topic.due);
  const dueCount = topics.filter((topic) => topic.due).length;

  const weakUnits = [];
  const dueStrongUnits = [];
  const newUnits = [];
  const laterStrongUnits = [];
  for (let pass = 0; pass < DAILY_PLAN_WEAK_MAX_SESSIONS; pass += 1) {
    for (const topic of weakTopics) {
      if (topic.sessions <= pass || topic.doneWeak > pass) continue;
      const unit = makeUnit(topic, 'weak', pass, topic.due);
      if (unit) weakUnits.push({ ...unit, pass });
    }
  }
  for (const topic of dueStrong) {
    // A due repetition is never suppressed by a completed day: the review
    // data still marks it as open, so it must stay visible in the plan.
    const unit = makeUnit(topic, 'review', 0, true);
    if (unit) dueStrongUnits.push({ ...unit, pass: 0 });
  }
  for (const topic of newTopics) {
    if (topic.doneNew > 0) continue;
    const unit = makeUnit(topic, 'new', 0, topic.due);
    if (unit) newUnits.push({ ...unit, pass: 0 });
  }
  for (const topic of laterStrong) {
    if (topic.doneReview > 0) continue;
    const unit = makeUnit(topic, 'review', 0, false);
    if (unit) laterStrongUnits.push({ ...unit, pass: 0 });
  }

  if (!weakUnits.length && !dueStrongUnits.length && !newUnits.length) {
    return {
      ...base,
      status: 'nothing-left',
      nothingLeft: true,
      message:
        'Für deine Prüfung ist gerade nichts offen. Alle Themen sitzen. Du musst heute nichts tun.',
      topics,
      weakTopics,
      strongTopics,
      newTopics,
      subjectSummaries,
      dueCount,
    };
  }

  const queue = [
    ...weakUnits.filter((unit) => unit.pass === 0),
    ...weakUnits.filter((unit) => unit.pass === 1),
    ...newUnits,
    ...weakUnits.filter((unit) => unit.pass >= 2),
    ...dueStrongUnits,
    ...laterStrongUnits,
  ].filter(Boolean);

  const daysLeft = dayDiff(settings.examDate, todayKey);
  const dates = [];
  for (let index = 0; index < daysLeft; index += 1) {
    dates.push(addDays(todayKey, index));
  }
  const finalDate = dates[dates.length - 1];
  const remaining = [...queue];
  const dayByDate = new Map();

  function addUnitToDay(day, unit) {
    const entry = entryForUnit(unit);
    day.entries.push(entry);
    day.tasks.push(...unit.items);
    day.taskIds.push(...unit.taskIds);
    day.minutes += unit.minutes;
    day.usedTopics.add(unit.topicKey);
  }

  function finishOpenDay(day) {
    if (day.entries.length === 0) {
      day.status = 'pause';
      day.pause = true;
      day.pauseLabel = day.isFinal ? 'Pause vor der Prüfung' : 'Pause';
    }
    delete day.usedTopics;
  }

  function makeOpenDay(date) {
    return {
      date,
      status: 'open',
      isToday: date === todayKey,
      isFinal: date === finalDate,
      reviewOnly: date === finalDate,
      pause: false,
      forcedPause: false,
      pauseLabel: '',
      entries: [],
      tasks: [],
      taskIds: [],
      minutes: 0,
      usedTopics: new Set(),
    };
  }

  const regularDays = [];
  let finalDay = null;
  dates.forEach((date, index) => {
    const doneEntry = settings.done[date];
    if (doneEntry) {
      dayByDate.set(date, {
        date,
        status: 'done',
        isToday: date === todayKey,
        isFinal: date === finalDate,
        reviewOnly: false,
        pause: false,
        forcedPause: false,
        pauseLabel: '',
        entries: doneEntry.entries.map((entry) => ({
          ...entry,
          topicKey: `${entry.subjectKey}|${normalizeKey(entry.thema)}`,
          taskIds: [],
        })),
        tasks: [],
        taskIds: [],
        minutes: doneEntry.entries.reduce((sum, entry) => sum + entry.minutes, 0),
        doneInfo: doneEntry,
      });
      return;
    }
    const forcedPause =
      dates.length >= 4 && index % 4 === 3 && date !== finalDate;
    if (forcedPause) {
      dayByDate.set(date, {
        date,
        status: 'pause',
        isToday: date === todayKey,
        isFinal: false,
        reviewOnly: false,
        pause: true,
        forcedPause: true,
        pauseLabel: 'Pause',
        entries: [],
        tasks: [],
        taskIds: [],
        minutes: 0,
      });
      return;
    }
    if (date === finalDate) {
      finalDay = makeOpenDay(date);
      return;
    }
    regularDays.push({ date, day: makeOpenDay(date) });
  });

  // Keep a small review block for the day before the exam: no new topics on
  // that day, only weak/review units from the end of the queue.
  const finalUnits = [];
  if (finalDay) {
    let reservedTasks = 0;
    for (let index = remaining.length - 1; index >= 0; index -= 1) {
      const unit = remaining[index];
      if (!unit || unit.kind === 'new') continue;
      if (finalUnits.length >= 3) break;
      if (finalUnits.some((entry) => entry.topicKey === unit.topicKey)) continue;
      if (reservedTasks + unit.count > DAILY_PLAN_MAX_TASKS) continue;
      finalUnits.unshift(unit);
      reservedTasks += unit.count;
      remaining.splice(index, 1);
    }
  }

  // Spread the work over all regular days instead of filling the first days
  // completely. Weak topics stay first; strong review lands on later days.
  const unitsToPlace = [...remaining];
  remaining.length = 0;
  let minimumDay = 0;
  unitsToPlace.forEach((unit, unitIndex) => {
    if (regularDays.length === 0) {
      remaining.push(unit);
      return;
    }
    const preferred = Math.floor(
      (unitIndex * regularDays.length) / unitsToPlace.length,
    );
    const start = Math.max(minimumDay, preferred);
    let placed = false;
    for (let dayIndex = start; dayIndex < regularDays.length; dayIndex += 1) {
      const day = regularDays[dayIndex].day;
      if (day.tasks.length + unit.count > DAILY_PLAN_MAX_TASKS) continue;
      if (day.usedTopics.has(unit.topicKey)) continue;
      addUnitToDay(day, unit);
      minimumDay = dayIndex;
      placed = true;
      break;
    }
    if (!placed) remaining.push(unit);
  });
  regularDays.forEach((entry) => {
    finishOpenDay(entry.day);
    dayByDate.set(entry.date, entry.day);
  });

  if (finalDay) {
    for (const unit of finalUnits) addUnitToDay(finalDay, unit);
    while (finalDay.tasks.length < DAILY_PLAN_MAX_TASKS) {
      const room = DAILY_PLAN_MAX_TASKS - finalDay.tasks.length;
      const fitIndex = remaining.findIndex(
        (unit) =>
          unit.kind !== 'new' &&
          !finalDay.usedTopics.has(unit.topicKey) &&
          unit.count <= room,
      );
      if (fitIndex < 0) break;
      const [unit] = remaining.splice(fitIndex, 1);
      addUnitToDay(finalDay, unit);
    }
    finishOpenDay(finalDay);
    dayByDate.set(finalDate, finalDay);
  }

  const days = dates.map((date) => dayByDate.get(date));
  const openDays = days.filter((day) => day.status === 'open');
  const totalTasks = openDays.reduce((sum, day) => sum + day.tasks.length, 0);
  const totalMinutes = openDays.reduce((sum, day) => sum + day.minutes, 0);
  const pauseCount = days.filter((day) => day.status === 'pause').length;
  const unplannedTasks = remaining.reduce((sum, unit) => sum + unit.count, 0);
  const unplannedTopics = new Set(remaining.map((unit) => unit.topicKey)).size;

  return {
    ...base,
    status: 'ok',
    message: '',
    daysLeft,
    days,
    topics,
    weakTopics,
    strongTopics,
    newTopics,
    subjectSummaries,
    totalTasks,
    totalMinutes,
    dueCount,
    pauseCount,
    queueLeft: remaining.length,
    unplannedTasks,
    unplannedTopics,
  };
}
