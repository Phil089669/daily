/**
 * Short morning and evening glance for the start page.
 *
 * Morning: what is on today (exams, open tasks, study-plan units, timetable
 * lessons and events). Evening: what was left over. Both stay compact counts
 * plus one calm tip, never a notification and never a repeated list of titles
 * that already appear in the week overview. Dismissing hides only the current
 * period for that day.
 */
import { toDateKey, weekdayKey } from '../../src/lib/dates.js';
import { getAllExams } from './app/learningLite.js';
import { isStudyPlanTask } from './app/studyPlanFlags.js';
import { demoIsolatedKey } from './demoMode.js';
export const GLANCE_DISMISS_KEY = demoIsolatedKey('dayclear.glance.dismiss.v1');
export const GLANCE_MORNING_START = 5;
export const GLANCE_MORNING_END = 11;
export const GLANCE_EVENING_START = 18;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function hourOf(now) {
  if (now instanceof Date && !Number.isNaN(now.getTime())) return now.getHours();
  const date = new Date(now);
  return Number.isNaN(date.getTime()) ? -1 : date.getHours();
}

export function glancePeriod(now = new Date()) {
  const hour = hourOf(now);
  if (hour >= GLANCE_MORNING_START && hour < GLANCE_MORNING_END) return 'morning';
  if (hour >= GLANCE_EVENING_START && hour <= 23) return 'evening';
  return '';
}

function isExamEvent(event) {
  return Boolean(
    event &&
      event.source === 'webuntis' &&
      String(event.externalId || '').startsWith('webuntis:exam:'),
  );
}

function eventsToday(state, today, showTimetable = true) {
  const timetable = state && typeof state.timetable === 'object' && state.timetable ? state.timetable : {};
  const dayKey = weekdayKey(today);
  const lessons =
    showTimetable && dayKey && Array.isArray(timetable[dayKey]) ? timetable[dayKey].length : 0;
  const importedLessons = showTimetable
    ? (Array.isArray(state?.schoolLessons) ? state.schoolLessons : []).filter(
        (lesson) => lesson && !lesson.cancelled && lesson.date === today,
      ).length
    : 0;
  const events = (Array.isArray(state?.events) ? state.events : []).filter((event) => {
    if (!event || isExamEvent(event)) return false;
    if (event.date === today) return true;
    return Boolean(event.allDay && event.endDate && event.date <= today && today <= event.endDate);
  }).length;
  return lessons + importedLessons + events;
}

function taskCounts(state, today) {
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  let openTasksToday = 0;
  let openTasksLeft = 0;
  let overdue = 0;
  let planToday = 0;
  let planLeft = 0;
  for (const task of tasks) {
    if (!task || task.done === true) continue;
    const due = DATE_RE.test(String(task.dueDate || '')) ? task.dueDate : '';
    if (!due) continue;
    const planTask = isStudyPlanTask(task);
    if (planTask) {
      if (due === today) planToday += 1;
      if (due <= today) planLeft += 1;
      continue;
    }
    if (due === today) openTasksToday += 1;
    if (due <= today) openTasksLeft += 1;
    if (due < today) overdue += 1;
  }
  return { openTasksToday, openTasksLeft, overdue, planToday, planLeft };
}

/**
 * Returns null outside the morning/evening window, otherwise a small object
 * with title, text, tip and the counts behind it.
 */
export function buildDayGlance(
  state,
  today,
  now = new Date(),
  { showLearning = true, showTasks = true, showTimetable = true } = {},
) {
  const period = glancePeriod(now);
  if (!period) return null;
  const safeToday = DATE_RE.test(String(today || '')) ? String(today) : toDateKey(new Date());
  const counts = taskCounts(state, safeToday);
  const events = eventsToday(state, safeToday, showTimetable);
  if (period === 'morning') {
    const examsToday = showLearning
      ? getAllExams(state || {}).filter((exam) => exam && exam.date === safeToday).length
      : 0;
    const openTasks = showTasks ? counts.openTasksToday + counts.overdue : 0;
    const planToday = showLearning ? counts.planToday : 0;
    const parts = [];
    if (examsToday) parts.push(plural(examsToday, 'Prüfung', 'Prüfungen'));
    if (openTasks) {
      parts.push(
        `${plural(openTasks, 'offene Aufgabe', 'offene Aufgaben')}${
          counts.overdue ? ` (${counts.overdue} überfällig)` : ''
        }`,
      );
    }
    if (planToday) parts.push(plural(planToday, 'Lerneinheit', 'Lerneinheiten'));
    if (events) parts.push(plural(events, 'Termin', 'Termine'));
    const text = parts.length ? `Heute dran: ${parts.join(', ')}.` : 'Heute steht nichts an.';
    let tip = 'Tipp: Freier Tag – mach nur, was dir gut tut.';
    if (examsToday) tip = 'Tipp: Nur das Wichtigste ansehen und früh los.';
    else if (planToday) tip = 'Tipp: Fang mit der ersten Lerneinheit an, 20 Minuten reichen für den Start.';
    else if (openTasks) tip = 'Tipp: Die kleinste offene Aufgabe zuerst.';
    else if (events) tip = 'Tipp: Vor dem ersten Termin kurz auf den Plan schauen.';
    return {
      period,
      title: 'Morgenblick',
      text,
      tip,
      examsToday,
      openTasks,
      overdue: counts.overdue,
      planToday,
      events,
    };
  }

  const leftTasks = showTasks ? counts.openTasksLeft : 0;
  const leftPlan = showLearning ? counts.planLeft : 0;
  const parts = [];
  if (leftTasks) {
    parts.push(
      `${plural(leftTasks, 'offene Aufgabe', 'offene Aufgaben')}${
        counts.overdue ? ` (${counts.overdue} überfällig)` : ''
      }`,
    );
  }
  if (leftPlan) parts.push(plural(leftPlan, 'Lerneinheit', 'Lerneinheiten'));
  const text = parts.length
    ? `Liegen geblieben: ${parts.join(' und ')}.`
    : 'Für heute ist alles erledigt.';
  const tip =
    leftTasks + leftPlan > 0
      ? 'Tipp: Nimm dir für morgen eine Sache vor, der Rest kann warten.'
      : 'Tipp: Feierabend machen und den Tag abschließen.';
  return {
    period,
    title: 'Abendblick',
    text,
    tip,
    leftTasks,
    leftPlan,
    overdue: counts.overdue,
  };
}

export function glanceDismissKey(today, period) {
  return `${today || ''}|${period || ''}`;
}

export function isGlanceDismissed(storage, today, period) {
  if (!storage || typeof storage.getItem !== 'function' || !period) return false;
  try {
    const raw = storage.getItem(GLANCE_DISMISS_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return data?.date === today && data?.period === period;
  } catch {
    return false;
  }
}

export function dismissGlance(storage, today, period) {
  if (!storage || typeof storage.setItem !== 'function' || !period) return false;
  try {
    storage.setItem(GLANCE_DISMISS_KEY, JSON.stringify({ date: today, period }));
    return true;
  } catch {
    return false;
  }
}
