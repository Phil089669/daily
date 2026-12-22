export const DAYS = [
  { key: 'mon', short: 'Mo', long: 'Montag' },
  { key: 'tue', short: 'Di', long: 'Dienstag' },
  { key: 'wed', short: 'Mi', long: 'Mittwoch' },
  { key: 'thu', short: 'Do', long: 'Donnerstag' },
  { key: 'fri', short: 'Fr', long: 'Freitag' },
];

export const DAY_KEYS = DAYS.map((day) => day.key);

const pad2 = (value) => String(value).padStart(2, '0');
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Local date as YYYY-MM-DD (never UTC, so the day does not flip in the evening). */
export function toDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayKey() {
  return toDateKey(new Date());
}

/** Local noon avoids daylight-saving edge cases when doing date math. */
export function fromDateKey(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addDays(key, amount) {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

/** Whole-day difference: positive means `key` is after `otherKey`. */
export function dayDiff(key, otherKey) {
  return Math.round((fromDateKey(key) - fromDateKey(otherKey)) / 86400000);
}

const longDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const weekdayDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const shortDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
});

const eventDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function formatLongDate(key) {
  return capitalize(longDateFormatter.format(fromDateKey(key)));
}

export function formatEventDate(key) {
  return capitalize(eventDateFormatter.format(fromDateKey(key)));
}

/** "Mo., 21. Dez." – compact date for buttons and subtitles. */
export function formatWeekdayDate(key) {
  return weekdayDateFormatter.format(fromDateKey(key));
}

/** "21. Dez." – compact due dates. */
export function formatShortDate(key) {
  return shortDateFormatter.format(fromDateKey(key));
}

export function weekdayKey(key) {
  const jsDay = fromDateKey(key).getDay(); // 0 = Sonntag, 1 = Montag ...
  return jsDay >= 1 && jsDay <= 5 ? DAYS[jsDay - 1].key : null;
}

export function weekdayName(key) {
  const dayKey = weekdayKey(key);
  return dayKey ? DAYS.find((day) => day.key === dayKey).long : null;
}

/** "Gestern" / "Heute" / "Morgen" or null for any other date. */
export function relativeDayLabel(key, today) {
  const diff = dayDiff(key, today);
  if (diff === -1) return 'Gestern';
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  return null;
}

export function describeDue(dueDate, today, done = false) {
  const diff = dayDiff(dueDate, today);
  if (done) return { text: `Fällig am ${formatShortDate(dueDate)}`, overdue: false, soon: false };
  if (diff < 0) return { text: `Überfällig · ${formatShortDate(dueDate)}`, overdue: true, soon: false };
  if (diff === 0) return { text: 'Heute fällig', overdue: false, soon: true };
  if (diff === 1) return { text: 'Morgen fällig', overdue: false, soon: false };
  return { text: `Fällig am ${formatShortDate(dueDate)}`, overdue: false, soon: false };
}

/** Very short due label for project cards. */
export function shortDueLabel(dueDate, today, done = false) {
  const diff = dayDiff(dueDate, today);
  if (done) return { text: formatShortDate(dueDate), overdue: false, soon: false };
  if (diff < 0) return { text: 'Überfällig', overdue: true, soon: false };
  if (diff === 0) return { text: 'Heute', overdue: false, soon: true };
  if (diff === 1) return { text: 'Morgen', overdue: false, soon: false };
  return { text: formatShortDate(dueDate), overdue: false, soon: false };
}

export function toMinutes(time) {
  const [hours, minutes] = String(time || '00:00').split(':').map(Number);
  return hours * 60 + minutes;
}

export function currentMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
}

export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0 && rest === 0) return '0 Min.';
  if (hours === 0) return `${rest} Min.`;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
}

/**
 * Next due date for a recurring task.
 * - daily / weekdays: continue after the due date, or after today if overdue.
 * - weekly: keep the weekday of the due date and step forward until it is in the future.
 */
export function nextRepeatDate(dueDate, repeat, today) {
  if (repeat === 'daily') return addDays(dueDate >= today ? dueDate : today, 1);
  if (repeat === 'weekdays') {
    let next = addDays(dueDate >= today ? dueDate : today, 1);
    let guard = 0;
    while (!weekdayKey(next) && guard < 14) {
      next = addDays(next, 1);
      guard += 1;
    }
    return next;
  }
  if (repeat === 'weekly') {
    let next = addDays(dueDate, 7);
    let guard = 0;
    while (next <= today && guard < 600) {
      next = addDays(next, 7);
      guard += 1;
    }
    return next;
  }
  return null;
}
