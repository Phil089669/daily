/**
 * Runde 35: „Fortschritt“ – ehrliche Auswertung des Lernstands.
 *
 * Pure helpers only: no React, no DOM, no AI, no network.
 *
 * Sources:
 * - learning.trainerAttempts: flat, graded task records from the exercise bank
 *   (Übungsbestand), the exam simulation (Prüfungssimulation), the daily study
 *   plan (Lernplan) and the Prüfungstrainer.
 * - learning.gradeHistory / learning.mockAttempts: graded simulation or mock
 *   exam attempts for custom subjects (older raw attempts only when no history
 *   entry exists for the same attempt).
 *
 * Built-in bank results carry ids such as "bank-mathematik". They are matched
 * to the student's own subject by name (Mathematik/Mathe, Deutsch, Englisch,
 * Physik, Biologie, Geschichte), so they appear in that subject's progress
 * without changing stored data.
 *
 * Honesty rules:
 * - Only answered tasks count. An empty task is not an attempt.
 * - A task counts once, even when the same result was saved through two paths
 *   (same record id, same task in one run, or same task at the same moment).
 * - Minutes count once per real run, also when one mixed exercise round is
 *   stored as separate runs per subject (same base run id). Subject minutes
 *   are shares of the same total, never a second helping of the run.
 * - Fewer than three attempts: no percentage, no trend, no readiness word –
 *   only the plain sentence "noch zu wenige Aufgaben für eine Aussage".
 * - Readiness is a word (sitzt / fast / noch üben), never a percentage.
 * - Trend compares the latest two attempts with the attempts before them.
 */
import {
  addDays,
  dayDiff,
  formatShortDate,
  fromDateKey,
  toDateKey,
} from '../../src/lib/dates.js';
import { normalizeGradeHistory } from '../../src/lib/grades.js';
import { EXERCISE_SUBJECTS } from './uebungen.js';

export const PROGRESS_MIN_ATTEMPTS = 3;
export const PROGRESS_TREND_STEP = 10;
export const PROGRESS_SITZT_PCT = 80;
export const PROGRESS_FAST_PCT = 60;
export const PROGRESS_HISTORY_WEEKS = 6;
export const PROGRESS_TOO_LITTLE = 'noch zu wenige Aufgaben für eine Aussage';

export const PROGRESS_TREND_LABELS = Object.freeze({
  besser: 'besser',
  gleich: 'gleich',
  schlechter: 'schlechter',
  none: 'noch kein Trend',
});

export const PROGRESS_READINESS_LABELS = Object.freeze({
  sitzt: 'sitzt',
  fast: 'fast',
  noch_ueben: 'noch üben',
  too_little: PROGRESS_TOO_LITTLE,
});

export const PROGRESS_SOURCE_LABELS = Object.freeze({
  bank: 'Übungsbestand',
  simulation: 'Prüfungssimulation',
  plan: 'Lernplan',
  trainer: 'Prüfungstrainer',
  mock: 'Probeklausur',
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SUBJECT_ALIASES = {
  mathematik: ['mathematik', 'mathe', 'math'],
  deutsch: ['deutsch', 'german'],
  englisch: ['englisch', 'english'],
  physik: ['physik', 'physics'],
  biologie: ['biologie', 'biology'],
  geschichte: ['geschichte', 'history'],
};

const BANK_BY_ID = new Map();
const BANK_BY_NAME = new Map();
for (const entry of EXERCISE_SUBJECTS) {
  const bank = {
    key: entry.key,
    fach: entry.fach,
    subjectId: entry.subjectId,
    names: SUBJECT_ALIASES[entry.key] || [entry.key, entry.fach],
  };
  BANK_BY_ID.set(entry.subjectId, bank);
  for (const name of bank.names) BANK_BY_NAME.set(normalizeName(name), bank);
}

function cleanText(value, max = 200) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normalizeKey(value) {
  return cleanText(value, 200).toLowerCase();
}

function normalizeName(value) {
  return normalizeKey(value).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function promptKeyOf(value) {
  return normalizeKey(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function validDateKey(value) {
  return DATE_RE.test(String(value || '')) ? String(value) : '';
}

function dateKeyOf(value) {
  if (!value) return '';
  const raw = String(value);
  if (DATE_RE.test(raw)) return raw;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return toDateKey(date);
}

function validIso(value) {
  if (!value) return '';
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

function timeOf(task) {
  const parsed = Date.parse(task?.completedAt || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampNumber(value, min, max, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function roundPct(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function bankFor({ subjectId = '', subjectName = '', fach = '' } = {}) {
  return (
    BANK_BY_ID.get(cleanText(subjectId, 80)) ||
    BANK_BY_NAME.get(normalizeName(subjectName)) ||
    BANK_BY_NAME.get(normalizeName(fach)) ||
    null
  );
}

function bankKeyForSubjectName(name) {
  return BANK_BY_NAME.get(normalizeName(name))?.key || '';
}

function customSubjectsOf(raw) {
  const list = [];
  const seen = new Set();
  for (const item of Array.isArray(raw?.subjects) ? raw.subjects : []) {
    if (!item || typeof item !== 'object') continue;
    const id = cleanText(item.id, 80);
    const name = cleanText(item.name, 60);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    list.push({
      id,
      name,
      color: typeof item.color === 'string' && item.color ? item.color : 'blue',
      icon: typeof item.icon === 'string' && item.icon ? item.icon : 'book',
    });
  }
  return list;
}

function makeOwnerResolver(customSubjects) {
  const byId = new Map(customSubjects.map((subject) => [subject.id, subject]));
  const byName = new Map();
  for (const subject of customSubjects) {
    const nameKey = normalizeName(subject.name);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, subject);
  }
  return function resolve({ subjectId = '', subjectName = '', fach = '' } = {}) {
    const id = cleanText(subjectId, 80);
    if (id && byId.has(id)) return { owner: byId.get(id), bank: bankFor({ subjectId: id }) };
    const named = cleanText(subjectName, 80);
    if (named && byName.has(normalizeName(named))) {
      return { owner: byName.get(normalizeName(named)), bank: bankFor({ subjectName: named }) };
    }
    const bank = bankFor({ subjectId: id, subjectName: named, fach });
    if (bank) {
      const match =
        customSubjects.find((subject) => bankKeyForSubjectName(subject.name) === bank.key) || null;
      if (match) return { owner: match, bank };
    }
    return { owner: null, bank };
  };
}

function sourceOf(record = {}, kind = '') {
  const runId = cleanText(record.runId || record.id || '', 120);
  const title = cleanText(record.title || '', 120);
  if (kind === 'mock') {
    return /^Prüfungssimulation\b/i.test(title) ? 'simulation' : 'mock';
  }
  if (/^exam[-_]/i.test(runId) || /^Prüfungssimulation\b/i.test(title)) return 'simulation';
  if (/^plan[-_]/i.test(runId)) return 'plan';
  if (/^bank[-_]/i.test(runId) || /^Übungsbestand\b/i.test(title)) return 'bank';
  return 'trainer';
}

function weekStartOf(dateKey) {
  const date = fromDateKey(dateKey);
  const offset = (date.getDay() + 6) % 7;
  return addDays(dateKey, -offset);
}

function weekRangeLabel(start, end) {
  const startDate = fromDateKey(start);
  const endDate = fromDateKey(end);
  if (
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth()
  ) {
    return `${startDate.getDate()}.–${formatShortDate(end)}`;
  }
  return `${formatShortDate(start)}–${formatShortDate(end)}`;
}

export function progressReviewLabel(review, today) {
  const todayKey = validDateKey(today) || toDateKey(new Date());
  if (!review || typeof review !== 'object') {
    return {
      exists: false,
      dueDate: '',
      status: 'none',
      label: 'Noch keine Wiederholung geplant',
      dateLabel: '',
    };
  }
  const dueDate = validDateKey(review.nextDueDate);
  if (!dueDate) {
    return { exists: true, dueDate: '', status: 'open', label: 'Termin offen', dateLabel: '' };
  }
  const diff = dayDiff(dueDate, todayKey);
  const dateLabel = formatShortDate(dueDate);
  if (diff < 0) {
    const days = Math.abs(diff);
    return {
      exists: true,
      dueDate,
      status: 'overdue',
      label: `Seit ${days} ${days === 1 ? 'Tag' : 'Tagen'} fällig (${dateLabel})`,
      dateLabel,
    };
  }
  if (diff === 0) {
    return {
      exists: true,
      dueDate,
      status: 'today',
      label: `Heute fällig (${dateLabel})`,
      dateLabel,
    };
  }
  if (diff === 1) {
    return {
      exists: true,
      dueDate,
      status: 'tomorrow',
      label: `Morgen fällig (${dateLabel})`,
      dateLabel,
    };
  }
  return {
    exists: true,
    dueDate,
    status: 'upcoming',
    label: `In ${diff} Tagen fällig (${dateLabel})`,
    dateLabel,
  };
}

function topicStats({ key, title, tasks, review, today }) {
  const chrono = [...tasks].sort((a, b) => timeOf(a) - timeOf(b) || a.order - b.order);
  const attempts = chrono.length;
  const correct = chrono.filter((task) => task.correct).length;
  const tooLittle = attempts < PROGRESS_MIN_ATTEMPTS;
  const correctPct = tooLittle ? null : roundPct((correct / attempts) * 100);

  let trend = 'none';
  let trendDetail = '';
  let recentCorrect = 0;
  let recentAttempts = 0;
  if (!tooLittle) {
    const recent = chrono.slice(-2);
    const earlier = chrono.slice(0, -2);
    recentAttempts = recent.length;
    recentCorrect = recent.filter((task) => task.correct).length;
    const earlierCorrect = earlier.filter((task) => task.correct).length;
    const recentPct = roundPct((recentCorrect / Math.max(1, recent.length)) * 100);
    const earlierPct = roundPct((earlierCorrect / Math.max(1, earlier.length)) * 100);
    const diff = recentPct - earlierPct;
    trend = diff >= PROGRESS_TREND_STEP ? 'besser' : diff <= -PROGRESS_TREND_STEP ? 'schlechter' : 'gleich';
    trendDetail = `Zuletzt ${recentCorrect} von ${recent.length} richtig, davor ${earlierCorrect} von ${earlier.length}`;
  }

  let readiness = 'too_little';
  if (!tooLittle) {
    // Decide on the real ratio, not on the rounded display value (119 of 200
    // is 59.5 % and stays "noch üben", even though 60 % is displayed).
    const rawPct = (correct / attempts) * 100;
    readiness =
      rawPct >= PROGRESS_SITZT_PCT
        ? 'sitzt'
        : rawPct >= PROGRESS_FAST_PCT
          ? 'fast'
          : 'noch_ueben';
  }
  const reviewInfo = progressReviewLabel(review, today);
  const sourceKeys = [...new Set(chrono.map((task) => task.source))];

  return {
    key,
    title,
    attempts,
    correct,
    correctPct,
    barWidth: correctPct ?? 0,
    tooLittle,
    trend,
    trendLabel: PROGRESS_TREND_LABELS[trend],
    trendDetail,
    recentCorrect,
    recentAttempts,
    readiness,
    readinessLabel: PROGRESS_READINESS_LABELS[readiness],
    review: reviewInfo,
    reviewLabel: reviewInfo.label,
    sources: sourceKeys,
    sourceLabels: sourceKeys.map((source) => PROGRESS_SOURCE_LABELS[source] || source),
    lastAttemptAt: chrono.length ? chrono[chrono.length - 1].completedAt : '',
  };
}

function ownerStats({ owner, key, tasks, minutes, reviews, topicSeeds, today }) {
  const topicMap = new Map();
  const ensureTopic = (rawTitle) => {
    const title = cleanText(rawTitle, 80) || 'Allgemein';
    const topicKey = normalizeKey(title) || 'allgemein';
    if (!topicMap.has(topicKey)) topicMap.set(topicKey, { key: topicKey, title, tasks: [] });
    return topicMap.get(topicKey);
  };

  for (const seed of topicSeeds || []) {
    if (seed && typeof seed === 'object') ensureTopic(seed.title);
  }
  for (const review of reviews || []) {
    if (review && typeof review === 'object') ensureTopic(review.topic);
  }
  for (const task of tasks) ensureTopic(task.topic).tasks.push(task);

  const reviewMap = new Map();
  for (const review of reviews || []) {
    if (!review || typeof review !== 'object') continue;
    const topicKey = normalizeKey(review.topic);
    if (!topicKey) continue;
    const existing = reviewMap.get(topicKey);
    const stamp = String(review.updatedAt || review.lastAttemptAt || '');
    const existingStamp = String(existing?.updatedAt || existing?.lastAttemptAt || '');
    if (!existing || stamp >= existingStamp) reviewMap.set(topicKey, review);
  }

  const topics = [...topicMap.values()]
    .map((entry) =>
      topicStats({
        key: entry.key,
        title: entry.title,
        tasks: entry.tasks,
        review: reviewMap.get(entry.key) || null,
        today,
      }),
    )
    .sort((a, b) => a.title.localeCompare(b.title, 'de'));

  const attempts = topics.reduce((sum, topic) => sum + topic.attempts, 0);
  const correct = topics.reduce((sum, topic) => sum + topic.correct, 0);
  const tooLittle = attempts < PROGRESS_MIN_ATTEMPTS;
  const correctPct = tooLittle ? null : roundPct((correct / Math.max(1, attempts)) * 100);
  const sourceKeys = [...new Set(topics.flatMap((topic) => topic.sources))];
  return {
    key,
    id: owner?.id || '',
    name: owner?.name || '',
    subject: owner || null,
    owner,
    attempts,
    correct,
    correctPct,
    barWidth: correctPct ?? 0,
    tooLittle,
    minutes,
    topics,
    sources: sourceKeys,
    sourceLabels: sourceKeys.map((source) => PROGRESS_SOURCE_LABELS[source] || source),
    hasData: attempts > 0,
  };
}

/**
 * Builds the complete progress report for the Fortschritt view.
 * Returns weekly values, the last weeks, one row per own subject with its
 * topics, and unmapped bank results (when no matching subject exists yet).
 */
export function buildProgressReport({ learning, today, weekCount = PROGRESS_HISTORY_WEEKS } = {}) {
  const raw = learning && typeof learning === 'object' && !Array.isArray(learning) ? learning : {};
  const todayKey = validDateKey(today) || toDateKey(new Date());
  const customSubjects = customSubjectsOf(raw);
  const resolve = makeOwnerResolver(customSubjects);

  const tasks = [];
  const seenIds = new Set();
  const seenRunPrompts = new Set();
  const seenMoments = new Set();
  const unmappedLabels = new Map();

  const makeOwnerKey = (owner, bank, rawSubjectId, rawSubjectName) => {
    if (owner) return { ownerKey: `custom:${owner.id}`, unmapped: null };
    const groupKey = bank?.subjectId || cleanText(rawSubjectId, 80) || normalizeName(rawSubjectName) || 'ohne-fach';
    const groupName = bank?.fach || cleanText(rawSubjectName, 80) || 'Ohne Fach';
    if (!unmappedLabels.has(groupKey)) {
      unmappedLabels.set(groupKey, { name: groupName, bank });
    }
    return { ownerKey: `unmapped:${groupKey}`, unmapped: { key: groupKey, name: groupName, bank } };
  };

  const pushTask = (candidate) => {
    if (!candidate || candidate.empty === true) return false;
    const total = Number(candidate.points);
    const rawEarned = Number(candidate.earnedPoints);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(rawEarned)) return false;
    const earned = Math.min(total, Math.max(0, rawEarned));
    const completedAt = validIso(candidate.completedAt);
    const dateKey = dateKeyOf(completedAt || candidate.completedAt);
    const subjectId = cleanText(candidate.subjectId, 80);
    const subjectName = cleanText(candidate.subjectName, 80);
    const resolved = resolve({ subjectId, subjectName });
    const { ownerKey, unmapped } = makeOwnerKey(resolved.owner, resolved.bank, subjectId, subjectName);
    const topic = cleanText(candidate.topic, 80) || 'Allgemein';
    const topicKey = normalizeKey(topic) || 'allgemein';
    const prompt = cleanText(candidate.prompt, 600) || topic;
    const promptKey = promptKeyOf(prompt) || topicKey;
    const recordId = cleanText(candidate.recordId, 160);
    const runId = cleanText(candidate.runId, 160);
    const idKey = recordId ? `id:${recordId}` : '';
    const runKey = runId ? `run:${runId}|${promptKey}` : '';
    const momentKey = completedAt
      ? `moment:${ownerKey}|${topicKey}|${promptKey}|${completedAt}`
      : '';
    if (
      (idKey && seenIds.has(idKey)) ||
      (runKey && seenRunPrompts.has(runKey)) ||
      (momentKey && seenMoments.has(momentKey))
    ) {
      return false;
    }
    if (idKey) seenIds.add(idKey);
    if (runKey) seenRunPrompts.add(runKey);
    if (momentKey) seenMoments.add(momentKey);

    const duration = clampNumber(candidate.durationMinutes, 0, 300, 0);
    const seconds = clampNumber(candidate.timeUsedSeconds, 0, 12 * 3600, 0);
    tasks.push({
      order: tasks.length,
      recordId,
      runId: runId || (recordId ? `record:${recordId}` : ''),
      ownerKey,
      unmapped,
      owner: resolved.owner,
      source: candidate.source || 'trainer',
      originPath: candidate.originPath || 'trainerAttempts',
      topic,
      topicKey,
      prompt,
      promptKey,
      earned,
      total,
      correct: earned >= total - 0.001,
      completedAt: completedAt || cleanText(candidate.completedAt, 40),
      dateKey,
      durationMinutes: duration,
      timeUsedSeconds: seconds,
    });
    return true;
  };

  // 1. Flat graded trainer records (exercise bank, exam simulation, daily plan,
  //    Prüfungstrainer). These are the main source for all three practice paths.
  const rawTrainerAttempts = Array.isArray(raw.trainerAttempts) ? raw.trainerAttempts : [];
  for (const record of rawTrainerAttempts) {
    if (!record || typeof record !== 'object') continue;
    pushTask({
      recordId: record.id,
      runId: record.runId || record.id,
      originPath: 'trainerAttempts',
      source: sourceOf(record),
      subjectId: record.subjectId,
      subjectName: record.subjectName,
      topic: record.topic,
      prompt: record.prompt,
      points: record.points,
      earnedPoints: record.earnedPoints,
      empty: record.empty === true,
      completedAt: record.completedAt || record.createdAt,
      durationMinutes: record.durationMinutes,
      timeUsedSeconds: record.timeUsedSeconds,
    });
  }

  // 2. Canonical grade history for mock/simulation attempts of own subjects.
  const history = normalizeGradeHistory(Array.isArray(raw.gradeHistory) ? raw.gradeHistory : []);
  const rawMockAttempts = Array.isArray(raw.mockAttempts) ? raw.mockAttempts : [];
  const rawMockById = new Map(
    rawMockAttempts
      .filter((attempt) => attempt && typeof attempt === 'object' && attempt.id)
      .map((attempt) => [String(attempt.id), attempt]),
  );
  const historyMockKeys = new Set();
  for (const entry of history) {
    if (!entry || entry.kind !== 'mock') continue;
    historyMockKeys.add(`mock:${entry.attemptId}`);
    if (entry.empty) continue;
    const sourceAttempt = rawMockById.get(String(entry.attemptId)) || null;
    const tasksRaw = Array.isArray(entry.tasks) ? entry.tasks : [];
    tasksRaw.forEach((task, index) => {
      if (!task || typeof task !== 'object') return;
      pushTask({
        recordId: `history:mock:${entry.attemptId}:${task.id || index}`,
        runId: `mock:${entry.attemptId}`,
        originPath: 'gradeHistory',
        source: sourceOf({ title: entry.title }, 'mock'),
        subjectId: entry.subjectId,
        subjectName: sourceAttempt?.subjectName || '',
        topic: task.topic,
        prompt: task.prompt || `Aufgabe ${index + 1}`,
        points: task.totalPoints ?? task.maxPoints,
        earnedPoints: task.earnedPoints,
        empty: task.empty === true,
        completedAt: entry.completedAt,
        durationMinutes: sourceAttempt?.durationMinutes ?? 0,
        timeUsedSeconds: 0,
      });
    });
  }

  // 3. Older raw mock/simulation attempts without a history entry.
  const seenRawMocks = new Set();
  for (const attempt of rawMockAttempts) {
    if (!attempt || typeof attempt !== 'object') continue;
    const attemptId = cleanText(attempt.id, 120);
    if (attemptId) {
      if (historyMockKeys.has(`mock:${attemptId}`) || seenRawMocks.has(attemptId)) continue;
      seenRawMocks.add(attemptId);
    }
    const tasksRaw = Array.isArray(attempt.tasks) ? attempt.tasks : [];
    tasksRaw.forEach((task, index) => {
      if (!task || typeof task !== 'object') return;
      pushTask({
        recordId: `mock:${attemptId || 'raw'}:${task.id || index}`,
        runId: `mock:${attemptId || `raw-${tasks.length}`}`,
        originPath: 'mockAttempts',
        source: sourceOf({ title: attempt.title }, 'mock'),
        subjectId: attempt.subjectId,
        subjectName: attempt.subjectName,
        topic: task.topic,
        prompt: task.prompt || `Aufgabe ${index + 1}`,
        points: task.points ?? task.maxPoints,
        earnedPoints: task.earnedPoints,
        empty: task.empty === true,
        completedAt: attempt.completedAt || attempt.createdAt,
        durationMinutes: attempt.durationMinutes,
        timeUsedSeconds: 0,
      });
    });
  }

  // Minutes are counted once per real run, never per task and never per subject.
  // A mixed exercise round is stored as one run per subject with the same base
  // run id (e.g. "bank-abc-mathematik", "bank-abc-deutsch"); all of them are one
  // real round and count once. Measured seconds win; otherwise the stored
  // duration of the run wins. Owner minutes are shares of the same total.
  const RUN_SUBJECT_SUFFIX = /-(mathematik|deutsch|englisch|physik|biologie|geschichte)$/i;
  const groups = new Map();
  for (const task of tasks) {
    const runKey = String(task.runId || task.recordId || task.dateKey || '').replace(RUN_SUBJECT_SUFFIX, '');
    const groupKey = `${task.originPath}|${runKey}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        owners: new Map(),
        dateKey: task.dateKey,
        seconds: 0,
        maxDuration: 0,
        minutes: 0,
      });
    }
    const group = groups.get(groupKey);
    group.owners.set(task.ownerKey, (group.owners.get(task.ownerKey) || 0) + 1);
    group.seconds += task.timeUsedSeconds;
    group.maxDuration = Math.max(group.maxDuration, task.durationMinutes);
    if (task.dateKey && task.dateKey > group.dateKey) group.dateKey = task.dateKey;
  }
  for (const group of groups.values()) {
    if (group.seconds > 0) {
      group.minutes = Math.max(1, Math.round(group.seconds / 60));
    } else if (group.maxDuration > 0) {
      group.minutes = Math.round(group.maxDuration);
    }
  }
  const apportionMinutes = (minutes, owners) => {
    const entries = [...owners.entries()];
    const totalTasks = entries.reduce((sum, [, count]) => sum + count, 0);
    if (!(minutes > 0) || totalTasks <= 0) return entries.map(([ownerKey]) => [ownerKey, 0]);
    const shares = entries.map(([ownerKey, count]) => {
      const exact = (minutes * count) / totalTasks;
      return { ownerKey, count, base: Math.floor(exact), rest: exact - Math.floor(exact) };
    });
    let left = minutes - shares.reduce((sum, share) => sum + share.base, 0);
    const ranked = [...shares].sort((a, b) => b.rest - a.rest || a.ownerKey.localeCompare(b.ownerKey));
    for (const share of ranked) {
      if (left <= 0) break;
      share.base += 1;
      left -= 1;
    }
    return shares.map((share) => [share.ownerKey, share.base]);
  };

  // Weekly values: Monday to Sunday, last weeks including the current one.
  const currentWeekStart = weekStartOf(todayKey);
  const countWeeks = Math.max(1, Math.min(12, Math.round(Number(weekCount) || PROGRESS_HISTORY_WEEKS)));
  const historyWeeks = [];
  for (let index = countWeeks - 1; index >= 0; index -= 1) {
    const start = addDays(currentWeekStart, -7 * index);
    const end = addDays(start, 6);
    const weekTasks = tasks.filter((task) => task.dateKey >= start && task.dateKey <= end);
    let minutes = 0;
    for (const group of groups.values()) {
      if (group.dateKey >= start && group.dateKey <= end) minutes += group.minutes;
    }
    const isCurrent = index === 0;
    const rangeLabel = weekRangeLabel(start, end);
    historyWeeks.push({
      key: start,
      start,
      end,
      isCurrent,
      label: isCurrent ? 'Diese Woche' : rangeLabel,
      rangeLabel,
      tasks: weekTasks.length,
      correct: weekTasks.filter((task) => task.correct).length,
      minutes,
      hasData: weekTasks.length > 0,
      barWidth: 0,
    });
  }
  const maxWeekTasks = Math.max(1, ...historyWeeks.map((week) => week.tasks));
  for (const week of historyWeeks) {
    week.barWidth = week.tasks > 0 ? Math.max(4, roundPct((week.tasks / maxWeekTasks) * 100)) : 0;
  }
  const currentWeek = historyWeeks[historyWeeks.length - 1];

  // Reviews and topic seeds per resolved owner.
  const reviewsByOwner = new Map();
  for (const review of Array.isArray(raw.trainerReviews) ? raw.trainerReviews : []) {
    if (!review || typeof review !== 'object') continue;
    const resolved = resolve({ subjectId: review.subjectId });
    const ownerKey = resolved.owner
      ? `custom:${resolved.owner.id}`
      : resolved.bank
        ? `unmapped:${resolved.bank.subjectId}`
        : '';
    if (!ownerKey) continue;
    if (!reviewsByOwner.has(ownerKey)) reviewsByOwner.set(ownerKey, []);
    reviewsByOwner.get(ownerKey).push(review);
  }
  const topicSeedsByOwner = new Map();
  for (const topic of Array.isArray(raw.trainerTopics) ? raw.trainerTopics : []) {
    if (!topic || typeof topic !== 'object') continue;
    const resolved = resolve({ subjectId: topic.subjectId });
    const ownerKey = resolved.owner ? `custom:${resolved.owner.id}` : '';
    if (!ownerKey) continue;
    if (!topicSeedsByOwner.has(ownerKey)) topicSeedsByOwner.set(ownerKey, []);
    topicSeedsByOwner.get(ownerKey).push(topic);
  }

  const tasksByOwner = new Map();
  for (const task of tasks) {
    if (!tasksByOwner.has(task.ownerKey)) tasksByOwner.set(task.ownerKey, []);
    tasksByOwner.get(task.ownerKey).push(task);
  }
  const minutesByOwner = new Map();
  for (const group of groups.values()) {
    for (const [ownerKey, minutes] of apportionMinutes(group.minutes, group.owners)) {
      minutesByOwner.set(ownerKey, (minutesByOwner.get(ownerKey) || 0) + minutes);
    }
  }

  const subjects = customSubjects.map((subject) => {
    const ownerKey = `custom:${subject.id}`;
    const stats = ownerStats({
      owner: subject,
      key: ownerKey,
      tasks: tasksByOwner.get(ownerKey) || [],
      minutes: minutesByOwner.get(ownerKey) || 0,
      reviews: reviewsByOwner.get(ownerKey) || [],
      topicSeeds: topicSeedsByOwner.get(ownerKey) || [],
      today: todayKey,
    });
    return { ...stats, id: subject.id, name: subject.name, subject };
  });

  const unmapped = [];
  for (const [ownerKey, ownerTasks] of tasksByOwner.entries()) {
    if (!ownerKey.startsWith('unmapped:')) continue;
    const groupKey = ownerKey.slice('unmapped:'.length);
    const label = unmappedLabels.get(groupKey) || { name: 'Ohne Fach', bank: null };
    const stats = ownerStats({
      owner: { id: groupKey, name: label.name, color: 'blue', icon: 'book' },
      key: ownerKey,
      tasks: ownerTasks,
      minutes: minutesByOwner.get(ownerKey) || 0,
      reviews: reviewsByOwner.get(ownerKey) || [],
      topicSeeds: [],
      today: todayKey,
    });
    unmapped.push({
      ...stats,
      name: label.name,
      hint: label.bank
        ? `Lege unter Lernen ein Fach „${label.bank.fach}“ an, damit diese Ergebnisse dort mitzählen.`
        : 'Lege unter Lernen ein passendes Fach an, damit diese Ergebnisse dort mitzählen.',
    });
  }
  unmapped.sort((a, b) => a.name.localeCompare(b.name, 'de'));

  const totalMinutes = [...groups.values()].reduce((sum, group) => sum + group.minutes, 0);
  return {
    today: todayKey,
    minAttempts: PROGRESS_MIN_ATTEMPTS,
    week: currentWeek,
    weeks: historyWeeks,
    subjects,
    unmapped,
    totals: {
      attempts: tasks.length,
      correct: tasks.filter((task) => task.correct).length,
      minutes: totalMinutes,
      subjectsWithData: subjects.filter((subject) => subject.attempts > 0).length,
      topicsWithData: [...subjects, ...unmapped].reduce(
        (sum, owner) => sum + owner.topics.filter((topic) => topic.attempts > 0).length,
        0,
      ),
      hasData: tasks.length > 0,
    },
  };
}
