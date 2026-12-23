/**
 * Safe-topic share over time.
 *
 * One value per day and subject (plus the overall share) is enough for the
 * ring trend, the weekly paragraph and a small curve. Old daily entries are
 * folded into weekly averages so storage stays small. No value is invented
 * for missing days and nothing is estimated before two weeks of data exist.
 */
import { addDays, dayDiff, toDateKey } from '../../src/lib/dates.js';
import {
  allTopics,
  normalizeTopicStatus,
  topicProgressForSubject,
  topicProgressOverall,
  topicStatusRank,
  TOPIC_STATUS_LABELS,
} from './topicList.js';

export const TOPIC_HISTORY_MAX_DAILY_DAYS = 28;
export const TOPIC_HISTORY_MAX_WEEKS = 52;
export const TOPIC_HISTORY_MIN_TREND_DAYS = 14;
export const TOPIC_HISTORY_CURVE_DAYS = 14;
export const TOPIC_HISTORY_INSUFFICIENT_LABEL = 'Noch zu wenig Daten';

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

/** Makes stored history safe; one entry per day and per week start. */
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
  // Fold days beyond the daily limit into weekly averages instead of dropping them.
  for (let index = 0; index < overflow; index += 1) {
    mergeDayIntoWeek(weeksByStart, allDays[index]);
  }
  const weeks = [...weeksByStart.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-TOPIC_HISTORY_MAX_WEEKS);
  return { days, weeks };
}

function mergeDayIntoWeek(weekMap, day) {
  const start = mondayKey(day.date);
  const week =
    weekMap.get(start) ||
    {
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

/** Keeps recent days and folds older days into weekly averages. */
export function compactTopicHistory(
  raw,
  { today = toDateKey(new Date()), keepDays = TOPIC_HISTORY_MAX_DAILY_DAYS, allowedSubjectIds = null } = {},
) {
  const history = normalizeTopicHistory(raw, allowedSubjectIds);
  const safeToday = validDateKey(today) || toDateKey(new Date());
  const keep = Math.max(1, Math.min(90, Math.round(Number(keepDays) || TOPIC_HISTORY_MAX_DAILY_DAYS)));
  const cutoff = addDays(safeToday, -(keep - 1));
  const weeks = new Map(history.weeks.map((week) => [week.start, { ...week }]));
  const keptDays = [];
  for (const day of history.days) {
    if (day.date < cutoff) mergeDayIntoWeek(weeks, day);
    else if (day.date <= safeToday) keptDays.push(day);
  }
  return {
    days: keptDays.sort((a, b) => a.date.localeCompare(b.date)),
    weeks: [...weeks.values()]
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(-TOPIC_HISTORY_MAX_WEEKS),
  };
}

/** Current safe share per subject + overall as a plain daily snapshot. */
export function snapshotTopicProgress(learning) {
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  const values = {};
  for (const subject of subjects) {
    if (!subject?.id) continue;
    const progress = topicProgressForSubject(learning, subject.id);
    if (progress.hasTopics) values[subject.id] = progress.percent;
  }
  const overallProgress = topicProgressOverall(learning);
  const overall = overallProgress.hasTopics ? overallProgress.percent : null;
  return { subjects: values, overall };
}

/**
 * Writes today's snapshot (one value per day and subject) and compacts old
 * days into weeks. Returns the same learning object when nothing changed.
 */
export function recordTopicHistory(learning, today = toDateKey(new Date())) {
  const safeToday = validDateKey(today) || toDateKey(new Date());
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  const allowed = subjects.length ? new Set(subjects.map((subject) => String(subject?.id || ''))) : null;
  const existing = normalizeTopicHistory(learning?.topicHistory, allowed);
  const snapshot = snapshotTopicProgress(learning);
  const hasSnapshot =
    Object.keys(snapshot.subjects).length > 0 || snapshot.overall !== null;
  const days = existing.days.filter((day) => day.date !== safeToday);
  if (hasSnapshot) days.push({ date: safeToday, ...snapshot });
  const compacted = compactTopicHistory(
    { days, weeks: existing.weeks },
    { today: safeToday, allowedSubjectIds: allowed },
  );
  if (JSON.stringify(existing) === JSON.stringify(compacted)) return learning;
  return { ...learning, topicHistory: compacted };
}

function historyDates(history) {
  const dates = [];
  for (const day of history.days) dates.push(day.date);
  for (const week of history.weeks) dates.push(week.start);
  return dates;
}

export function historySpanDays(learningOrHistory, today = toDateKey(new Date())) {
  const history =
    learningOrHistory && Array.isArray(learningOrHistory.days)
      ? normalizeTopicHistory(learningOrHistory)
      : normalizeTopicHistory(learningOrHistory?.topicHistory);
  const safeToday = validDateKey(today) || toDateKey(new Date());
  const dates = historyDates(history).filter((date) => date <= safeToday);
  if (!dates.length) return 0;
  const earliest = dates.reduce((min, date) => (date < min ? date : min), dates[0]);
  return Math.max(0, dayDiff(safeToday, earliest) + 1);
}

const BASELINE_TOLERANCE_DAYS = 3;

function baselineDay(history, today) {
  const cutoff = addDays(today, -7);
  const earliest = addDays(cutoff, -BASELINE_TOLERANCE_DAYS);
  // Only a value from last week counts as "zur letzten Woche"; older gaps stay honest.
  const hits = history.days.filter((day) => day.date <= cutoff && day.date >= earliest);
  return hits.length ? hits[hits.length - 1] : null;
}

function trendDetail(comparison, hasTopics, enoughDays) {
  if (!hasTopics) return comparison.detail;
  if (!enoughDays) return 'Zwei Wochen nötig.';
  return comparison.ready ? comparison.detail : 'Kein Wert aus der letzten Woche.';
}

function trendComparison(currentPercent, baselinePercent, hasTopics) {
  if (!hasTopics) {
    return {
      ready: false,
      currentPercent,
      baselinePercent: null,
      delta: null,
      direction: 'none',
      label: TOPIC_HISTORY_INSUFFICIENT_LABEL,
      detail: 'Noch keine Themen.',
    };
  }
  if (baselinePercent === null || baselinePercent === undefined) {
    return {
      ready: false,
      currentPercent,
      baselinePercent: null,
      delta: null,
      direction: 'none',
      label: TOPIC_HISTORY_INSUFFICIENT_LABEL,
      detail: 'Zwei Wochen nötig.',
    };
  }
  const delta = currentPercent - baselinePercent;
  if (delta > 0) {
    return {
      ready: true,
      currentPercent,
      baselinePercent,
      delta,
      direction: 'up',
      label: `+${delta} Punkte`,
      detail: 'zur letzten Woche',
    };
  }
  if (delta < 0) {
    return {
      ready: true,
      currentPercent,
      baselinePercent,
      delta,
      direction: 'down',
      label: `-${Math.abs(delta)} Punkte`,
      detail: 'zur letzten Woche',
    };
  }
  return {
    ready: true,
    currentPercent,
    baselinePercent,
    delta: 0,
    direction: 'same',
    label: 'Gleich geblieben',
    detail: 'zur letzten Woche',
  };
}

/** Ring comparison per subject and overall against the value ~7 days ago. */
export function buildTopicTrend(learning, today = toDateKey(new Date())) {
  const safeToday = validDateKey(today) || toDateKey(new Date());
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  const allowed = new Set(subjects.map((subject) => String(subject?.id || '')));
  const history = normalizeTopicHistory(learning?.topicHistory, allowed);
  const spanDays = historySpanDays(history, safeToday);
  const baseDay = baselineDay(history, safeToday);
  const enoughDays = spanDays >= TOPIC_HISTORY_MIN_TREND_DAYS;
  const bySubject = {};
  for (const subject of subjects) {
    if (!subject?.id) continue;
    const progress = topicProgressForSubject(learning, subject.id);
    const baseline =
      enoughDays && baseDay && Object.hasOwn(baseDay.subjects, subject.id)
        ? baseDay.subjects[subject.id]
        : null;
    const comparison = trendComparison(progress.percent, baseline, progress.hasTopics);
    bySubject[subject.id] = {
      subjectId: subject.id,
      subjectName: subject.name || 'Fach',
      ...comparison,
      ready: Boolean(enoughDays && comparison.ready),
      label:
        enoughDays || !progress.hasTopics
          ? comparison.label
          : TOPIC_HISTORY_INSUFFICIENT_LABEL,
      detail: trendDetail(comparison, progress.hasTopics, enoughDays),
    };
  }
  const overallProgress = topicProgressOverall(learning);
  const baselineOverall =
    enoughDays && baseDay && baseDay.overall !== null ? baseDay.overall : null;
  const overallComparison = trendComparison(
    overallProgress.percent,
    baselineOverall,
    overallProgress.hasTopics,
  );
  const overall = {
    subjectId: 'overall',
    subjectName: 'Gesamt',
    ...overallComparison,
    ready: Boolean(enoughDays && overallComparison.ready),
    label:
      enoughDays || !overallProgress.hasTopics
        ? overallComparison.label
        : TOPIC_HISTORY_INSUFFICIENT_LABEL,
    detail: trendDetail(overallComparison, overallProgress.hasTopics, enoughDays),
  };
  return {
    ready: overall.ready,
    spanDays,
    requiredDays: TOPIC_HISTORY_MIN_TREND_DAYS,
    missingDays: Math.max(0, TOPIC_HISTORY_MIN_TREND_DAYS - spanDays),
    baselineDate: baseDay?.date || '',
    bySubject,
    overall,
  };
}

function curveSegments(points) {
  const segments = [];
  let current = [];
  let lastIndex = null;
  for (const point of points) {
    if (lastIndex !== null && point.index !== lastIndex + 1) {
      if (current.length) segments.push(current);
      current = [];
    }
    current.push(point);
    lastIndex = point.index;
  }
  if (current.length) segments.push(current);
  return segments;
}

/** Recorded overall points of the last 14 days; missing days stay gaps. */
export function buildTopicCurve(
  learning,
  today = toDateKey(new Date()),
  { days = TOPIC_HISTORY_CURVE_DAYS } = {},
) {
  const safeToday = validDateKey(today) || toDateKey(new Date());
  const count = Math.max(2, Math.min(31, Math.round(Number(days) || TOPIC_HISTORY_CURVE_DAYS)));
  const startDate = addDays(safeToday, -(count - 1));
  const history = normalizeTopicHistory(learning?.topicHistory);
  const byDate = new Map(history.days.map((day) => [day.date, day]));
  const points = [];
  const missingDates = [];
  for (let index = 0; index < count; index += 1) {
    const date = addDays(startDate, index);
    const day = byDate.get(date);
    const percent =
      day && day.overall !== null && day.overall !== undefined ? day.overall : null;
    if (percent === null) missingDates.push(date);
    else points.push({ date, percent, index });
  }
  const spanDays = historySpanDays(history, safeToday);
  return {
    ready: spanDays >= TOPIC_HISTORY_MIN_TREND_DAYS,
    days: count,
    startDate,
    endDate: safeToday,
    spanDays,
    points,
    missingDates,
    recordedDays: points.length,
    segments: curveSegments(points),
  };
}

function nextTopicStep(learning) {
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  const subjectById = new Map(subjects.map((subject, index) => [String(subject?.id || ''), { subject, index }]));
  const topics = allTopics(learning)
    .filter((topic) => subjectById.has(topic.subjectId))
    .map((topic, index) => ({ topic, index, info: subjectById.get(topic.subjectId) }))
    .sort(
      (a, b) =>
        topicStatusRank(a.topic.status) - topicStatusRank(b.topic.status) ||
        a.info.index - b.info.index ||
        a.index - b.index,
    );
  const chosen = topics[0];
  if (!chosen) {
    return {
      subjectId: '',
      subjectName: '',
      topic: '',
      status: '',
      statusLabel: '',
      text: 'Nächster Schritt: Trage unter Lernen deine Themen ein.',
    };
  }
  const label = TOPIC_STATUS_LABELS[normalizeTopicStatus(chosen.topic.status)];
  return {
    subjectId: chosen.topic.subjectId,
    subjectName: chosen.info.subject.name || 'Fach',
    topic: chosen.topic.title,
    status: chosen.topic.status,
    statusLabel: label,
    text: `Nächster Schritt: „${chosen.topic.title}“ in ${chosen.info.subject.name || 'Fach'} (${label}).`,
  };
}

function percentText(value) {
  return `${Math.round(Number(value) || 0)} %`;
}

/**
 * Short weekly paragraph: which subjects got better, which stayed the same,
 * and what is next. Honest "Noch zu wenig Daten" before two weeks exist.
 */
export function buildTopicWeeklyInsight(learning, today = toDateKey(new Date())) {
  const trend = buildTopicTrend(learning, today);
  const curve = buildTopicCurve(learning, today);
  const nextStep = nextTopicStep(learning);
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  if (!trend.ready) {
    const overallProgress = topicProgressOverall(learning);
    const hasTopics = overallProgress.hasTopics;
    let detail;
    if (!hasTopics) {
      detail =
        'Trage zuerst Themen in deine Stofflisten ein. Danach zeichnet die App deinen sicheren Anteil täglich auf.';
    } else if (!trend.spanDays) {
      detail =
        'Die App zeichnet ab heute täglich deinen sicheren Anteil auf. Nach zwei Wochen gibt es hier einen Vergleich und eine Kurve.';
    } else if (trend.spanDays < TOPIC_HISTORY_MIN_TREND_DAYS) {
      const missing = trend.missingDays;
      detail = `Für einen Vergleich über zwei Wochen fehlen noch ${missing} ${missing === 1 ? 'Tag' : 'Tage'}. Die App zeichnet weiter täglich auf.`;
    } else {
      detail =
        'Für die letzte Woche fehlt ein Vergleichswert. Die App zeichnet weiter täglich auf.';
    }
    const message = `${TOPIC_HISTORY_INSUFFICIENT_LABEL}: ${detail}`;
    return {
      ready: false,
      message,
      text: message,
      better: [],
      same: [],
      worse: [],
      notCompared: [],
      nextStep,
      curve,
      trend,
    };
  }
  const better = [];
  const same = [];
  const worse = [];
  const notCompared = [];
  for (const subject of subjects) {
    if (!subject?.id) continue;
    const progress = topicProgressForSubject(learning, subject.id);
    if (!progress.hasTopics) continue;
    const entry = trend.bySubject[subject.id];
    if (!entry || !entry.ready || entry.delta === null) {
      notCompared.push(subject.name || 'Fach');
      continue;
    }
    const item = {
      subjectId: subject.id,
      subjectName: subject.name || 'Fach',
      currentPercent: entry.currentPercent,
      baselinePercent: entry.baselinePercent,
      delta: entry.delta,
    };
    if (entry.delta > 0) better.push(item);
    else if (entry.delta < 0) worse.push(item);
    else same.push(item);
  }
  const parts = [];
  parts.push(
    better.length
      ? `Besser: ${better
          .map(
            (item) =>
              `${item.subjectName} (${percentText(item.currentPercent)} statt ${percentText(item.baselinePercent)}, +${item.delta} Punkte)`,
          )
          .join(', ')}.`
      : 'Besser: kein Fach.',
  );
  parts.push(
    same.length
      ? `Gleich geblieben: ${same
          .map((item) => `${item.subjectName} (${percentText(item.currentPercent)})`)
          .join(', ')}.`
      : 'Gleich geblieben: kein Fach.',
  );
  if (worse.length) {
    parts.push(
      `Schlechter: ${worse
        .map(
          (item) =>
            `${item.subjectName} (${percentText(item.currentPercent)} statt ${percentText(item.baselinePercent)}, -${Math.abs(item.delta)} Punkte)`,
        )
        .join(', ')}.`,
    );
  }
  if (notCompared.length) {
    parts.push(`Noch zu wenig Daten für: ${notCompared.join(', ')}.`);
  }
  parts.push(nextStep.text);
  const text = parts.join(' ');
  return {
    ready: true,
    message: text,
    text,
    better,
    same,
    worse,
    notCompared,
    nextStep,
    curve,
    trend,
  };
}

