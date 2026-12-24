/** Lightweight topic-history normalisation for the start path. */
import { addDays, toDateKey } from '../../../src/lib/dates.js';

export const TOPIC_HISTORY_MAX_DAILY_DAYS = 28;
export const TOPIC_HISTORY_MAX_WEEKS = 52;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function validDateKey(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return '';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return toDateKey(date) === value ? value : '';
}

function cleanPercent(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(100, Math.max(0, Math.round(number)));
}

function mondayKey(dateKey) {
  const date = new Date(`${dateKey}T12:00:00`);
  const offset = (date.getDay() + 6) % 7;
  return addDays(dateKey, -offset);
}

function allowedSet(allowedSubjectIds) {
  if (allowedSubjectIds instanceof Set) return allowedSubjectIds;
  if (Array.isArray(allowedSubjectIds)) return new Set(allowedSubjectIds.map(String));
  return null;
}

function normalizeDay(raw, allowed) {
  if (!isObject(raw)) return null;
  const date = validDateKey(raw.date);
  if (!date) return null;
  const subjects = {};
  if (isObject(raw.subjects)) {
    for (const [id, value] of Object.entries(raw.subjects).slice(0, 80)) {
      if (allowed && !allowed.has(id)) continue;
      const percent = cleanPercent(value);
      if (percent !== null) subjects[id] = percent;
    }
  }
  const overall = cleanPercent(raw.overall);
  if (!Object.keys(subjects).length && overall === null) return null;
  return { date, subjects, overall };
}

function normalizeWeek(raw, allowed) {
  if (!isObject(raw)) return null;
  const startDate = validDateKey(raw.start);
  if (!startDate) return null;
  const endDate = validDateKey(raw.end) || addDays(startDate, 6);
  const subjects = {};
  const subjectSamples = {};
  const rawSubjects = isObject(raw.subjects) ? raw.subjects : {};
  for (const [id, value] of Object.entries(rawSubjects).slice(0, 80)) {
    if (allowed && !allowed.has(id)) continue;
    const nested = isObject(value) ? value.value : value;
    const percent = cleanPercent(nested);
    if (percent === null) continue;
    const rawSamples = isObject(value)
      ? value.samples
      : isObject(raw.subjectSamples)
        ? raw.subjectSamples[id]
        : 1;
    const samples = Math.max(1, Math.round(Number(rawSamples) || 1));
    subjects[id] = percent;
    subjectSamples[id] = samples;
  }
  const overall = cleanPercent(isObject(raw.overall) ? raw.overall.value : raw.overall);
  const overallSamples =
    overall === null
      ? 0
      : Math.max(
          1,
          Math.round(
            Number(isObject(raw.overall) ? raw.overall.samples : raw.overallSamples) || 1,
          ),
        );
  if (!Object.keys(subjects).length && overall === null) return null;
  return { start: startDate, end: endDate, subjects, subjectSamples, overall, overallSamples };
}

function mergeDayIntoWeek(weekMap, day) {
  const start = mondayKey(day.date);
  const week =
    weekMap.get(start) || {
      start,
      end: addDays(start, 6),
      subjects: {},
      subjectSamples: {},
      overall: null,
      overallSamples: 0,
    };
  for (const [subjectId, percent] of Object.entries(day.subjects || {})) {
    const count = Number(week.subjectSamples[subjectId]) || 0;
    const sum = (Number(week.subjects[subjectId]) || 0) * count + percent;
    week.subjectSamples[subjectId] = count + 1;
    week.subjects[subjectId] = Math.round(sum / (count + 1));
  }
  if (day.overall !== null && day.overall !== undefined) {
    const count = Number(week.overallSamples) || 0;
    const sum = (Number(week.overall) || 0) * count + day.overall;
    week.overallSamples = count + 1;
    week.overall = Math.round(sum / (count + 1));
  }
  weekMap.set(start, week);
}

export function normalizeTopicHistory(raw, allowedSubjectIds = null) {
  const allowed = allowedSet(allowedSubjectIds);
  const rawDays = Array.isArray(raw?.days) ? raw.days : Array.isArray(raw) ? raw : [];
  const rawWeeks = Array.isArray(raw?.weeks) ? raw.weeks : [];
  const daysByDate = new Map();
  for (const item of rawDays.slice(-800)) {
    const day = normalizeDay(item, allowed);
    if (day) daysByDate.set(day.date, day);
  }
  const allDays = [...daysByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const overflow = Math.max(0, allDays.length - 366);
  const days = overflow ? allDays.slice(overflow) : allDays;
  const weeksByStart = new Map();
  for (const item of rawWeeks.slice(-400)) {
    const week = normalizeWeek(item, allowed);
    if (week) weeksByStart.set(week.start, week);
  }
  for (let index = 0; index < overflow; index += 1) {
    mergeDayIntoWeek(weeksByStart, allDays[index]);
  }
  const weeks = [...weeksByStart.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-TOPIC_HISTORY_MAX_WEEKS);
  return { days, weeks };
}
