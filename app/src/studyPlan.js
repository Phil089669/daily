/**
 * Public study plan "Lernplan bis zur Prüfung".
 *
 * Pure helpers only: no React, no DOM. The plan lives in the normal local
 * store (`learning.plans` and `state.tasks`) so it is included in the normal
 * backup and needs no account, server or extra storage key.
 */
import {
  addDays,
  dayDiff,
  fromDateKey,
  relativeDayLabel,
  weekdayKey,
  weekdayName,
} from '../../src/lib/dates.js';
import { getAllExams, normalizeLearning } from '../../src/lib/learning.js';
import { findTopicPackage } from '../../src/lib/topicPackages.js';
import { normalizePlanTopics, planTaskTitle } from '../../src/lib/study.js';
import {
  TOPIC_STATUS_LABELS,
  isWeakTopicStatus,
  topicStatusFor,
  topicStatusRank,
  withTopicStatuses,
} from './topicList.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KIND_ORDER = { learn: 0, review: 1, final: 2 };

export const STUDY_PLAN_WEAK_THRESHOLD = 67;
export const STUDY_PLAN_TASK_SOURCE = 'study-plan';
export const STUDY_PLAN_REST_TOPIC = 'Alle Themen';
export const STUDY_PLAN_REVIEW_INTERVALS = [1, 4];
export const STUDY_PLAN_WEAK_REVIEW_INTERVALS = [1, 2, 4];
export const STUDY_PLAN_NO_TIMETABLE_NOTE =
  'Kein Stundenplan vorhanden, deshalb rechnet der Plan ohne Stundenplan.';
export const STUDY_PLAN_TIMETABLE_NOTE = 'Der Plan folgt deinem Stundenplan.';

const cleanSubjectKey = (value) =>
  String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export function isWrittenExamType(type) {
  const value = String(type || '').toLowerCase();
  return !/(muendlich|mündlich|oral|praesentation|präsentation)/.test(value);
}

/** Both existing timetable sources count: weekly timetable and WebUntis lessons. */
export function hasStudyTimetable(state) {
  return timetableDataFromState(state).available;
}

function timetableDataFromState(state) {
  const rawTimetable =
    state && typeof state.timetable === 'object' && state.timetable ? state.timetable : {};
  const regular = {};
  let hasRegular = false;
  for (const key of Object.keys(rawTimetable)) {
    const list = Array.isArray(rawTimetable[key]) ? rawTimetable[key] : [];
    const lessons = list.filter((lesson) => lesson && cleanSubjectKey(lesson.subject));
    if (lessons.length) hasRegular = true;
    regular[key] = lessons;
  }
  const schoolLessons = (Array.isArray(state?.schoolLessons) ? state.schoolLessons : []).filter(
    (lesson) =>
      lesson &&
      !lesson.cancelled &&
      DATE_RE.test(String(lesson.date || '')) &&
      cleanSubjectKey(lesson.subject),
  );
  // Photo-imported A/B or special weeks have no calendar date. If no regular
  // or WebUntis timetable exists, they are the only timetable source and are
  // used by weekday as a calm fallback.
  const weekRows = (Array.isArray(state?.timetableWeeks) ? state.timetableWeeks : []).filter(
    (lesson) =>
      lesson &&
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].includes(lesson.day) &&
      cleanSubjectKey(lesson.subject),
  );
  const useWeekRows = !hasRegular && schoolLessons.length === 0 && weekRows.length > 0;
  return {
    available: hasRegular || schoolLessons.length > 0 || weekRows.length > 0,
    regular,
    schoolLessons,
    weekRows,
    useWeekRows,
  };
}

function timetableDayFor(timetable, date) {
  if (!timetable?.available) return { schoolDay: false, subjects: new Set() };
  const dayKey = weekdayKey(date);
  const regular = dayKey && Array.isArray(timetable.regular[dayKey]) ? timetable.regular[dayKey] : [];
  const imported = timetable.schoolLessons.filter((lesson) => lesson.date === date);
  const photoRows = timetable.useWeekRows
    ? timetable.weekRows.filter((lesson) => lesson.day === dayKey)
    : [];
  const subjects = new Set();
  for (const lesson of [...regular, ...imported, ...photoRows]) {
    const key = cleanSubjectKey(lesson.subject);
    if (key) subjects.add(key);
  }
  return { schoolDay: subjects.size > 0, subjects };
}

function subjectExamInfo(state, { subjectId = '', subjectName = '', examDate = '', examId = '' } = {}) {
  const blocked = new Set();
  if (DATE_RE.test(examDate || '')) blocked.add(examDate);
  if (!state) return { blocked, written: true };
  const learning = normalizeLearning(state.learning || {});
  const subject =
    (learning.subjects || []).find((entry) => entry.id === subjectId) ||
    (learning.subjects || []).find(
      (entry) =>
        subjectName && cleanSubjectKey(entry.name) === cleanSubjectKey(subjectName),
    ) ||
    null;
  const nameKey = cleanSubjectKey(subject?.name || subjectName);
  const exams = getAllExams({ ...state, learning });
  const ownExams = exams.filter((exam) => {
    if (!exam || !DATE_RE.test(String(exam.date || ''))) return false;
    if (subjectId && exam.subjectId === subjectId) return true;
    if (examId && (exam.id === examId || exam.refId === examId)) return true;
    if (!exam.subjectId && nameKey.length >= 3) {
      const label = cleanSubjectKey(`${exam.title || ''} ${exam.note || ''}`);
      return label.includes(nameKey);
    }
    return false;
  });
  for (const exam of ownExams) blocked.add(exam.date);
  const exact =
    ownExams.find(
      (exam) =>
        (examId && (exam.id === examId || exam.refId === examId)) ||
        (examDate && exam.date === examDate),
    ) || null;
  const next = [...ownExams]
    .filter((exam) => !examDate || exam.date >= examDate)
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const reference = exact || next;
  return { blocked, written: reference ? isWrittenExamType(reference.type) : true };
}

/** Local weekday: Saturday and Sunday get more room than school days. */
export function isStudyPlanWeekend(dateKey) {
  if (!DATE_RE.test(dateKey || '')) return false;
  const day = fromDateKey(dateKey).getDay();
  return day === 0 || day === 6;
}

export function studyPlanCapacity(dateKey, restDate = '') {
  if (restDate && dateKey === restDate) return 2;
  return isStudyPlanWeekend(dateKey) ? 3 : 2;
}

export function studyPlanMinutes(kind, dateKey, restDate = '') {
  const rest = Boolean(restDate && dateKey === restDate);
  const weekend = isStudyPlanWeekend(dateKey);
  if (kind === 'final') return rest ? 30 : weekend ? 35 : 25;
  if (kind === 'review') return weekend ? 20 : rest ? 20 : 15;
  return weekend ? 30 : 20;
}

export function planTopicKey(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanTopic(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function normalizeDateList(list) {
  return [...new Set((Array.isArray(list) ? list : []).filter((value) => DATE_RE.test(value || '')))].sort();
}

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function studyPlanEntryId(planId, date, kind, topic, step = 0) {
  const key = `${planId || 'plan'}|${date}|${kind}|${planTopicKey(topic)}|${kind === 'review' ? Number(step) || 1 : 0}`;
  return `pe-${hashText(key)}`;
}

export function studyPlanTaskId(planId, entryId) {
  return `task-${planId}-${entryId}`;
}

export function studyPlanId(prefix = 'sp') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Counts the study days backwards from the day before the exam. The day before
 * the exam is always a rest day: it is kept out of the learning days and only
 * used for review/final units.
 */
export function planHorizon({ examDate = '', today = '', skipDates = [] } = {}) {
  const skipped = normalizeDateList(skipDates);
  const skippedSet = new Set(skipped);
  const empty = {
    valid: false,
    examDate: '',
    today: '',
    restDate: null,
    restSkipped: false,
    restDay: null,
    learningDays: [],
    skipped,
    daysBackward: [],
    calendarDays: [],
    totalLearningCapacity: 0,
    weekdayLearningDays: 0,
    weekendLearningDays: 0,
  };
  if (!DATE_RE.test(examDate) || !DATE_RE.test(today) || examDate <= today) return empty;

  const restDate = addDays(examDate, -1);
  const restSkipped = skippedSet.has(restDate);
  const daysBackward = [];
  let cursor = restDate;
  let guard = 0;
  while (cursor >= today && guard < 2000) {
    daysBackward.push(cursor);
    cursor = addDays(cursor, -1);
    guard += 1;
  }
  const calendarDays = [...daysBackward].reverse();
  const learningDays = calendarDays.filter(
    (date) => date !== restDate && !skippedSet.has(date),
  );
  const weekendLearningDays = learningDays.filter(isStudyPlanWeekend).length;
  const weekdayLearningDays = learningDays.length - weekendLearningDays;
  const totalLearningCapacity = learningDays.reduce(
    (sum, date) => sum + studyPlanCapacity(date, restDate),
    0,
  );

  return {
    valid: true,
    examDate,
    today,
    restDate,
    restSkipped,
    restDay: restDate >= today ? { date: restDate, capacity: 2, skipped: restSkipped } : null,
    learningDays,
    skipped,
    daysBackward,
    calendarDays,
    totalLearningCapacity,
    weekdayLearningDays,
    weekendLearningDays,
  };
}

function normalizeStoredEntry(entry) {
  if (!entry || !DATE_RE.test(entry.date || '')) return null;
  const kind = ['learn', 'review', 'final'].includes(entry.kind) ? entry.kind : 'learn';
  const topic = cleanTopic(entry.topic) || STUDY_PLAN_REST_TOPIC;
  const rawMinutes = Math.round(Number(entry.minutes) || 0);
  const minutes = rawMinutes >= 10 && rawMinutes <= 60 ? rawMinutes : 0;
  const rawStep = Math.round(Number(entry.step) || 0);
  const step = kind === 'review' && rawStep >= 1 && rawStep <= 3 ? rawStep : 0;
  return {
    id: String(entry.id || studyPlanEntryId('plan', entry.date, kind, topic, step)),
    date: entry.date,
    kind,
    topic,
    minutes,
    step,
  };
}

function sortEntries(entries) {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
      a.topic.localeCompare(b.topic, 'de') ||
      (a.step || 0) - (b.step || 0) ||
      a.id.localeCompare(b.id),
  );
}

function topicWeakKeySet(weakTopics) {
  const list = weakTopics instanceof Set ? [...weakTopics] : Array.isArray(weakTopics) ? weakTopics : [];
  return new Set(list.map(planTopicKey).filter(Boolean));
}

/**
 * Builds entries for one subject. It works backwards from the exam date to
 * find the days and capacities, spreads topics from today, puts weak topics
 * first (and gives them a third review), keeps the day before the exam free of
 * new topics and never plans the same slot twice.
 */
export function buildStudyPlanEntries({
  planId = 'plan',
  subjectId = '',
  examDate = '',
  examId = '',
  today = '',
  topics: rawTopics = [],
  skipDates = [],
  weakTopics = [],
  completedEntries = [],
  state = null,
  blockedDates = [],
} = {}) {
  const horizon = planHorizon({ examDate, today, skipDates });
  const timetable = timetableDataFromState(state);
  const learning = state ? normalizeLearning(state.learning || {}) : null;
  const subjectName =
    learning?.subjects?.find((entry) => entry.id === subjectId)?.name || '';
  const subjectKey = cleanSubjectKey(subjectName);
  const examInfo = subjectExamInfo(state, { subjectId, subjectName, examDate, examId });
  const forbiddenDates = new Set([
    ...(DATE_RE.test(examDate || '') ? [examDate] : []),
    ...normalizeDateList(blockedDates),
    ...examInfo.blocked,
  ]);
  const learningDays = horizon.learningDays.filter((date) => !forbiddenDates.has(date));
  const weekendLearningDays = learningDays.filter(isStudyPlanWeekend).length;
  const weekdayLearningDays = learningDays.length - weekendLearningDays;
  const totalLearningCapacity = learningDays.reduce(
    (sum, date) => sum + studyPlanCapacity(date, horizon.restDate),
    0,
  );
  const restDate = horizon.restDate;
  const restBlocked = Boolean(restDate && forbiddenDates.has(restDate));
  const baseTopics = normalizePlanTopics(rawTopics);
  const weakKeys = topicWeakKeySet(weakTopics);
  const orderedTopics = baseTopics
    .map((topic, index) => ({ topic, index }))
    .sort(
      (a, b) =>
        Number(weakKeys.has(planTopicKey(b.topic))) -
          Number(weakKeys.has(planTopicKey(a.topic))) || a.index - b.index,
    )
    .map((item) => item.topic);

  const emptyResult = {
    entries: [],
    pauseDates: [],
    topics: orderedTopics,
    scheduledTopics: [],
    unscheduled: orderedTopics,
    missingReviews: [],
    weakTopics: orderedTopics.filter((topic) => weakKeys.has(planTopicKey(topic))),
    fitCount: 0,
    capacity: totalLearningCapacity,
    timetableUsed: timetable.available,
    learningDays: [...learningDays],
    weekendLearningDays,
    weekdayLearningDays,
    restDate: restBlocked ? null : horizon.restDate,
    restSkipped: horizon.restSkipped,
    skipped: horizon.skipped,
    shortfall: { unscheduled: orderedTopics, missingReviews: [], complete: orderedTopics.length === 0 },
  };
  if (!horizon.valid || !orderedTopics.length) {
    return {
      ...emptyResult,
      shortfall: {
        unscheduled: orderedTopics,
        missingReviews: [],
        complete: orderedTopics.length === 0,
      },
    };
  }

  const doneLearn = new Map();
  const doneReviewSteps = new Set();
  const doneSlots = new Set();
  let doneFinal = false;
  for (const rawEntry of Array.isArray(completedEntries) ? completedEntries : []) {
    const entry = normalizeStoredEntry(rawEntry);
    if (!entry) continue;
    const key = planTopicKey(entry.topic);
    doneSlots.add(`${entry.date}|${entry.kind}|${key}|${entry.kind === 'review' ? entry.step : 0}`);
    if (entry.kind === 'learn' && key && !doneLearn.has(key)) doneLearn.set(key, entry.date);
    if (entry.kind === 'review' && key) doneReviewSteps.add(`${key}|${entry.step}`);
    if (entry.kind === 'final') doneFinal = true;
  }

  const learned = new Map();
  const intervalFor = (weak) => (weak ? STUDY_PLAN_WEAK_REVIEW_INTERVALS : STUDY_PLAN_REVIEW_INTERVALS);
  for (const topic of orderedTopics) {
    const key = planTopicKey(topic);
    if (!doneLearn.has(key)) continue;
    const weak = weakKeys.has(key);
    const intervals = intervalFor(weak);
    let nextStep = 1;
    while (nextStep <= intervals.length && doneReviewSteps.has(`${key}|${nextStep}`)) nextStep += 1;
    learned.set(key, {
      topic,
      firstDate: doneLearn.get(key),
      weak,
      intervals,
      maxSteps: intervals.length,
      nextStep,
    });
  }

  const unlearned = orderedTopics.filter((topic) => !learned.has(planTopicKey(topic)));

  const entries = [];
  const dayCounts = new Map();
  const usedSlots = new Set(doneSlots);
  for (const rawEntry of Array.isArray(completedEntries) ? completedEntries : []) {
    const entry = normalizeStoredEntry(rawEntry);
    if (!entry || entry.date < today || entry.date >= examDate) continue;
    dayCounts.set(entry.date, (dayCounts.get(entry.date) || 0) + 1);
  }

  // Spread the still unlearned topics across the learning days. Without a
  // timetable this keeps the familiar even spread. With a timetable, days
  // where the subject is in school come first; on free days written exam
  // subjects come before oral or presentation subjects.
  const freeCapacity = (date) =>
    Math.max(0, studyPlanCapacity(date, restDate) - (dayCounts.get(date) || 0));
  const perDayLearn = new Map();
  let remainingTopics = unlearned.length;
  if (timetable.available) {
    const dayPriority = (date) => {
      const info = timetableDayFor(timetable, date);
      if (subjectKey && info.subjects.has(subjectKey)) return 0;
      if (!info.schoolDay) return examInfo.written ? 1 : 3;
      return 2;
    };
    const orderedDays = [...learningDays].sort(
      (a, b) => dayPriority(a) - dayPriority(b) || a.localeCompare(b),
    );
    for (const date of orderedDays) {
      if (remainingTopics <= 0) break;
      const capacity = freeCapacity(date);
      if (capacity <= 0) continue;
      const take = Math.min(capacity, remainingTopics);
      perDayLearn.set(date, take);
      remainingTopics -= take;
    }
  } else {
    for (let index = 0; index < learningDays.length; index += 1) {
      if (remainingTopics <= 0) break;
      const date = learningDays[index];
      const capacity = freeCapacity(date);
      if (capacity <= 0) {
        perDayLearn.set(date, 0);
        continue;
      }
      let openDaysAfter = 0;
      for (let later = index + 1; later < learningDays.length; later += 1) {
        if (freeCapacity(learningDays[later]) > 0) openDaysAfter += 1;
      }
      const reserveForLater = Math.min(openDaysAfter, Math.max(0, remainingTopics - 1));
      let take = Math.min(capacity, Math.max(0, remainingTopics - reserveForLater));
      if (take === 0 && openDaysAfter === 0) take = Math.min(capacity, remainingTopics);
      perDayLearn.set(date, take);
      remainingTopics -= take;
    }
  }

  const addEntry = (date, kind, topic, step = 0) => {
    if (forbiddenDates.has(date)) return false;
    const capacity = studyPlanCapacity(date, restDate);
    if ((dayCounts.get(date) || 0) >= capacity) return false;
    const key = planTopicKey(topic);
    const slot = `${date}|${kind}|${key}|${kind === 'review' ? step : 0}`;
    if (usedSlots.has(slot)) return false;
    usedSlots.add(slot);
    const normalizedStep = kind === 'review' ? Math.max(1, Math.min(3, Number(step) || 1)) : 0;
    entries.push({
      id: studyPlanEntryId(planId, date, kind, topic, normalizedStep),
      date,
      kind,
      topic,
      minutes: studyPlanMinutes(kind, date, restDate),
      step: normalizedStep,
    });
    dayCounts.set(date, (dayCounts.get(date) || 0) + 1);
    return true;
  };

  const dueCandidates = (date) => {
    const list = [];
    for (const [key, info] of learned) {
      if (!info.firstDate || info.firstDate >= date) continue;
      if (info.nextStep > info.maxSteps) continue;
      const dueDate = addDays(info.firstDate, info.intervals[info.nextStep - 1]);
      if (dueDate > date) continue;
      list.push({
        key,
        topic: info.topic,
        step: info.nextStep,
        dueDate,
        weak: info.weak,
        order: orderedTopics.indexOf(info.topic),
      });
    }
    return list.sort(
      (a, b) =>
        Number(b.weak) - Number(a.weak) ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.step - b.step ||
        a.order - b.order,
    );
  };

  const reviewsToday = new Set();
  const nextDueCandidate = (date) => {
    const list = dueCandidates(date);
    return list.find((candidate) => !reviewsToday.has(candidate.key)) || null;
  };
  let learnPointer = 0;
  for (const date of learningDays) {
    reviewsToday.clear();
    const learnCount = perDayLearn.get(date) || 0;
    for (let count = 0; count < learnCount; count += 1) {
      const topic = unlearned[learnPointer];
      if (!topic) break;
      const key = planTopicKey(topic);
      if (!addEntry(date, 'learn', topic)) break;
      learnPointer += 1;
      const weak = weakKeys.has(key);
      const intervals = intervalFor(weak);
      learned.set(key, {
        topic,
        firstDate: date,
        weak,
        intervals,
        maxSteps: intervals.length,
        nextStep: 1,
      });
    }
    while ((dayCounts.get(date) || 0) < studyPlanCapacity(date, restDate)) {
      const candidate = nextDueCandidate(date);
      if (!candidate) break;
      if (!addEntry(date, 'review', candidate.topic, candidate.step)) break;
      reviewsToday.add(candidate.key);
      const info = learned.get(candidate.key);
      if (info) info.nextStep = candidate.step + 1;
    }
  }

  if (restDate && !restBlocked && !horizon.restSkipped) {
    reviewsToday.clear();
    if (orderedTopics.length > 0 && !doneFinal) {
      addEntry(restDate, 'final', STUDY_PLAN_REST_TOPIC);
    }
    while ((dayCounts.get(restDate) || 0) < studyPlanCapacity(restDate, restDate)) {
      const candidate = nextDueCandidate(restDate);
      if (!candidate) break;
      if (!addEntry(restDate, 'review', candidate.topic, candidate.step)) break;
      reviewsToday.add(candidate.key);
      const info = learned.get(candidate.key);
      if (info) info.nextStep = candidate.step + 1;
    }
  }

  const scheduledTopics = orderedTopics.filter((topic) => learned.has(planTopicKey(topic)));
  const unscheduled = orderedTopics.filter((topic) => !learned.has(planTopicKey(topic)));
  const reviewCounts = new Map();
  for (const entry of entries) {
    if (entry.kind !== 'review') continue;
    const key = planTopicKey(entry.topic);
    reviewCounts.set(key, (reviewCounts.get(key) || 0) + 1);
  }
  const missingReviews = [];
  for (const topic of orderedTopics) {
    const key = planTopicKey(topic);
    if (!learned.has(key)) continue;
    const expected = intervalFor(weakKeys.has(key)).length;
    let doneCount = 0;
    for (let step = 1; step <= expected; step += 1) {
      if (doneReviewSteps.has(`${key}|${step}`)) doneCount += 1;
    }
    const reviews = doneCount + (reviewCounts.get(key) || 0);
    if (reviews < expected) {
      missingReviews.push({ topic, reviews, missing: expected - reviews });
    }
  }

  const sortedEntries = sortEntries(entries);
  return {
    entries: sortedEntries,
    pauseDates: restDate ? [restDate] : [],
    topics: orderedTopics,
    scheduledTopics,
    unscheduled,
    missingReviews,
    weakTopics: orderedTopics.filter((topic) => weakKeys.has(planTopicKey(topic))),
    fitCount: scheduledTopics.length,
    capacity: totalLearningCapacity,
    timetableUsed: timetable.available,
    learningDays,
    weekendLearningDays,
    weekdayLearningDays,
    restDate,
    restSkipped: horizon.restSkipped,
    skipped: horizon.skipped,
    shortfall: {
      unscheduled,
      missingReviews,
      complete: unscheduled.length === 0 && missingReviews.length === 0,
    },
  };
}

/** Honest sentence when the selected topics do not fit before the exam. */
export function studyPlanShortfallMessage(result) {
  const topics = Array.isArray(result?.topics) ? result.topics : [];
  const unscheduled = Array.isArray(result?.unscheduled) ? result.unscheduled : [];
  if (!topics.length || !unscheduled.length) return '';
  const fitCount = Math.max(0, Number(result?.fitCount) || 0);
  const days = Array.isArray(result?.learningDays) ? result.learningDays.length : 0;
  const topicLabel = `Für ${topics.length} ${topics.length === 1 ? 'Thema' : 'Themen'}`;
  if (days <= 0) {
    return `${topicLabel} bleibt vor der Prüfung kein Lerntag. Plane mehr Tage oder weniger Themen.`;
  }
  const dayLabel = `${days} ${days === 1 ? 'Tag' : 'Tage'}`;
  if (fitCount <= 0) {
    return `${topicLabel} sind es ${dayLabel}. Es passt kein neues Thema mehr. Plane mehr Tage oder weniger Themen.`;
  }
  if (fitCount === 1) {
    return `${topicLabel} sind es ${dayLabel}. Nimm das wichtigste Thema, oder plane mehr Tage.`;
  }
  return `${topicLabel} sind es ${dayLabel}. Nimm die ${fitCount} wichtigsten, oder plane mehr Tage.`;
}

export function studyPlanReviewShortfallMessage(result) {
  const missing = Array.isArray(result?.missingReviews) ? result.missingReviews : [];
  if (!missing.length) return '';
  if (missing.length === 1) {
    return 'Für ein Thema ist nicht genug Zeit für alle Wiederholungen. Das Thema wird trotzdem gelernt.';
  }
  return `Für ${missing.length} Themen ist nicht genug Zeit für alle Wiederholungen. Sie werden trotzdem gelernt.`;
}

// ---------------------------------------------------------------------------
// Topics and previous results
// ---------------------------------------------------------------------------

function gradeText(percent) {
  return `${Math.round(percent)} %`;
}

function topicFromMaterialTitle(title) {
  return cleanTopic(
    String(title || '')
      .replace(/\.(pdf|docx?|txt|md|rtf|odt|jpe?g|png|webp|heic)$/i, '')
      .replace(
        /^(merkblatt|übungsblatt|uebungsblatt|skript|arbeitsblatt|zusammenfassung|text|pdf|foto|dokument|scan|upload)\s*:\s*/i,
        '',
      ),
  );
}

function resultTopicList(learning, subjectId) {
  const examIds = new Set(
    (learning.exams || [])
      .filter((exam) => exam.subjectId === subjectId)
      .flatMap((exam) => [exam.id, exam.refId].filter(Boolean)),
  );
  const topics = new Map();
  const addTopic = (topic) => {
    const name = cleanTopic(topic);
    if (!name) return name;
    const key = planTopicKey(name);
    if (!topics.has(key)) topics.set(key, name);
    return name;
  };
  for (const attempt of learning.trainerAttempts || []) {
    if (attempt.subjectId === subjectId) addTopic(attempt.topic);
  }
  for (const attempt of learning.mockAttempts || []) {
    if (attempt.subjectId !== subjectId && !(attempt.examId && examIds.has(attempt.examId))) continue;
    for (const task of attempt.tasks || []) addTopic(task.topic);
  }
  for (const entry of learning.gradeHistory || []) {
    if (entry.subjectId !== subjectId) continue;
    for (const task of entry.tasks || []) addTopic(task.topic);
  }
  for (const quiz of learning.quizzes || []) {
    if (quiz.subjectId !== subjectId && !(quiz.examId && examIds.has(quiz.examId))) continue;
    for (const question of quiz.questions || []) addTopic(question.topic);
  }
  for (const missed of learning.missedQuestions || []) {
    if (missed.subjectId === subjectId || (missed.examId && examIds.has(missed.examId))) {
      addTopic(missed.topic);
    }
  }
  for (const review of learning.trainerReviews || []) {
    if (review.subjectId === subjectId) addTopic(review.topic);
  }
  return [...topics.values()];
}

/** Per-topic results from trainer, mock exams, quizzes and the grade history. */
export function topicWeaknessScores(state, subjectId) {
  const rawLearning = state && state.learning ? state.learning : state;
  const learning = normalizeLearning(rawLearning);
  if (!subjectId) return {};
  const examIds = new Set(
    (learning.exams || [])
      .filter((exam) => exam.subjectId === subjectId)
      .flatMap((exam) => [exam.id, exam.refId].filter(Boolean)),
  );
  const map = new Map();
  const bucket = (topic) => {
    const name = cleanTopic(topic);
    const key = planTopicKey(name);
    if (!key) return null;
    if (!map.has(key)) {
      map.set(key, { topic: name, key, earned: 0, total: 0, count: 0, missed: 0 });
    }
    return map.get(key);
  };
  const add = (topic, earned, total) => {
    const item = bucket(topic);
    if (!item) return;
    const max = Number(total) || 0;
    if (max <= 0) return;
    const points = Math.min(max, Math.max(0, Number(earned) || 0));
    item.earned += points;
    item.total += max;
    item.count += 1;
  };
  const miss = (topic, count) => {
    const item = bucket(topic);
    if (!item) return;
    item.missed += Math.max(1, Math.round(Number(count) || 1));
  };

  // Attempt ids from the canonical grade history keep the plan weakness in
  // line with exam readiness: the same attempt in history and raw lists counts
  // only once, while separate attempts stay separate.
  const historyKeys = new Set();
  for (const entry of learning.gradeHistory || []) {
    const id = String(entry.attemptId || '');
    if (id) historyKeys.add(`${entry.kind || 'mock'}:${id}`);
  }
  const seenTrainer = new Set();
  for (const attempt of learning.trainerAttempts || []) {
    if (attempt.subjectId !== subjectId) continue;
    const runId = String(attempt.runId || '');
    const recordId = String(attempt.id || '');
    const recordKey = runId || recordId;
    const known = [runId, recordId]
      .filter(Boolean)
      .some((id) => historyKeys.has(`trainer:${id}`));
    if (known || (recordKey && seenTrainer.has(recordKey))) continue;
    if (recordKey) seenTrainer.add(recordKey);
    add(attempt.topic, attempt.earnedPoints, attempt.points);
  }
  const seenMock = new Set();
  for (const attempt of learning.mockAttempts || []) {
    if (attempt.subjectId !== subjectId && !(attempt.examId && examIds.has(attempt.examId))) continue;
    const attemptId = String(attempt.id || '');
    if (attemptId && (historyKeys.has(`mock:${attemptId}`) || seenMock.has(attemptId))) continue;
    if (attemptId) seenMock.add(attemptId);
    for (const task of attempt.tasks || []) {
      add(task.topic, task.earnedPoints, task.points);
    }
  }
  for (const entry of learning.gradeHistory || []) {
    if (entry.subjectId !== subjectId) continue;
    for (const task of entry.tasks || []) {
      if (task.empty) continue;
      add(task.topic, task.earnedPoints, task.totalPoints ?? task.maxPoints);
    }
  }
  const seenQuiz = new Set();
  for (const quiz of learning.quizzes || []) {
    if (quiz.subjectId !== subjectId && !(quiz.examId && examIds.has(quiz.examId))) continue;
    const quizId = String(quiz.id || '');
    if (quizId && (historyKeys.has(`quiz:${quizId}`) || seenQuiz.has(quizId))) continue;
    if (quizId) seenQuiz.add(quizId);
    for (const question of quiz.questions || []) {
      add(question.topic, question.earnedPoints, question.points);
    }
  }
  for (const review of learning.trainerReviews || []) {
    if (review.subjectId !== subjectId) continue;
    if (Number.isFinite(Number(review.lastPct))) {
      add(review.topic, Number(review.lastPct), 100);
    }
  }
  for (const missed of learning.missedQuestions || []) {
    if (missed.subjectId === subjectId || (missed.examId && examIds.has(missed.examId))) {
      miss(missed.topic, missed.wrongCount);
    }
  }

  const result = {};
  for (const [key, item] of map) {
    const percent = item.total > 0 ? Math.round((item.earned / item.total) * 100) : null;
    const lowPercent = percent !== null && percent < STUDY_PLAN_WEAK_THRESHOLD;
    const weak = lowPercent || item.missed > 0;
    let reason = '';
    if (percent !== null) {
      reason = `${gradeText(percent)} in bisherigen Übungen`;
      if (item.missed > 0) {
        reason += `, ${item.missed} ${item.missed === 1 ? 'falsche Quizfrage' : 'falsche Quizfragen'} offen`;
      }
      if (lowPercent) reason += ' – noch unsicher';
      reason += '.';
    } else if (item.missed > 0) {
      reason = `Noch ${item.missed} ${item.missed === 1 ? 'falsche Quizfrage' : 'falsche Quizfragen'} offen.`;
    } else {
      reason = 'Noch keine Ergebnisse in der App.';
    }
    result[key] = {
      topic: item.topic,
      key,
      percent,
      count: item.count,
      missed: item.missed,
      weak,
      reason,
    };
  }
  return result;
}

function findScoreForTopic(scores, topic) {
  const key = planTopicKey(topic);
  if (!key) return null;
  if (scores[key]) return scores[key];
  if (key.length < 4) return null;
  const candidates = Object.values(scores || {}).filter((score) => {
    const other = score?.key || '';
    if (other.length < 4) return false;
    return other.includes(key) || key.includes(other);
  });
  candidates.sort((a, b) => (b.count || 0) - (a.count || 0) || b.key.length - a.key.length);
  return candidates[0] || null;
}

/**
 * All topic options for a subject, built only from data already in the app:
 * topic packages, trainer topics, materials, note headings, previous results
 * and as a last calm fallback the subject itself.
 */
export function collectTopicOptions(state, subjectId) {
  const rawLearning = state && state.learning ? state.learning : state;
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const subject = (learning.subjects || []).find((entry) => entry.id === subjectId) || null;
  if (!subject) return [];
  const options = new Map();
  const add = (name, data = {}) => {
    const title = cleanTopic(name);
    const key = planTopicKey(title);
    if (!key) return;
    const existing = options.get(key);
    if (existing) {
      if (!existing.description && data.description) existing.description = data.description;
      if (!existing.sourceLabel && data.sourceLabel) existing.sourceLabel = data.sourceLabel;
      if (!existing.materialId && data.materialId) existing.materialId = data.materialId;
      if (data.status) existing.status = data.status;
      if (!existing.topicId && data.topicId) existing.topicId = data.topicId;
      return;
    }
    options.set(key, {
      name: title,
      source: data.source || 'subject',
      sourceLabel: data.sourceLabel || 'Fach',
      description: data.description || '',
      materialId: data.materialId || '',
      status: data.status || '',
      topicId: data.topicId || '',
    });
  };

  const pkg = findTopicPackage(subject.name);
  if (pkg) {
    for (const topic of pkg.topics || []) {
      add(topic.title, {
        source: 'package',
        sourceLabel: 'Themenpaket',
        description: topic.description || '',
      });
    }
  }
  for (const topic of learning.trainerTopics || []) {
    if (topic.subjectId !== subjectId) continue;
    const source =
      topic.source === 'package' ? 'package' : topic.source === 'material' ? 'material' : topic.source === 'note' ? 'note' : 'trainer';
    add(topic.title, {
      source,
      sourceLabel:
        source === 'package'
          ? 'Themenpaket'
          : source === 'material'
            ? 'Material'
            : source === 'note'
              ? 'Lernzettel'
              : 'Prüfungstrainer',
      status: topic.status,
      topicId: topic.id,
    });
  }
  for (const material of learning.materials || []) {
    if (material.subjectId !== subjectId) continue;
    const title = topicFromMaterialTitle(material.title);
    if (!title) continue;
    const excerpt = String(material.text || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    add(title, {
      source: 'material',
      sourceLabel: 'Material',
      description: excerpt,
      materialId: material.id,
    });
  }
  for (const note of learning.notes || []) {
    if (note.subjectId !== subjectId) continue;
    for (const section of note.sections || []) {
      const heading = cleanTopic(section.heading);
      if (!heading) continue;
      const points = (section.points || [])
        .map((point) => (typeof point === 'string' ? point : point?.text || ''))
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      add(heading, {
        source: 'note',
        sourceLabel: 'Lernzettel',
        description: points,
      });
    }
  }
  for (const topic of resultTopicList(learning, subjectId)) {
    add(topic, { source: 'result', sourceLabel: 'Bisherige Ergebnisse' });
  }
  if (!options.size) {
    add(subject.name, {
      source: 'subject',
      sourceLabel: 'Fach',
      description: `Aus deinem angelegten Fach „${subject.name}“. Lege Materialien oder ein Themenpaket an, um genauer zu planen.`,
    });
  }

  const scores = topicWeaknessScores(state, subjectId);
  return [...options.values()].map((option) => {
    const score = findScoreForTopic(scores, option.name);
    const status = option.status || '';
    const statusWeak = isWeakTopicStatus(status);
    const weak = Boolean(score?.weak) || statusWeak;
    let reason = score?.reason || 'Noch keine Ergebnisse in der App.';
    if (statusWeak) {
      reason = `Selbsteinschätzung: ${TOPIC_STATUS_LABELS[status]}.${
        score?.percent !== null && score?.percent !== undefined
          ? ` ${score.percent} % in bisherigen Übungen.`
          : ''
      }`;
    }
    return {
      ...option,
      key: planTopicKey(option.name),
      status,
      statusWeak,
      weak,
      percent: score?.percent ?? null,
      resultCount: score?.count || 0,
      missed: score?.missed || 0,
      reason,
    };
  });
}

/**
 * Cannot first, then unsure, then measured weak topics, then topics without
 * results, then strong topics. Self-assessment is always available locally.
 */
export function rankTopicOptions(options) {
  const list = Array.isArray(options) ? options : [];
  const group = (option) => {
    const rank = topicStatusRank(option?.status);
    if (rank <= 1) return rank;
    if (option?.weak) return 2;
    return option?.percent === null || option?.percent === undefined ? 3 : 4;
  };
  const byPercentAscending = (a, b) => {
    const aPercent = a.option.percent;
    const bPercent = b.option.percent;
    const aHas = aPercent !== null && aPercent !== undefined;
    const bHas = bPercent !== null && bPercent !== undefined;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && aPercent !== bPercent) return aPercent - bPercent;
    return a.index - b.index;
  };
  return list
    .map((option, index) => ({ option, index }))
    .sort((a, b) => {
      const groupDiff = group(a.option) - group(b.option);
      if (groupDiff !== 0) return groupDiff;
      const current = group(a.option);
      if (current <= 2) return byPercentAscending(a, b);
      if (current === 4) {
        return (b.option.percent ?? 0) - (a.option.percent ?? 0) || a.index - b.index;
      }
      return a.index - b.index;
    })
    .map((item) => item.option);
}

export function proposeTopicSelection(options, fitCount) {
  const count = Math.max(0, Math.round(Number(fitCount) || 0));
  return rankTopicOptions(options).slice(0, count);
}

export function weakTopicsForPlan(state, plan) {
  const rawLearning = state && state.learning ? state.learning : state;
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const subjectId = plan?.subjectId || '';
  const scores = topicWeaknessScores(state, subjectId);
  return (plan?.topics || [])
    .map((topic) => {
      const score = findScoreForTopic(scores, topic);
      const status = topicStatusFor(learning, subjectId, topic);
      const statusWeak = isWeakTopicStatus(status);
      const weak = Boolean(score?.weak) || statusWeak;
      let reason = score?.reason || 'Noch keine Ergebnisse in der App.';
      if (statusWeak) {
        reason = `Selbsteinschätzung: ${TOPIC_STATUS_LABELS[status]}.${
          score?.percent !== null && score?.percent !== undefined
            ? ` ${score.percent} % in bisherigen Übungen.`
            : ''
        }`;
      }
      return {
        topic,
        weak,
        percent: score?.percent ?? null,
        status,
        reason,
      };
    })
    .filter((item) => item.weak);
}

/** Short reference text for the small recall exercise, taken from app data. */
export function topicLearningContent(state, subjectId, topicName) {
  const rawLearning = state && state.learning ? state.learning : state;
  const learning = normalizeLearning(rawLearning);
  const subject = (learning.subjects || []).find((entry) => entry.id === subjectId) || null;
  const key = planTopicKey(topicName);
  const result = { description: '', excerpt: '', sourceLabel: '' };
  if (!subject || !key) return result;

  const pkg = findTopicPackage(subject.name);
  const pkgTopic = (pkg?.topics || []).find((topic) => planTopicKey(topic.title) === key);
  if (pkgTopic?.description) {
    result.description = pkgTopic.description;
    result.sourceLabel = `Themenpaket ${pkg.subject}`;
  }
  const materials = (learning.materials || []).filter((material) => material.subjectId === subjectId);
  const matchingMaterial = materials.find(
    (material) =>
      planTopicKey(topicFromMaterialTitle(material.title)) === key ||
      planTopicKey(material.title) === key,
  );
  if (matchingMaterial) {
    const text = String(matchingMaterial.text || '').replace(/\s+/g, ' ').trim();
    if (text) {
      result.excerpt = text.length > 900 ? `${text.slice(0, 900)}…` : text;
      if (!result.sourceLabel) result.sourceLabel = matchingMaterial.title || 'Material';
    }
  }
  if (!result.description && !result.excerpt) {
    for (const note of learning.notes || []) {
      if (note.subjectId !== subjectId) continue;
      for (const section of note.sections || []) {
        if (planTopicKey(section.heading) !== key) continue;
        const text = (section.points || [])
          .map((point) => (typeof point === 'string' ? point : point?.text || ''))
          .filter(Boolean)
          .join(' · ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) {
          result.description = text.slice(0, 700);
          result.sourceLabel = note.title || 'Lernzettel';
          break;
        }
      }
      if (result.description) break;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Persistence helpers (learning.plans + state.tasks)
// ---------------------------------------------------------------------------

function makePlanTask(plan, entry, subjectName, now) {
  const step = entry.kind === 'review' ? entry.step || 1 : 0;
  return {
    id: studyPlanTaskId(plan.id, entry.id),
    title: planTaskTitle(entry, subjectName),
    subject: subjectName,
    subjectId: plan.subjectId || '',
    projectId: null,
    dueDate: entry.date,
    priority: entry.kind === 'final' ? 'high' : 'normal',
    repeat: 'none',
    done: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    source: STUDY_PLAN_TASK_SOURCE,
    externalId: null,
    planId: plan.id,
    planEntryId: entry.id,
    topic: entry.topic || '',
    planKind: entry.kind,
    minutes: Number(entry.minutes) || 0,
    step,
  };
}

export function isStudyPlanTask(task) {
  return Boolean(task && (task.planId || task.source === STUDY_PLAN_TASK_SOURCE));
}

function planTaskSignature(tasks) {
  return JSON.stringify(
    [...(Array.isArray(tasks) ? tasks : [])]
      .map((task) => ({
        id: task.id,
        title: task.title,
        subject: task.subject || '',
        subjectId: task.subjectId || '',
        dueDate: task.dueDate,
        done: task.done === true,
        planId: task.planId,
        planEntryId: task.planEntryId,
        topic: task.topic || '',
        planKind: task.planKind || '',
        minutes: Number(task.minutes) || 0,
        step: Number(task.step) || 0,
        source: task.source || '',
      }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  );
}

function entrySignature(entries) {
  return JSON.stringify(
    (Array.isArray(entries) ? entries : [])
      .map(normalizeStoredEntry)
      .filter(Boolean)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
          a.topic.localeCompare(b.topic, 'de') ||
          (a.step || 0) - (b.step || 0) ||
          a.id.localeCompare(b.id),
      ),
  );
}

/**
 * Rebuilds one plan. Completed entries and tasks stay; open future units are
 * generated again (for example after a skipped day, a new exam date or a new
 * weak result). Past open entries move forward instead of piling up overdue,
 * and completed units are never planned twice.
 */
export function rebuildStudyPlanData({
  learning,
  tasks,
  plan,
  today,
  now = new Date().toISOString(),
  sourceState = null,
}) {
  const rawLearning = learning && typeof learning === 'object' ? learning : {};
  const currentLearning = withTopicStatuses(
    rawLearning,
    rawLearning && Array.isArray(rawLearning.plans) ? rawLearning : normalizeLearning(rawLearning),
  );
  const currentTasks = Array.isArray(tasks) ? tasks : [];
  if (!plan || !plan.id) return { learning: currentLearning, tasks: currentTasks, plan, changed: false };
  const existing = (currentLearning.plans || []).find((entry) => entry.id === plan.id) || null;
  const sourcePlan = existing
    ? {
        ...existing,
        examId: Object.prototype.hasOwnProperty.call(plan, 'examId')
          ? plan.examId
          : existing.examId,
        subjectId: plan.subjectId ?? existing.subjectId,
        examDate: plan.examDate || existing.examDate,
        topics: Array.isArray(plan.topics) ? plan.topics : existing.topics,
        skipDates: Array.isArray(plan.skipDates) ? plan.skipDates : existing.skipDates,
        entries: Array.isArray(existing.entries) ? existing.entries : plan.entries || [],
        createdAt: existing.createdAt || plan.createdAt,
        updatedAt: existing.updatedAt || plan.updatedAt,
      }
    : plan;
  const planId = sourcePlan.id;
  const subject = (currentLearning.subjects || []).find((entry) => entry.id === sourcePlan.subjectId) || null;
  const subjectName = subject?.name || '';

  const planTasks = currentTasks.filter((task) => task && task.planId === planId);
  const doneTasks = planTasks.filter((task) => task.done === true);
  const doneEntryIds = new Set(doneTasks.map((task) => task.planEntryId).filter(Boolean));
  const currentTopicKeys = new Set(normalizePlanTopics(sourcePlan.topics).map(planTopicKey));
  const existingEntries = sortEntries(
    (Array.isArray(sourcePlan.entries) ? sourcePlan.entries : [])
      .map(normalizeStoredEntry)
      .filter(Boolean),
  );
  // A done unit stays, but only while its topic is still part of the plan.
  // If the user removes a topic while editing, its old done card goes too.
  const doneEntries = existingEntries.filter((entry) => {
    if (!doneEntryIds.has(entry.id)) return false;
    if (entry.kind === 'final') return currentTopicKeys.size > 0;
    return currentTopicKeys.has(planTopicKey(entry.topic));
  });
  const keptDoneEntryIds = new Set(doneEntries.map((entry) => entry.id));
  const keptDoneTasks = doneTasks.filter((task) => keptDoneEntryIds.has(task.planEntryId));
  const weakScores = topicWeaknessScores(currentLearning, sourcePlan.subjectId);
  const weakTopics = (Array.isArray(sourcePlan.topics) ? sourcePlan.topics : []).filter((topic) => {
    const status = topicStatusFor(currentLearning, sourcePlan.subjectId, topic);
    return isWeakTopicStatus(status) || findScoreForTopic(weakScores, topic)?.weak === true;
  });
  const timetableSource = sourceState
    ? { ...sourceState, learning: currentLearning, tasks: currentTasks }
    : null;
  const result = buildStudyPlanEntries({
    planId,
    subjectId: sourcePlan.subjectId || '',
    examId: sourcePlan.examId || '',
    examDate: sourcePlan.examDate,
    today,
    topics: sourcePlan.topics,
    skipDates: sourcePlan.skipDates,
    weakTopics,
    completedEntries: doneEntries,
    state: timetableSource,
  });
  const doneEntryIdSet = new Set(doneEntries.map((entry) => entry.id));
  const finalEntries = sortEntries([
    ...doneEntries,
    ...result.entries.filter((entry) => !doneEntryIdSet.has(entry.id)),
  ]);
  const nextTopics = result.topics;
  const nextSkipDates = normalizeDateList(sourcePlan.skipDates);
  const nextPauseDates = normalizeDateList(result.pauseDates);
  const existingSkipDates = normalizeDateList(existing?.skipDates);
  const existingPauseDates = normalizeDateList(existing?.pauseDates);
  const sameEntries = entrySignature(existingEntries) === entrySignature(finalEntries);
  const sameTopics = JSON.stringify(normalizePlanTopics(sourcePlan.topics)) === JSON.stringify(nextTopics);
  const sameMeta =
    String(existing?.examDate || '') === String(sourcePlan.examDate || '') &&
    String(existing?.subjectId || '') === String(sourcePlan.subjectId || '') &&
    JSON.stringify(existingPauseDates) === JSON.stringify(nextPauseDates) &&
    JSON.stringify(existingSkipDates) === JSON.stringify(nextSkipDates);
  const nextPlan = {
    id: planId,
    examId: sourcePlan.examId || null,
    subjectId: sourcePlan.subjectId || '',
    examDate: sourcePlan.examDate,
    topics: nextTopics,
    entries: finalEntries,
    pauseDates: nextPauseDates,
    skipDates: nextSkipDates,
    createdAt: existing?.createdAt || sourcePlan.createdAt || now,
    updatedAt: existing?.updatedAt || sourcePlan.updatedAt || now,
  };

  const futureEntries = finalEntries.filter(
    (entry) => entry.date >= today && !keptDoneEntryIds.has(entry.id),
  );
  const generatedTasks = futureEntries.map((entry) => makePlanTask(nextPlan, entry, subjectName, now));
  const desiredTasks = [...keptDoneTasks, ...generatedTasks];
  const sameTasks = planTaskSignature(planTasks) === planTaskSignature(desiredTasks);

  if (sameEntries && sameTopics && sameMeta && sameTasks && existing) {
    return { learning: currentLearning, tasks: currentTasks, plan: existing, changed: false };
  }

  const changedPlan = { ...nextPlan, updatedAt: now };
  const plans = existing
    ? (currentLearning.plans || []).map((entry) => (entry.id === planId ? changedPlan : entry))
    : [...(currentLearning.plans || []), changedPlan];
  const nextTasks = [
    ...currentTasks.filter((task) => !task || task.planId !== planId),
    ...desiredTasks,
  ];
  return {
    learning: { ...currentLearning, plans },
    tasks: nextTasks,
    plan: changedPlan,
    changed: true,
  };
}

/** Rebuilds all plans after results or a new day changed the picture. */
export function reconcileStudyPlans(state, today) {
  const rawLearning = state?.learning || {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const currentTasks = Array.isArray(state?.tasks) ? state.tasks : [];
  if (!learning.plans.length) {
    return { learning: rawLearning, tasks: currentTasks, changed: false };
  }
  let nextLearning = learning;
  let nextTasks = currentTasks;
  let changed = false;
  for (const plan of learning.plans) {
    const result = rebuildStudyPlanData({
      learning: nextLearning,
      tasks: nextTasks,
      plan,
      today,
      sourceState: { ...state, learning: nextLearning, tasks: nextTasks },
    });
    if (result.changed) {
      changed = true;
      nextLearning = result.learning;
      nextTasks = result.tasks;
    }
  }
  if (!changed) {
    return { learning: rawLearning, tasks: currentTasks, changed: false };
  }
  return { learning: nextLearning, tasks: nextTasks, changed: true };
}

/** Saves the 3-step draft: replaces the selected subject plans as one calm set. */
export function saveStudyPlanDraft({ state, draft, today, now = new Date().toISOString() }) {
  const rawLearning = state?.learning || {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const subjects = learning.subjects || [];
  const rows = [];
  const seenSubjects = new Set();
  for (const item of Array.isArray(draft) ? draft : []) {
    if (!item || !item.subjectId || seenSubjects.has(item.subjectId)) continue;
    if (!subjects.some((subject) => subject.id === item.subjectId)) continue;
    if (!DATE_RE.test(item.examDate || '') || item.examDate <= today) continue;
    const topics = normalizePlanTopics(item.topics);
    if (!topics.length) continue;
    seenSubjects.add(item.subjectId);
    rows.push({ subjectId: item.subjectId, examDate: item.examDate, topics });
  }
  if (!rows.length) {
    return { learning: rawLearning, tasks: Array.isArray(state?.tasks) ? state.tasks : [] };
  }

  const oldPlans = learning.plans || [];
  const existingBySubject = new Map();
  for (const plan of oldPlans) {
    if (plan.subjectId && !existingBySubject.has(plan.subjectId)) {
      existingBySubject.set(plan.subjectId, plan);
    }
  }
  const retainedIds = new Set();
  const basePlans = rows.map((row) => {
    const existing = existingBySubject.get(row.subjectId) || null;
    const id = existing?.id || studyPlanId('plan');
    retainedIds.add(id);
    const existingSkip = normalizeDateList(existing?.skipDates).filter(
      (date) => date >= today && date < row.examDate,
    );
    return {
      id,
      examId: existing?.examId || null,
      subjectId: row.subjectId,
      examDate: row.examDate,
      topics: row.topics,
      entries: existing?.entries || [],
      pauseDates: existing?.pauseDates || [],
      skipDates: existingSkip,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
  });

  const oldPlanIds = new Set(oldPlans.map((plan) => plan.id));
  const currentTasks = (Array.isArray(state?.tasks) ? state.tasks : []).filter(
    (task) => !task || !task.planId || !oldPlanIds.has(task.planId) || retainedIds.has(task.planId),
  );
  let nextLearning = { ...learning, plans: basePlans };
  let nextTasks = currentTasks;
  for (const basePlan of basePlans) {
    const result = rebuildStudyPlanData({
      learning: nextLearning,
      tasks: nextTasks,
      plan: basePlan,
      today,
      now,
      sourceState: { ...state, learning: nextLearning, tasks: nextTasks },
    });
    nextLearning = result.learning;
    nextTasks = result.tasks;
  }
  return { learning: nextLearning, tasks: nextTasks };
}

export function setStudyPlanSkipDate({
  state,
  planId = '',
  date,
  skip = true,
  today,
  now = new Date().toISOString(),
}) {
  if (!DATE_RE.test(date || '')) {
    return { learning: state?.learning, tasks: state?.tasks || [] };
  }
  const learning = normalizeLearning(state?.learning);
  const currentTasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const targets = (learning.plans || []).filter(
    (plan) => !planId || plan.id === planId,
  );
  if (!targets.length) return { learning: state?.learning, tasks: currentTasks };
  let nextLearning = learning;
  let nextTasks = currentTasks;
  for (const plan of targets) {
    const currentSkip = normalizeDateList(plan.skipDates);
    const nextSkip = skip
      ? normalizeDateList([...currentSkip, date])
      : currentSkip.filter((item) => item !== date);
    const updated = { ...plan, skipDates: nextSkip };
    const result = rebuildStudyPlanData({
      learning: nextLearning,
      tasks: nextTasks,
      plan: updated,
      today,
      now,
      sourceState: { ...state, learning: nextLearning, tasks: nextTasks },
    });
    nextLearning = result.learning;
    nextTasks = result.tasks;
  }
  return { learning: nextLearning, tasks: nextTasks };
}

export function completeStudyPlanEntry({
  learning,
  tasks,
  planId = '',
  entryId = '',
  now = new Date().toISOString(),
}) {
  const currentTasks = Array.isArray(tasks) ? tasks : [];
  if (!planId || !entryId) return { tasks: currentTasks, completed: false };
  const existing = currentTasks.find(
    (task) => task && task.planId === planId && task.planEntryId === entryId,
  );
  if (existing) {
    if (existing.done) return { tasks: currentTasks, completed: true, alreadyDone: true };
    return {
      tasks: currentTasks.map((task) =>
        task && task.id === existing.id
          ? { ...task, done: true, completedAt: now, updatedAt: now }
          : task,
      ),
      completed: true,
      alreadyDone: false,
    };
  }
  const normalized = normalizeLearning(learning);
  const plan = (normalized.plans || []).find((entry) => entry.id === planId) || null;
  const entry = plan?.entries?.find((item) => item.id === entryId) || null;
  if (!plan || !entry) return { tasks: currentTasks, completed: false };
  const subject = (normalized.subjects || []).find((item) => item.id === plan.subjectId) || null;
  const task = {
    ...makePlanTask(plan, entry, subject?.name || '', now),
    done: true,
    completedAt: now,
    updatedAt: now,
  };
  return { tasks: [...currentTasks, task], completed: true, alreadyDone: false };
}

/** Marks today's matching plan unit done after an exam result was saved. */
export function completeStudyPlanTasksForExam({
  learning,
  tasks,
  subjectId = '',
  topics = [],
  dateKey = '',
  now = new Date().toISOString(),
}) {
  const currentTasks = Array.isArray(tasks) ? tasks : [];
  const normalized = normalizeLearning(learning);
  const subjectPlans = (normalized.plans || []).filter(
    (plan) => !subjectId || plan.subjectId === subjectId,
  );
  const planIds = new Set(subjectPlans.map((plan) => plan.id));
  const topicKeys = new Set((Array.isArray(topics) ? topics : []).map(planTopicKey).filter(Boolean));
  if (!planIds.size || !dateKey) return { tasks: currentTasks, completed: 0 };
  let completed = 0;
  const next = currentTasks.map((task) => {
    if (!task || task.done || !task.planId || !planIds.has(task.planId)) return task;
    if (task.dueDate > dateKey) return task;
    const plan = subjectPlans.find((entry) => entry.id === task.planId) || null;
    if (subjectId && plan?.subjectId !== subjectId) return task;
    const isFinal = task.planKind === 'final' || task.topic === STUDY_PLAN_REST_TOPIC;
    if (!isFinal && !topicKeys.has(planTopicKey(task.topic))) return task;
    completed += 1;
    return { ...task, done: true, completedAt: now, updatedAt: now };
  });
  return { tasks: completed ? next : currentTasks, completed };
}

/** Today's block on the start page: at most 3 units with joined task state. */
export function todayStudyTasks(state, today) {
  const learning = normalizeLearning(state?.learning);
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const taskByEntry = new Map(
    tasks
      .filter((task) => task && task.planId && task.planEntryId)
      .map((task) => [`${task.planId}|${task.planEntryId}`, task]),
  );
  const activePlans = (learning.plans || []).filter((plan) => plan.examDate >= today);
  const skippedPlanIds = [];
  const restPlanIds = [];
  const list = [];
  for (const plan of activePlans) {
    if ((plan.skipDates || []).includes(today)) skippedPlanIds.push(plan.id);
    if ((plan.pauseDates || []).includes(today)) restPlanIds.push(plan.id);
    const subject = (learning.subjects || []).find((entry) => entry.id === plan.subjectId) || null;
    for (const entry of plan.entries || []) {
      if (entry.date !== today) continue;
      const task = taskByEntry.get(`${plan.id}|${entry.id}`) || null;
      list.push({
        ...entry,
        planId: plan.id,
        entryId: entry.id,
        examDate: plan.examDate,
        examId: plan.examId || null,
        subjectId: plan.subjectId || '',
        subjectName: subject?.name || 'Fach',
        done: task?.done === true,
        taskId: task?.id || null,
      });
    }
  }
  list.sort(
    (a, b) =>
      a.examDate.localeCompare(b.examDate) ||
      (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
      a.subjectName.localeCompare(b.subjectName, 'de') ||
      a.topic.localeCompare(b.topic, 'de') ||
      (a.step || 0) - (b.step || 0),
  );
  const sortedExamPlans = [...activePlans].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const nearestPlan = sortedExamPlans[0] || null;
  const nearestSubject = nearestPlan
    ? (learning.subjects || []).find((entry) => entry.id === nearestPlan.subjectId) || null
    : null;
  // Show open units first. If more than 3 are due today (for example from
  // two subjects), the next open one moves into the block as soon as a unit
  // is checked off, and the count never says "all done" while work is open.
  const openTasks = list.filter((task) => !task.done);
  const doneTasks = list.filter((task) => task.done);
  const visibleOpen = openTasks.slice(0, 3);
  const visible = [...visibleOpen, ...doneTasks.slice(0, Math.max(0, 3 - visibleOpen.length))];
  return {
    plans: activePlans,
    tasks: visible,
    allTasks: list,
    skipped: activePlans.length > 0 && skippedPlanIds.length === activePlans.length,
    skippedPlanIds,
    restDay: activePlans.length > 0 && restPlanIds.length === activePlans.length,
    restPlanIds,
    nearestPlan,
    nearestSubject,
    daysToNearest: nearestPlan ? dayDiff(nearestPlan.examDate, today) : null,
    openCount: openTasks.length,
    doneCount: doneTasks.length,
    visibleOpenCount: visibleOpen.length,
    hiddenOpenCount: Math.max(0, openTasks.length - visibleOpen.length),
  };
}

/** Calendar rows for the plan overview from today to the exam date. */
export function studyPlanCalendar(plan, today, options = {}) {
  if (!plan || !DATE_RE.test(plan.examDate || '') || plan.examDate < today) return [];
  const { state = null, subjectName = '' } = options;
  const skipSet = new Set(plan.skipDates || []);
  const restSet = new Set(plan.pauseDates || []);
  const entries = Array.isArray(plan.entries) ? plan.entries : [];
  const timetable = timetableDataFromState(state);
  const learning = state ? normalizeLearning(state.learning || {}) : null;
  const effectiveSubjectName =
    subjectName || learning?.subjects?.find((entry) => entry.id === plan.subjectId)?.name || '';
  const examInfo = subjectExamInfo(state, {
    subjectId: plan.subjectId || '',
    subjectName: effectiveSubjectName,
    examDate: plan.examDate,
    examId: plan.examId || '',
  });
  const subjectKey = cleanSubjectKey(effectiveSubjectName);
  const rows = [];
  let cursor = today;
  let guard = 0;
  while (cursor < plan.examDate && guard < 400) {
    const dayEntries = entries
      .filter((entry) => entry.date === cursor)
      .sort(
        (a, b) =>
          (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
          a.topic.localeCompare(b.topic, 'de'),
      );
    let reason = '';
    if (timetable.available) {
      const info = timetableDayFor(timetable, cursor);
      if (subjectKey && info.subjects.has(subjectKey)) {
        const relative = relativeDayLabel(cursor, today);
        const weekday = weekdayName(cursor);
        const when = relative
          ? relative.toLowerCase()
          : weekday
            ? `am ${weekday}`
            : 'in dieser Woche';
        reason = `${effectiveSubjectName || 'Das Fach'} ist ${when} in der Schule`;
      } else if (!info.schoolDay) {
        reason = examInfo.written ? 'frei, deshalb schriftliches Fach' : 'frei, deshalb mündliches Fach';
      } else if (dayEntries.length) {
        reason = `${effectiveSubjectName || 'Das Fach'} ist nicht in der Schule`;
      }
    }
    rows.push({
      date: cursor,
      weekend: isStudyPlanWeekend(cursor),
      skipped: skipSet.has(cursor),
      rest: restSet.has(cursor),
      entries: dayEntries,
      reason,
    });
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return rows;
}

export function formatPlanDate(dateKey) {
  if (!DATE_RE.test(dateKey || '')) return '';
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(fromDateKey(dateKey));
}

export function planEntryLabel(entry) {
  if (entry?.kind === 'final') return 'Wiederholung · keine neuen Themen';
  if (entry?.kind === 'review') return `Wiederholung${entry.step ? ` ${entry.step}` : ''}`;
  return entry?.recommended ? 'Empfohlenes Thema' : 'Neues Thema';
}
