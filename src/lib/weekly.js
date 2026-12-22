/**
 * Pure helpers for the evening day closure, the streak and the weekly overview.
 * No React, no DOM, no AI: everything works offline and without a key.
 */
import { addDays, dayDiff, toDateKey } from './dates.js';
import { normalizeLearning } from './learning.js';
import { summarizeLearningToday } from './today.js';

export const DAY_CLOSURE_START_HOUR = 18;
export const WEEK_OVERVIEW_DAYS = 7;
const MAX_CLOSURE_CHARS = 500;
const MAX_CLOSURE_DAYS = 180;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanText = (value, max = MAX_CLOSURE_CHARS) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const isValidDateKey = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === value;
};

const localDayOf = (value) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : toDateKey(date);
};

const validTimestamp = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  return Number.isFinite(Date.parse(value)) ? value : '';
};

/** The card appears from about 18:00 local time. */
export function isEveningClosureTime(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  return !Number.isNaN(date.getTime()) && date.getHours() >= DAY_CLOSURE_START_HOUR;
}

/** Clean draft of the three questions; empty answers stay empty strings. */
export function cleanClosureDraft(draft) {
  const source = isObject(draft) ? draft : {};
  return {
    achieved: cleanText(source.achieved),
    hard: cleanText(source.hard),
    tomorrow: cleanText(source.tomorrow),
  };
}

export function closureHasContent(draft) {
  const clean = cleanClosureDraft(draft);
  return Boolean(clean.achieved || clean.hard || clean.tomorrow);
}

/** Makes stored closures safe; older profiles simply get an empty object. */
export function normalizeDayClosures(raw) {
  if (!isObject(raw)) return {};
  const keys = Object.keys(raw)
    .filter((key) => isValidDateKey(key) && isObject(raw[key]))
    .sort();
  const out = {};
  for (const key of keys.slice(-MAX_CLOSURE_DAYS)) {
    const entry = cleanClosureDraft(raw[key]);
    if (!entry.achieved && !entry.hard && !entry.tomorrow) continue;
    out[key] = {
      ...entry,
      completedAt: validTimestamp(raw[key].completedAt),
    };
  }
  return out;
}

/**
 * Builds one closure entry for a date. Returns null when all three answers are
 * empty, so an empty form never creates a fake "closed" day.
 */
export function buildDayClosure(draft, { now = new Date(), previous = null } = {}) {
  const entry = cleanClosureDraft(draft);
  if (!entry.achieved && !entry.hard && !entry.tomorrow) return null;
  const date = now instanceof Date ? now : new Date(now);
  const stamp = Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  const old = isObject(previous) ? validTimestamp(previous.completedAt) : '';
  return { ...entry, completedAt: old || stamp };
}

function emptyDay(date) {
  return {
    date,
    tasksDone: 0,
    taskTitles: [],
    focusSeconds: 0,
    reviews: 0,
    quizzes: 0,
    mockAttempts: 0,
    trainerAttempts: 0,
    closure: null,
    active: false,
    hasEntry: false,
  };
}

/**
 * Honest per-day activity from existing records only:
 * - tasks count on the local day stored in completedAt (updatedAt as fallback)
 * - timer sessions: focusSeconds only
 * - card reviews, quizzes, mock exams and trainer attempts on their local day
 * - day closures from state.dayClosures
 * Days without records stay at zero.
 */
export function collectActivityDays(state) {
  const learning = normalizeLearning(state?.learning);
  const days = new Map();

  const ensure = (date) => {
    if (!isValidDateKey(date)) return null;
    if (!days.has(date)) days.set(date, emptyDay(date));
    return days.get(date);
  };

  for (const task of Array.isArray(state?.tasks) ? state.tasks : []) {
    if (!task || task.done !== true) continue;
    const date = localDayOf(task.completedAt) || localDayOf(task.updatedAt);
    const day = ensure(date);
    if (!day) continue;
    day.tasksDone += 1;
    const title = cleanText(task.title, 120);
    if (title) day.taskTitles.push(title);
  }

  for (const session of learning.sessions) {
    if (!(session.focusSeconds > 0)) continue;
    const day = ensure(session.day);
    if (day) day.focusSeconds += session.focusSeconds;
  }
  for (const review of learning.reviews) {
    const day = ensure(review.day);
    if (day) day.reviews += 1;
  }
  for (const quiz of learning.quizzes) {
    const day = ensure(localDayOf(quiz.completedAt));
    if (day) day.quizzes += 1;
  }
  for (const attempt of learning.mockAttempts) {
    const day = ensure(localDayOf(attempt.completedAt));
    if (day) day.mockAttempts += 1;
  }
  for (const attempt of learning.trainerAttempts) {
    const day = ensure(localDayOf(attempt.completedAt));
    if (day) day.trainerAttempts += 1;
  }

  const closures = normalizeDayClosures(state?.dayClosures);
  for (const [date, closure] of Object.entries(closures)) {
    const day = ensure(date);
    if (day) day.closure = closure;
  }

  for (const day of days.values()) {
    day.active =
      day.tasksDone > 0 ||
      day.reviews > 0 ||
      day.quizzes > 0 ||
      day.mockAttempts > 0 ||
      day.trainerAttempts > 0;
    day.hasEntry = day.active || Boolean(day.closure);
    day.taskTitles = day.taskTitles.slice(0, 12);
  }
  return days;
}

function isActiveDay(day) {
  return Boolean(
    day &&
      (day.active === true ||
        day.tasksDone > 0 ||
        day.reviews > 0 ||
        day.quizzes > 0 ||
        day.mockAttempts > 0 ||
        day.trainerAttempts > 0),
  );
}

/**
 * Friendly streak: today still counts as "open" until the day ends, so a streak
 * that ran until yesterday is still alive. A streak is reported as broken only
 * after a full empty day and only when it had at least two days.
 */
export function computeStreak(activityDays, today) {
  const get = (date) =>
    activityDays instanceof Map ? activityDays.get(date) : activityDays?.[date];
  const active = (date) => isActiveDay(get(date));

  const todayActive = active(today);
  const yesterday = addDays(today, -1);
  let cursor = todayActive ? today : active(yesterday) ? yesterday : '';
  let current = 0;
  let guard = 0;
  while (cursor && active(cursor) && guard < 4000) {
    current += 1;
    cursor = addDays(cursor, -1);
    guard += 1;
  }

  const dates =
    activityDays instanceof Map ? [...activityDays.keys()] : Object.keys(activityDays || {});
  let lastActiveDate = '';
  for (const date of dates) {
    if (!isValidDateKey(date) || date > today) continue;
    if (!active(date)) continue;
    if (!lastActiveDate || date > lastActiveDate) lastActiveDate = date;
  }

  let lastActiveDays = 0;
  if (lastActiveDate) {
    let back = lastActiveDate;
    let backGuard = 0;
    while (active(back) && backGuard < 4000) {
      lastActiveDays += 1;
      back = addDays(back, -1);
      backGuard += 1;
    }
  }

  const gapDays = lastActiveDate ? dayDiff(today, lastActiveDate) : null;
  const broken = current === 0 && gapDays !== null && gapDays >= 2 && lastActiveDays >= 2;
  return {
    current,
    todayActive,
    lastActiveDate,
    lastActiveDays,
    gapDays,
    broken,
    endedDays: broken ? lastActiveDays : 0,
  };
}

/** Builds the calm seven-day view with honest totals and no filled-in gaps. */
export function buildWeeklyOverview(state, today, { days = WEEK_OVERVIEW_DAYS } = {}) {
  const count = Math.min(31, Math.max(1, Math.round(Number(days) || WEEK_OVERVIEW_DAYS)));
  const activity = collectActivityDays(state);
  const list = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    const day = activity.get(date) || emptyDay(date);
    list.push({ ...day, date, isToday: date === today });
  }

  const sum = (field) => list.reduce((total, day) => total + (Number(day[field]) || 0), 0);
  // The total uses the same whole-minute view as the day rows, so rows and sum agree.
  const focusDisplaySeconds = list.reduce((total, day) => {
    const seconds = Number(day.focusSeconds) || 0;
    return total + (seconds > 0 ? Math.max(1, Math.round(seconds / 60)) * 60 : 0);
  }, 0);
  const totals = {
    tasksDone: sum('tasksDone'),
    focusSeconds: sum('focusSeconds'),
    focusDisplaySeconds,
    reviews: sum('reviews'),
    quizzes: sum('quizzes'),
    mockAttempts: sum('mockAttempts'),
    trainerAttempts: sum('trainerAttempts'),
    closures: list.filter((day) => Boolean(day.closure)).length,
    activeDays: list.filter((day) => day.active).length,
  };
  const maxFocusSeconds = Math.max(0, ...list.map((day) => day.focusSeconds));
  return {
    days: list,
    totals,
    maxFocusSeconds,
    streak: computeStreak(activity, today),
    hasAnyEntry: list.some((day) => day.hasEntry),
  };
}

/**
 * Short, factual preview of tomorrow for the closed-day card:
 * open tasks up to tomorrow, tomorrow's appointments, due learning and the
 * next exam. No AI and no speculation.
 */
export function buildTomorrowPreview(state, today) {
  const tomorrow = addDays(today, 1);
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const openTasks = tasks
    .filter(
      (task) =>
        task &&
        task.done !== true &&
        isValidDateKey(task.dueDate) &&
        task.dueDate <= tomorrow,
    )
    .sort(
      (a, b) =>
        String(a.dueDate).localeCompare(String(b.dueDate)) ||
        String(a.title || '').localeCompare(String(b.title || ''), 'de'),
    );
  const events = Array.isArray(state?.events) ? state.events : [];
  const tomorrowEvents = events
    .filter((event) => {
      if (!event || !isValidDateKey(event.date)) return false;
      if (event.date === tomorrow) return true;
      return Boolean(
        event.allDay &&
          isValidDateKey(event.endDate) &&
          event.date <= tomorrow &&
          tomorrow <= event.endDate,
      );
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) ||
        String(a.start || '').localeCompare(String(b.start || '')),
    );
  const learning = summarizeLearningToday(state, tomorrow);
  const learningDetails = Array.isArray(learning.details) ? learning.details : [];
  return {
    date: tomorrow,
    openTasks: openTasks.slice(0, 3).map((task) => cleanText(task.title, 120) || 'Aufgabe'),
    openTaskCount: openTasks.length,
    events: tomorrowEvents.slice(0, 3).map((event) => ({
      id: event.id,
      title: cleanText(event.title, 120) || 'Termin',
      start: event.allDay ? 'Ganztägig' : cleanText(event.start, 10),
    })),
    eventCount: tomorrowEvents.length,
    learningDetails,
    nextExamTitle: learning.nextExamTitle || '',
    examLabel: learning.examLabel || '',
    hasTomorrow: openTasks.length > 0 || tomorrowEvents.length > 0 || learningDetails.length > 0,
  };
}
